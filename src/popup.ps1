param([string]$Url, [string]$IconPath, [string]$Wv2Dir)

# Native system window for agent-drawn structures: a WinForms window hosting
# an Edge WebView2 control pointed at the plugin's popup page. The standard
# window frame provides minimize/maximize/close and the OS handles
# click-to-front, so the board is fully independent of the DSH app window.
# The taskbar icon is taken from the host executable (the DSH icon).
#
# The WebView2 managed assemblies ship with the plugin (Wv2Dir); they talk
# to the installed Evergreen WebView2 runtime.
#
# Exit codes: 0 = closed normally, 4 = assemblies could not be loaded.

$ErrorActionPreference = 'Stop'

# Opt into per-monitor DPI awareness BEFORE any window is created, so the
# window renders crisply on high-DPI displays instead of being bitmap-scaled
# (the default for a PowerShell-hosted WinForms app, which looks blurry).
Add-Type @"
using System.Runtime.InteropServices;
public static class Dpi {
  [DllImport("user32.dll")]
  public static extern bool SetProcessDpiAwarenessContext(int value);
  [DllImport("user32.dll")]
  public static extern bool SetProcessDPIAware();
}
"@
try {
  [Dpi]::SetProcessDpiAwarenessContext(-4) | Out-Null
} catch {
  try { [Dpi]::SetProcessDPIAware() | Out-Null } catch { }
}

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

# Helper for pushing the window into the foreground. A window created by a
# background process is normally shown BEHIND the current foreground window
# (Windows foreground lock), which left the board hidden behind the DSH app.
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class Fg {
  [DllImport("user32.dll")]
  public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")]
  public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  [DllImport("user32.dll")]
  public static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool fAttach);
  [DllImport("user32.dll")]
  public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("kernel32.dll")]
  public static extern uint GetCurrentThreadId();
  public static void BringToForeground(IntPtr hWnd) {
    IntPtr fg = GetForegroundWindow();
    uint fgThread = 0;
    GetWindowThreadProcessId(fg, out fgThread);
    uint curThread = GetCurrentThreadId();
    bool attached = fgThread != 0 && fgThread != curThread && AttachThreadInput(curThread, fgThread, true);
    try { SetForegroundWindow(hWnd); } catch { }
    if (attached) { AttachThreadInput(curThread, fgThread, false); }
  }
}
"@

try {
  $env:PATH = "$Wv2Dir;$env:PATH"
  [System.IO.Directory]::SetCurrentDirectory($Wv2Dir)
  Add-Type -Path (Join-Path $Wv2Dir 'Microsoft.Web.WebView2.Core.dll')
  Add-Type -Path (Join-Path $Wv2Dir 'Microsoft.Web.WebView2.WinForms.dll')
} catch {
  exit 4
}

$form = New-Object System.Windows.Forms.Form
# ASCII placeholder only: the real (localized) title is synced from the page's
# document title, because non-ASCII command-line arguments are unreliable in
# PowerShell 5.1.
$form.Text = 'ChemDraw'
$form.Width = 980
$form.Height = 800
$form.MinimumSize = New-Object System.Drawing.Size(520, 460)
$form.StartPosition = 'CenterScreen'

$form.add_Shown({
  try {
    # Come to the front so the board is visible immediately instead of
    # hiding behind the DSH app window. The TopMost toggle defeats the
    # foreground lock; BringToForeground also hands the window input focus.
    $form.TopMost = $true
    $form.TopMost = $false
    $form.BringToFront()
    $form.Activate()
    [Fg]::BringToForeground($form.Handle)
  } catch {
    # keep the window usable even if the trick fails
  }
})

if ($IconPath -and (Test-Path $IconPath)) {
  try {
    $img = [System.Drawing.Image]::FromFile($IconPath)
    if ($img) {
      $icon = [System.Drawing.Icon]::FromHandle($img.GetHicon())
      if ($icon) { $form.Icon = $icon }
    }
  } catch {
    # keep the default icon
  }
}

$web = New-Object Microsoft.Web.WebView2.WinForms.WebView2
$web.Dock = [System.Windows.Forms.DockStyle]::Fill
$form.Controls.Add($web)

