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
  $form.Activate()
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