# A unique, writable user-data folder per window (the default one would land
# under System32, which is not writable, and shared folders break when two
# windows run at once).
$udf = Join-Path $env:PUBLIC ('chem-draw\wv2-data\' + [System.Diagnostics.Process]::GetCurrentProcess().Id)

$web.add_CoreWebView2InitializationCompleted({
  param($sender, $eventArgs)
  if ($eventArgs.IsSuccess) {
    $core = $sender.CoreWebView2
    $core.add_DocumentTitleChanged({
      param($s2, $e2)
      if (-not [string]::IsNullOrWhiteSpace($s2.DocumentTitle)) {
        $form.Text = $s2.DocumentTitle
      }
    })
    # Hide the Ketcher example's right-side panels (Settings drawer and the
    # English "Terminal" dev panel) the instant they are created, so they
    # never flash on screen. This script is injected into every document at
    # document-creation time (including the editor iframe) and watches DOM
    # mutations, fixing the layout before the first paint. ASCII only:
    # non-ASCII markers are written as \uXXXX escapes.
    try {
      $layoutFix = @'
(function () {
  'use strict';
  var scheduled = false;
  function smallestWith(markers) {
    var best = null;
    var bestArea = Infinity;
    var all = document.querySelectorAll('div');
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      var r = el.getBoundingClientRect();
      if (r.width < 60 || r.height < 60) continue;
      var txt = el.innerText || '';
      var ok = true;
      for (var m = 0; m < markers.length; m++) {
        if (txt.indexOf(markers[m]) === -1) { ok = false; break; }
      }
      if (!ok) continue;
      var area = r.width * r.height;
      if (area < bestArea) { bestArea = area; best = el; }
    }
    return best;
  }
  function hideOuter(target) {
    var node = target;
    for (var up = 0; up < 8; up++) {
      var p = node.parentElement;
      if (!p) break;
      var pr = p.getBoundingClientRect();
      if (pr.width > 0 && pr.width < window.innerWidth * 0.92) { node = p; } else { break; }
    }
    if (node && node !== document.body) { node.style.display = 'none'; }
  }
  function fix() {
    scheduled = false;
    try {
      if (!document.body) return;
      var terminalEl = smallestWith(['Terminal', 'CLEAR TERMINAL']);
      if (!terminalEl) terminalEl = smallestWith(['Terminal', '\u6e05\u7a7a\u7ec8\u7aef']);
      var settingsEl = smallestWith(['Toolbars Customization']);
      if (!settingsEl) settingsEl = smallestWith(['\u5de5\u5177\u680f']);
      if (terminalEl) hideOuter(terminalEl);
      if (settingsEl) hideOuter(settingsEl);
      var appEl = null;
      for (var i2 = 0; i2 < all.length; i2++) {
        var el2 = all[i2];
        var c2 = (el2.className && typeof el2.className === 'string') ? el2.className : '';
        if (c2.indexOf('App-module_app') !== -1 || c2.indexOf('Ketcher-polymer-editor-root') !== -1) {
          appEl = el2;
          break;
        }
      }
      if (appEl) {
        var node = appEl;
        for (var up2 = 0; up2 < 8; up2++) {
          var p2 = node.parentElement;
          if (!p2) break;
          var pr2 = p2.getBoundingClientRect();
          if (pr2.width > 0 && pr2.width < window.innerWidth * 0.92) { node = p2; } else { break; }
        }
        if (node && node !== document.body) {
          node.style.flex = '1 1 auto';
          node.style.width = '100%';
          node.style.maxWidth = '100%';
          node.style.minWidth = '0';
          var container = node.parentElement;
          if (container && container !== document.body) {
            try {
              if (window.getComputedStyle(container).display === 'grid') {
                container.style.gridTemplateColumns = '1fr';
              }
            } catch (e2) { }
          }
        }
      }
    } catch (e) { }
  }
  function scheduleFix() {
    if (scheduled) return;
    scheduled = true;
    if (window.requestAnimationFrame) { window.requestAnimationFrame(fix); }
    else { setTimeout(fix, 0); }
  }
  var started = false;
  function start() {
    if (started) return;
    started = true;
    try {
      var mo = new MutationObserver(scheduleFix);
      mo.observe(document.documentElement, { childList: true, subtree: true });
    } catch (e) { }
    scheduleFix();
    setInterval(scheduleFix, 1500);
  }
  if (document.documentElement) { start(); }
  else if (document.addEventListener) { document.addEventListener('DOMContentLoaded', start); }
  else { setTimeout(start, 0); }
})();
'@
      $core.AddScriptToExecuteOnDocumentCreated($layoutFix)
    } catch {
      # the wrapper page's own polling still applies the layout fix
    }
    $core.Navigate($Url)
  } else {
    try {
      $msg = ''
      if ($eventArgs.InitializationException) {
        $msg = $eventArgs.InitializationException.ToString()
      } else {
        $msg = 'WebView2 initialization failed without an exception'
      }
      [System.IO.File]::WriteAllText((Join-Path $env:PUBLIC 'chem-draw\init-error.log'), $msg)
    } catch {
      # best effort
    }
    $form.Close()
  }
})

try {
  New-Item -ItemType Directory -Force -Path $udf | Out-Null
  $envTask = [Microsoft.Web.WebView2.Core.CoreWebView2Environment]::CreateAsync($null, $udf, $null)
  $coreEnv = $envTask.GetAwaiter().GetResult()
  $task = $web.EnsureCoreWebView2Async($coreEnv)
} catch {
  $form.Close()
  exit 4
}

[void]$form.ShowDialog()

try {
  Remove-Item $udf -Recurse -Force -ErrorAction SilentlyContinue
} catch {
  # best effort; the OS clears it eventually
}
exit 0
