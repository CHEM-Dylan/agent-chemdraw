/**
 * Host half of the chem-draw bundle.
 *
 * 1. Serves the bundled Ketcher standalone application (a self-contained static
 *    web app with the Indigo engine inlined) under `/chem-draw`.
 * 2. Exposes `/chem-draw/pending` (GET peeks, `?ack=1` clears) so the Client
 *    half can poll for structures the agent drew via the `chem_draw` tool and
 *    pop them up in a dedicated drawing-board window.
 * 3. Exposes `POST /chem-draw/to3d` and `POST /chem-draw/open3d`
 *    ({ smiles } or { mol }) which convert the structure to a 3D molfile using
 *    the official open-source RDKit (BSD-3-Clause) through a persistent Python
 *    bridge process, and returns { molfile }.
 * 4. Registers the model-facing `chem_draw` tool so the assistant can draw a
 *    structure in a popup drawing board for the user.
 *
 * Route map (all under ROUTE = '/chem-draw'):
 *   GET  /*                 Ketcher static app + the three wrapper pages
 *   GET  /molfile?id=       short-id store for large 3D molfiles
 *   GET  /structure?id=     short-id store for large drawn structures
 *   GET  /pending           agent-drawn structure awaiting display
 *   GET  /boards            saved drawing boards (JSON)
 *   POST /boards            save / delete a board
 *   POST /to3d              SMILES or Molfile -> 3D molblock
 *   POST /open3d            convert, then open the system 3D window
 *   POST /open-board        open the main drawing board window
 *   GET  /warm3d            pre-start the RDKit bridge
 *   GET/POST /native-action requests posted by the system-window pages
 *   POST /load-report       load diagnostics posted by the wrapper pages
 *
 * Security notes:
 *   - Every route is served from the DSH web server's own origin; no API key,
 *     token, cookie or credential is read, stored or embedded by this plugin.
 *   - Request bodies are capped per route (256 KiB .. 32 MiB).
 *   - Static paths are normalized and confined to the bundled `assets`
 *     directory, so `..` traversal cannot escape it.
 *   - Persistent state is limited to the optional saved-boards JSON under
 *     `~/.dsh/chem-draw/boards.json` and the local load diagnostics under
 *     `C:\Users\Public\chem-draw\` (load-report.log / library-ket.json);
 *     none of it holds credentials or secrets.
 */
import { spawn, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, extname, join, normalize, sep } from 'node:path';

const ROUTE = '/chem-draw';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8',
};

const assetsRoot = join(dirname(fileURLToPath(import.meta.url)), 'assets');

/**
 * The one structure the agent most recently drew, awaiting pickup. A single
 * global slot (instead of per-session keys) keeps the desktop app unambiguous.
 * The consumer acks only AFTER the structure was actually drawn, so a slow
 * editor startup can never swallow it.
 */
let pendingGlobal = null; // { structure: string } | null

/** Pending request posted by the popup page: { action, smiles } | null. */
let nativeAction = null;

// ---------------------------------------------------------------------------
// Short-id payload stores. HTTP request lines have a hard size cap (Node
// rejects oversized ones with 431), and large structures — paclitaxel's 3D
// molfile, for example — blow far past it when URL-encoded. Big payloads are
// therefore handed to the popup pages by a short id instead, and the page
// fetches them back over a normal GET whose body has no such limit.
// ---------------------------------------------------------------------------

const molfileStore = new Map();
let molfileSeq = 1;
const MOLFILE_STORE_LIMIT = 8;

function storeMolfile(molfile) {
  const id = 'm' + String(molfileSeq++);
  molfileStore.set(id, molfile);
  while (molfileStore.size > MOLFILE_STORE_LIMIT) {
    const oldest = molfileStore.keys().next().value;
    molfileStore.delete(oldest);
  }
  return id;
}

const structureStore = new Map();
let structureSeq = 1;
const STRUCTURE_STORE_LIMIT = 8;
const INLINE_STRUCTURE_LIMIT = 2000;

function storeStructure(structure) {
  const id = 's' + String(structureSeq++);
  structureStore.set(id, structure);
  while (structureStore.size > STRUCTURE_STORE_LIMIT) {
    const oldest = structureStore.keys().next().value;
    structureStore.delete(oldest);
  }
  return id;
}

/** Origin the web server serves, resolved at activation. */
let origin = '';

// ---------------------------------------------------------------------------
// Saved drawing boards. The main board now lives in a dedicated system window,
// whose WebView2 profile has its own localStorage, so the saved boards are
// stored on the host side (a JSON file under the DSH home) and exposed as
// /chem-draw/boards, shared by every window.
// ---------------------------------------------------------------------------

const BOARDS_FILE = join(homedir(), '.dsh', 'chem-draw', 'boards.json');
let boardsCache = null;

function loadBoards() {
  if (boardsCache) return boardsCache;
  try {
    const list = JSON.parse(readFileSync(BOARDS_FILE, 'utf8'));
    boardsCache = Array.isArray(list) ? list : [];
  } catch {
    boardsCache = [];
  }
  return boardsCache;
}

function persistBoards() {
  try {
    mkdirSync(dirname(BOARDS_FILE), { recursive: true });
    writeFileSync(BOARDS_FILE, JSON.stringify(boardsCache || []));
  } catch {
    /* best effort */
  }
}

// ---------------------------------------------------------------------------
// System-window popup. The app denies Electron child windows to plugins, so a
// real OS-level window is provided by a WinForms + WebView2 PowerShell helper
// (the same spawning pattern the 3D conversion bridge uses). The window has the
// standard frame — minimize, maximize and close buttons — OS click-to-front,
// and its taskbar icon is the DSH app icon. It loads the popup page, which
// draws the structure and acks the pending slot.
// ---------------------------------------------------------------------------

const POPUP_SCRIPT_SRC = join(dirname(fileURLToPath(import.meta.url)), 'popup.ps1');
const POPUP_WV2_SRC = join(dirname(fileURLToPath(import.meta.url)), 'wv2');
// PowerShell 5.1 mangles non-ASCII command-line arguments (the user profile
// path contains CJK characters), and .NET Framework refuses to load assemblies
// from such paths, so the launcher script, the icon, and the managed WebView2
// assemblies are mirrored into this ASCII-only public folder at activation.
const POPUP_PUBLIC_ROOT = join('C:\\Users\\Public', 'chem-draw');
const POPUP_SCRIPT = join(POPUP_PUBLIC_ROOT, 'popup.ps1');
const POPUP_ICON = join(POPUP_PUBLIC_ROOT, 'icon.png');
const POPUP_WV2_DIR = join(POPUP_PUBLIC_ROOT, 'wv2');
const PS64 = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');

const WV2_FILES = [
  'Microsoft.Web.WebView2.Core.dll',
  'Microsoft.Web.WebView2.WinForms.dll',
  'WebView2Loader.dll',
];

/**
 * Mirror the launcher script, icon and WebView2 managed assemblies into the
 * ASCII-only `C:\Users\Public\chem-draw` folder. PowerShell 5.1 and .NET
 * Framework cannot reliably load paths containing CJK characters, while the
 * user profile path usually does contain them.
 */
function ensurePublicWv2() {
  try {
    mkdirSync(POPUP_PUBLIC_ROOT, { recursive: true });
    mkdirSync(POPUP_WV2_DIR, { recursive: true });
    for (const name of WV2_FILES) {
      try {
        const dst = join(POPUP_WV2_DIR, name);
        if (!existsSync(dst)) copyFileSync(join(POPUP_WV2_SRC, name), dst);
      } catch {
        /* the window path reports its own failure */
      }
    }
    try {
      // Always refresh the launcher so script edits propagate.
      copyFileSync(POPUP_SCRIPT_SRC, POPUP_SCRIPT);
    } catch {
      /* the window path reports its own failure */
    }
    try {
      const iconSrc = join(dirname(process.execPath), 'resources', 'icon.png');
      if (!existsSync(POPUP_ICON) && existsSync(iconSrc)) copyFileSync(iconSrc, POPUP_ICON);
    } catch {
      /* default window icon */
    }
  } catch {
    /* the window path reports its own failure */
  }
}

/**
 * Spawn the PowerShell/WinForms helper that hosts the WebView2 window.
 * Fire-and-forget: the page itself reports loading failures, and the Client
 * half falls back to an in-app window when the window never appears.
 */
function spawnPopupWindow(url) {
  ensurePublicWv2();
  try {
    spawn(
      PS64,
      [
        // -WindowStyle Hidden hides only the console window; the WinForms
        // window itself still shows (CREATE_NO_WINDOW via windowsHide would
        // suppress it too).
        '-NoProfile', '-WindowStyle', 'Hidden', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', POPUP_SCRIPT,
        '-Url', url,
        '-IconPath', POPUP_ICON,
        '-Wv2Dir', POPUP_WV2_DIR,
      ],
      { stdio: 'ignore' },
    ).on('error', () => { /* the client's in-app fallback covers this */ });
    return true;
  } catch {
    return false;
  }
}

// Popup windows take a moment to appear, so repeated clicks during that
// delay must not stack windows: the board window and the 3D window each
// respond at most once per second (host-side gate, covering every entry).
const popupThrottle = { board: 0, threeD: 0 };
const POPUP_THROTTLE_MS = 1000;

/**
 * Returns true when another popup of the same kind was opened less than
 * POPUP_THROTTLE_MS ago; callers then answer `throttled: true` instead of
 * stacking identical system windows.
 */
function throttlePopup(kind) {
  const now = Date.now();
  if (now - popupThrottle[kind] < POPUP_THROTTLE_MS) return true;
  popupThrottle[kind] = now;
  return false;
}

// ---------------------------------------------------------------------------
// RDKit 3D bridge — official open-source RDKit (BSD-3-Clause), no proprietary
// components. A persistent Python process loads RDKit once and answers a JSON
// line protocol over stdio, so repeated conversions do not pay the import
// cost twice. The RDKit wheel ships inside the plugin's `rdkit` directory.
// ---------------------------------------------------------------------------

const BRIDGE_SCRIPT = join(dirname(fileURLToPath(import.meta.url)), 'bridge.py');
const RDKIT_DIR = join(dirname(fileURLToPath(import.meta.url)), 'rdkit');

const bridge = {
  python: null,
  rdkitAvailable: false,
  missingReason: null,
  proc: null,
  ready: null,
  pending: new Map(),
  nextId: 1,
  buffer: '',
};

/**
 * Pick the Python interpreter that will host RDKit: an explicit
 * `DSH_PYTHON` override first, then the Python bundled with the DSH runtime.
 * Returns null when neither exists (the 3D feature then reports a friendly
 * error instead of failing at import time).
 */
function resolvePython() {
  const candidates = [];
  if (process.env.DSH_PYTHON) candidates.push(process.env.DSH_PYTHON);
  candidates.push(join(homedir(), '.dsh', 'dsh-runtimes', 'dsh-primary-runtime', 'dependencies', 'python', 'python.exe'));
  for (const candidate of candidates) {
    try {
      if (candidate && existsSync(candidate)) return candidate;
    } catch {
      /* keep looking */
    }
  }
  return null;
}

function failPending(message) {
  for (const entry of bridge.pending.values()) {
    clearTimeout(entry.timer);
    entry.reject(new Error(message));
  }
  bridge.pending.clear();
}

/**
 * Consume one JSON line from the bridge: `{ready:true}` resolves startup,
 * `{id, molfile}` / `{id, error}` settles the matching pending request.
 * Unknown ids (e.g. output of a killed process) are ignored.
 */
function handleBridgeLine(line) {
  let msg;
  try {
    msg = JSON.parse(line);
  } catch {
    return; // ignore non-JSON output
  }
  if (msg && msg.ready === true) {
    if (bridge.readyResolve) bridge.readyResolve();
    return;
  }
  const entry = bridge.pending.get(String(msg && msg.id));
  if (!entry) return;
  bridge.pending.delete(entry.key);
  clearTimeout(entry.timer);
  if (msg.error) {
    entry.reject(new Error(msg.error));
  } else {
    entry.resolve(msg.molfile || '');
  }
}

function killStaleBridges() {
  // Reinstalls can leave orphaned bridge processes behind (the old module's
  // fiber is replaced without teardown). Kill any python process running
  // bridge.py BEFORE spawning a fresh one so they never accumulate. Runs
  // synchronously so it cannot race the spawn below.
  try {
    const killCmd = "Get-CimInstance Win32_Process -Filter \"Name='python.exe'\" | Where-Object { $_.CommandLine -like '*bridge.py*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }";
    spawnSync(
      PS64,
      ['-NoProfile', '-WindowStyle', 'Hidden', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', killCmd],
      { windowsHide: true, stdio: 'ignore', timeout: 15000 },
    );
  } catch {
    /* ignore */
  }
}

/**
 * Start the persistent Python bridge (`python -u -s bridge.py <rdkit dir>`).
 * RDKit is imported once by the child; subsequent conversions only exchange
 * JSON lines, which keeps repeated 2D -> 3D conversions fast.
 */
function spawnBridge() {
  killStaleBridges();
  const proc = spawn(
    bridge.python,
    ['-u', '-s', BRIDGE_SCRIPT, RDKIT_DIR],
    { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] },
  );
  bridge.proc = proc;
  bridge.buffer = '';
  bridge.ready = new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      bridge.readyResolve = null;
      bridge.readyReject = null;
      reject(new Error('RDKit 转换组件启动超时'));
    }, 90000);
    bridge.readyResolve = () => { clearTimeout(timer); bridge.readyResolve = null; bridge.readyReject = null; resolve(); };
    bridge.readyReject = (err) => { clearTimeout(timer); bridge.readyResolve = null; bridge.readyReject = null; reject(err); };
  });
  proc.stdout.setEncoding('utf8');
  proc.stdout.on('data', (chunk) => {
    bridge.buffer += chunk;
    let idx;
    while ((idx = bridge.buffer.indexOf('\n')) !== -1) {
      const line = bridge.buffer.slice(0, idx).replace(/\r$/, '');
      bridge.buffer = bridge.buffer.slice(idx + 1);
      handleBridgeLine(line);
    }
  });
  proc.on('error', (err) => {
    if (bridge.readyReject) bridge.readyReject(err);
    failPending('RDKit 转换组件进程错误：' + err.message);
    bridge.proc = null;
  });
  proc.on('exit', (code) => {
    if (bridge.readyReject) bridge.readyReject(new Error('RDKit 转换组件退出（code ' + code + '）'));
    failPending('RDKit 转换组件已退出（code ' + code + '）');
    bridge.proc = null;
  });
}

/** Reuse a live bridge process, or spawn (and await readiness of) a new one. */
async function ensureBridge() {
  if (bridge.proc && bridge.proc.exitCode === null) return bridge.ready;
  spawnBridge();
  return bridge.ready;
}

/**
 * Send one conversion request to the bridge and await its molfile.
 * A per-request timeout rejects the promise and drops the pending entry, so
 * a hung child cannot leak promises forever.
 */
async function convertWithRDKit(kind, data) {
  if (!bridge.rdkitAvailable) {
    throw new Error(bridge.missingReason || 'RDKit 组件不可用');
  }
  await ensureBridge();
  const key = String(bridge.nextId++);
  const line = JSON.stringify({ kind, id: key, data }) + '\n';
  return await new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      bridge.pending.delete(key);
      reject(new Error('3D 转换超时'));
    }, 60000);
    bridge.pending.set(key, { key, resolve, reject, timer });
    try {
      bridge.proc.stdin.write(line);
    } catch (err) {
      clearTimeout(timer);
      bridge.pending.delete(key);
      reject(err);
    }
  });
}

function isInside(root, target) {
  return target === root || target.startsWith(root + sep);
}

function jsonResponse(value, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

/**
 * Dispatcher for resource routes under /chem-draw (GET/HEAD only, enforced by
 * the web server). Handles the short-id stores, the pending slot, the warm-up
 * ping, and finally serves a file from the bundled assets directory.
 */
async function respond(request) {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(request.url).pathname);
  } catch {
    return new Response('Bad request', { status: 400 });
  }

  let rel = pathname.slice(ROUTE.length).replace(/^\/+/, '');
  if (rel === '' || rel.endsWith('/')) rel += 'index.html';

  if (rel === 'molfile') {
    const id = new URL(request.url).searchParams.get('id') || '';
    const molfile = molfileStore.get(id);
    if (molfile === undefined) return new Response('Not found', { status: 404 });
    return new Response(molfile, {
      status: 200,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }

  if (rel === 'structure') {
    const id = new URL(request.url).searchParams.get('id') || '';
    const structure = structureStore.get(id);
    if (structure === undefined) return new Response('Not found', { status: 404 });
    return new Response(structure, {
      status: 200,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }

  if (rel === 'pending') {
    const url = new URL(request.url);
    const ack = url.searchParams.get('ack') === '1';
    if (ack) {
      // The consumer confirms AFTER the structure was drawn, so a slow
      // Ketcher startup can never swallow a structure.
      pendingGlobal = null;
      return jsonResponse({ acked: true });
    }
    return jsonResponse(pendingGlobal ? { structure: pendingGlobal.structure } : { structure: null });
  }

  if (rel === 'warm3d') {
    // Pre-warm the RDKit bridge while the user is drawing, so the first
    // 3D conversion does not pay the Python/RDKit startup cost.
    if (bridge.rdkitAvailable) {
      ensureBridge().catch(() => { /* respawned on demand */ });
    }
    return jsonResponse({ warmed: bridge.rdkitAvailable });
  }

  const filePath = normalize(join(assetsRoot, rel));
  if (!isInside(assetsRoot, filePath)) {
    return new Response('Not found', { status: 404 });
  }

  let data;
  try {
    const info = await stat(filePath);
    if (!info.isFile()) throw new Error('not a file');
    data = await readFile(filePath);
  } catch {
    return new Response('Not found', { status: 404 });
  }

  const type = MIME[extname(filePath).toLowerCase()] || 'application/octet-stream';
  const cacheable = rel.startsWith('static/') || type.startsWith('image/') || type === 'application/wasm';
  const headers = {
    'Content-Type': type,
    'Cache-Control': cacheable ? 'public, max-age=31536000, immutable' : 'no-cache',
  };
  return new Response(data, { status: 200, headers });
}

/**
 * Validate a `/to3d` or `/open3d` body and convert it.
 * Accepts `{smiles}` or `{mol}`; returns `{status, payload}` so both the plain
 * converter route and the "convert + open window" route can share it.
 */
async function convertTo3D(bodyText) {
  let body;
  try {
    body = JSON.parse(String(bodyText || '{}').replace(/^\uFEFF/, ''));
  } catch {
    return { status: 400, payload: { error: 'Invalid JSON body' } };
  }
  const smiles = body && typeof body.smiles === 'string' ? body.smiles.trim() : '';
  const mol = body && typeof body.mol === 'string' ? body.mol.trim() : '';
  const kind = smiles !== '' ? 'smiles' : mol !== '' ? 'mol' : null;
  if (kind === null) {
    return { status: 400, payload: { error: '请求缺少 smiles 或 mol 字段' } };
  }
  try {
    const molfile = await convertWithRDKit(kind, kind === 'smiles' ? smiles : mol);
    return { status: 200, payload: { molfile } };
  } catch (err) {
    return { status: 502, payload: { error: err && err.message ? err.message : '3D conversion failed' } };
  }
}

/**
 * Bundle entry point.
 *
 * Wires the plugin into the running Harness: serves the editor and helper
 * pages, exposes the 2D -> 3D bridge, registers the `chem_draw` tool, and
 * tears the Python child down on unload. All registrations go through
 * `ctx.effect`, so a reinstall cannot leave duplicate routes or processes.
 */
export function apply(ctx) {
  // Resolve the bundled Python runtime and the plugin-shipped RDKit payload
  // once at activation; conversion requests report a clean error otherwise.
  bridge.python = resolvePython();
  bridge.rdkitAvailable = bridge.python !== null && existsSync(RDKIT_DIR);
  bridge.missingReason = bridge.rdkitAvailable
    ? null
    : '未找到 RDKit 组件或 Python 运行时（插件自带的 rdkit 目录或 DSH Python 缺失）。';

  const webServer = ctx.get('webServer');
  if (webServer !== undefined) {
    try {
      origin = webServer.getOrigin();
    } catch {
      origin = '';
    }
    const dispose = webServer.register({ kind: 'prefix', path: ROUTE, resource: respond });
    ctx.effect(() => dispose);

    // The web server answers resource routes only for GET/HEAD, so the 3D
    // conversion endpoint is an exact handler route that serves POST itself.
    const dispose3d = webServer.register({
      kind: 'exact',
      path: ROUTE + '/to3d',
      handler: async (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.setHeader('Allow', 'POST');
          res.setHeader('Content-Type', 'text/plain; charset=utf-8');
          res.end('Method not allowed');
          return;
        }
        const chunks = [];
        let size = 0;
        let tooLarge = false;
        for await (const chunk of req) {
          size += chunk.length;
          if (size > 4 * 1024 * 1024) {
            tooLarge = true;
            break;
          }
          chunks.push(chunk);
        }
        if (tooLarge) {
          res.statusCode = 413;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ error: '请求体过大' }));
          return;
        }
        const { status, payload } = await convertTo3D(Buffer.concat(chunks).toString('utf8'));
        res.statusCode = status;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.end(JSON.stringify(payload));
      },
    });
    ctx.effect(() => dispose3d);

    // Convert and open the result in a dedicated system window (WebView2),
    // like the structure popup. Returns the molfile plus whether the system
    // window was opened, so callers can fall back to the in-app 3D window.
    const disposeOpen3d = webServer.register({
      kind: 'exact',
      path: ROUTE + '/open3d',
      handler: async (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.setHeader('Allow', 'POST');
          res.setHeader('Content-Type', 'text/plain; charset=utf-8');
          res.end('Method not allowed');
          return;
        }
        if (throttlePopup('threeD')) {
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.end(JSON.stringify({ opened: false, throttled: true }));
          return;
        }
        const chunks = [];
        let size = 0;
        let tooLarge = false;
        for await (const chunk of req) {
          size += chunk.length;
          if (size > 4 * 1024 * 1024) {
            tooLarge = true;
            break;
          }
          chunks.push(chunk);
        }
        if (tooLarge) {
          res.statusCode = 413;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ error: '请求体过大' }));
          return;
        }
        const { status, payload } = await convertTo3D(Buffer.concat(chunks).toString('utf8'));
        if (status !== 200) {
          res.statusCode = status;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.end(JSON.stringify(payload));
          return;
        }
        let opened = false;
        if (origin) {
          // The molfile travels by short id, never through the URL: large
          // structures would otherwise exceed the HTTP header-size limit and
          // the window would get an HTTP 431.
          const id = storeMolfile(payload.molfile);
          opened = spawnPopupWindow(origin + '/chem-draw/3d.html?id=' + id);
        }
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.end(JSON.stringify({ molfile: payload.molfile, opened }));
      },
    });
    ctx.effect(() => disposeOpen3d);

    // Saved drawing boards, shared by every window (GET lists, POST
    // {action:'save'|'delete', name, smiles, id}).
    const disposeBoards = webServer.register({
      kind: 'exact',
      path: ROUTE + '/boards',
      handler: async (req, res) => {
        if (req.method === 'GET') {
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.end(JSON.stringify(loadBoards()));
          return;
        }
        if (req.method === 'POST') {
          const chunks = [];
          let size = 0;
          let tooLarge = false;
          for await (const chunk of req) {
            size += chunk.length;
            if (size > 1024 * 1024) {
              tooLarge = true;
              break;
            }
            chunks.push(chunk);
          }
          if (tooLarge) {
            res.statusCode = 413;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ ok: false, error: '请求体过大' }));
            return;
          }
          try {
            const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
            const list = loadBoards();
            if (body && body.action === 'save') {
              const name = typeof body.name === 'string' ? body.name.trim().slice(0, 80) : '';
              const smiles = typeof body.smiles === 'string' ? body.smiles.trim() : '';
              if (!name || !smiles) {
                res.statusCode = 400;
                res.setHeader('Content-Type', 'application/json; charset=utf-8');
                res.end(JSON.stringify({ ok: false, error: '缺少 name 或 smiles 字段' }));
                return;
              }
              boardsCache = list.filter((e) => !(e.name === name && e.smiles === smiles));
              boardsCache.unshift({ name, smiles, savedAt: Date.now() });
              boardsCache = boardsCache.slice(0, 200);
              persistBoards();
              res.statusCode = 200;
              res.setHeader('Content-Type', 'application/json; charset=utf-8');
              res.setHeader('Cache-Control', 'no-store');
              res.end(JSON.stringify({ ok: true, list: boardsCache }));
              return;
            }
            if (body && body.action === 'delete') {
              const id = Number(body.id);
              boardsCache = list.filter((e) => Number(e.savedAt) !== id);
              persistBoards();
              res.statusCode = 200;
              res.setHeader('Content-Type', 'application/json; charset=utf-8');
              res.setHeader('Cache-Control', 'no-store');
              res.end(JSON.stringify({ ok: true, list: boardsCache }));
              return;
            }
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ ok: false, error: '无效的 action' }));
            return;
          } catch {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ ok: false, error: '无效的 JSON 请求体' }));
            return;
          }
        }
        res.statusCode = 405;
        res.setHeader('Allow', 'GET, POST');
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.end('Method not allowed');
      },
    });
    ctx.effect(() => disposeBoards);

    // Opens the main drawing board in a dedicated system window (WebView2),
    // optionally with a structure to load. Callers fall back to the in-app
    // board window when this reports opened:false.
    const disposeOpenBoard = webServer.register({
      kind: 'exact',
      path: ROUTE + '/open-board',
      handler: async (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.setHeader('Allow', 'POST');
          res.setHeader('Content-Type', 'text/plain; charset=utf-8');
          res.end('Method not allowed');
          return;
        }
        if (throttlePopup('board')) {
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.end(JSON.stringify({ opened: false, throttled: true }));
          return;
        }
        const chunks = [];
        let size = 0;
        let tooLarge = false;
        for await (const chunk of req) {
          size += chunk.length;
          if (size > 256 * 1024) {
            tooLarge = true;
            break;
          }
          chunks.push(chunk);
        }
        if (tooLarge) {
          res.statusCode = 413;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ opened: false, error: '请求体过大' }));
          return;
        }
        let structure = '';
        let mode = '';
        try {
          const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          structure = body && typeof body.structure === 'string' ? body.structure.trim() : '';
          mode = body && body.mode === 'macromolecule' ? 'macromolecule' : '';
        } catch {
          /* empty body = blank board */
        }
        let opened = false;
        if (origin) {
          const query = [];
          if (structure) query.push('structure=' + encodeURIComponent(structure));
          if (mode) query.push('mode=' + mode);
          const url = origin + '/chem-draw/board.html'
            + (query.length ? ('?' + query.join('&')) : '');
          opened = spawnPopupWindow(url);
        }
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.end(JSON.stringify({ opened }));
      },
    });
    ctx.effect(() => disposeOpenBoard);

    // The native popup page posts its requests here ('send' into the
    // composer, '3d' conversion); the in-app coordinator polls them via GET.
    const disposeAction = webServer.register({
      kind: 'exact',
      path: ROUTE + '/native-action',
      handler: async (req, res) => {
        if (req.method === 'GET') {
          const value = nativeAction;
          nativeAction = null;
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.end(JSON.stringify(value || { action: null }));
          return;
        }
        if (req.method === 'POST') {
          const chunks = [];
          let size = 0;
          let tooLarge = false;
          for await (const chunk of req) {
            size += chunk.length;
            if (size > 64 * 1024) {
              tooLarge = true;
              break;
            }
            chunks.push(chunk);
          }
          if (tooLarge) {
            res.statusCode = 413;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ ok: false, error: '请求体过大' }));
            return;
          }
          try {
            const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
            const action = body && (body.action === 'send' || body.action === '3d') ? body.action : null;
            const smiles = body && typeof body.smiles === 'string' ? body.smiles.trim() : '';
            if (!action || !smiles) {
              res.statusCode = 400;
              res.setHeader('Content-Type', 'application/json; charset=utf-8');
              res.end(JSON.stringify({ ok: false, error: '缺少 action 或 smiles 字段' }));
              return;
            }
            nativeAction = { action, smiles };
            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.setHeader('Cache-Control', 'no-store');
            res.end(JSON.stringify({ ok: true }));
            return;
          } catch {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ ok: false, error: '无效的 JSON 请求体' }));
            return;
          }
        }
        res.statusCode = 405;
        res.setHeader('Allow', 'GET, POST');
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.end('Method not allowed');
      },
    });
    ctx.effect(() => disposeAction);

    // Diagnostic log for failed structure loads: the popup page posts the
    // structure and error here so unsupported inputs can be reproduced.
    const LOAD_REPORT_FILE = join('C:\\Users\\Public', 'chem-draw', 'load-report.log');
    const disposeLoadReport = webServer.register({
      kind: 'exact',
      path: ROUTE + '/load-report',
      handler: async (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.setHeader('Allow', 'POST');
          res.setHeader('Content-Type', 'text/plain; charset=utf-8');
          res.end('Method not allowed');
          return;
        }
        const chunks = [];
        let size = 0;
        let tooLarge = false;
        for await (const chunk of req) {
          size += chunk.length;
          if (size > 32 * 1024 * 1024) {
            tooLarge = true;
            break;
          }
          chunks.push(chunk);
        }
        if (!tooLarge) {
          try {
            const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
            if (body && typeof body.library === 'string' && body.library.length > 100) {
              mkdirSync(dirname(LOAD_REPORT_FILE), { recursive: true });
              writeFileSync(join('C:\\Users\\Public', 'chem-draw', 'library-ket.json'), body.library);
            }
            const line = JSON.stringify({
              at: new Date().toISOString(),
              mode: body && typeof body.mode === 'string' ? body.mode : '',
              error: body && typeof body.error === 'string' ? body.error.slice(0, 500) : '',
              structure: body && typeof body.structure === 'string' ? body.structure.slice(0, 4000) : '',
              setHelmError: body && typeof body.setHelmError === 'string' ? body.setHelmError.slice(0, 500) : '',
              ketInfo: body && typeof body.ketInfo === 'string' ? body.ketInfo.slice(0, 1000) : '',
              winner: body && typeof body.winner === 'string' ? body.winner.slice(0, 4000) : '',
            }) + '\n';
            mkdirSync(dirname(LOAD_REPORT_FILE), { recursive: true });
            // Keep only the last 50 lines.
            let text = '';
            try { text = readFileSync(LOAD_REPORT_FILE, 'utf8'); } catch { /* empty */ }
            const lines = text.split('\n').filter((l) => l.trim() !== '');
            lines.push(line);
            writeFileSync(LOAD_REPORT_FILE, lines.slice(-50).join('\n'));
          } catch {
            /* ignore */
          }
        }
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end('{"ok":true}');
      },
    });
    ctx.effect(() => disposeLoadReport);
  }

  // Kill the RDKit bridge process when the plugin unloads, so reinstalls do
  // not leave orphaned Python processes behind.
  ctx.effect(() => () => {
    if (bridge.proc && bridge.proc.exitCode === null) {
      try { bridge.proc.kill(); } catch { /* ignore */ }
    }
    bridge.proc = null;
  });

  // Convert plain single-letter sequences (peptide / RNA / DNA, optionally
  // with FASTA headers) into proper HELM so the macromolecule editor always
  // receives loadable input. Returns null when the text is not a sequence.
  function toHelmSequence(structure) {
    const raw = String(structure || '');
    // FASTA input (with '>' headers) is passed through untouched so the
    // editor's own FASTA parser can load it.
    if (/^>/.test(raw.trim()) || /\n>/.test(raw)) return null;
    const body = raw
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line !== '')
      .join('')
      .toUpperCase();
    if (!/^[A-Z]{2,}$/.test(body)) return null;
    const chars = body.split('');
    const aa = 'ACDEFGHIKLMNPQRSTVWY';
    const hasNonNucleotide = chars.some((c) => 'ACGTU'.indexOf(c) === -1);
    if (hasNonNucleotide || (body.indexOf('T') === -1 && body.indexOf('U') === -1)) {
      if (chars.every((c) => aa.includes(c))) {
        return 'PEPTIDE1{' + chars.join('.') + '}$$$$V2.0';
      }
      return null;
    }
    if (body.indexOf('U') !== -1 && body.indexOf('T') === -1) {
      return 'RNA1{' + chars.map((b) => 'R(' + b + ')P').join('.') + '}$$$$V2.0';
    }
    if (body.indexOf('T') !== -1 && body.indexOf('U') === -1) {
      return 'DNA1{' + chars.map((b) => '[dR](' + b + ')P').join('.') + '}$$$$V2.0';
    }
    return null;
  }

  const tools = ctx.get('tools');
  if (tools !== undefined) {
    const disposeTool = tools.register({
      name: 'chem_draw',
      description:
        'Draw a chemical structure or reaction for the user to see visually. ' +
        'For small molecules provide the structure as SMILES, reaction SMILES, or a Molfile. ' +
        'For macromolecules (peptides, RNA, DNA, monomer sequences) set mode to "macromolecule" and ' +
        'provide a HELM string (e.g. PEPTIDE1{A.R}$$$$V2.0) or a plain single-letter sequence ' +
        '(peptide letters like ACDEFGHIK, DNA letters like ATGC, RNA letters like ACGU; FASTA is also ' +
        'accepted and sequences are converted to HELM automatically); mode "auto" (default) detects ' +
        'HELM and sequence input automatically. A dedicated system window opens automatically and shows ' +
        'the structure. Use this whenever the user asks to draw a molecule, or when a drawn structure ' +
        'would clarify a mechanism or formula.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        required: ['structure'],
        properties: {
          structure: {
            type: 'string',
            description: 'The structure to draw: SMILES, reaction SMILES, or a Molfile (small molecules); a HELM string or KET (macromolecules).',
          },
          mode: {
            type: 'string',
            enum: ['auto', 'molecule', 'macromolecule'],
            description: 'Editor mode. molecule = small molecules. macromolecule = peptides/RNA/DNA/monomers (provide HELM or KET). auto (default) opens HELM input in macromolecule mode and everything else in molecule mode.',
          },
        },
      },
      output: {
        schema: {
          type: 'object',
          additionalProperties: false,
          properties: { ok: { type: 'boolean' } },
        },
        render: (_args, value) => [
          {
            type: 'text',
            text: value && value.ok === true
              ? 'Structure sent to the drawing-board window.'
              : 'Could not send the structure to the drawing-board window.',
          },
        ],
      },
      async execute(args) {
        const structure = args && typeof args.structure === 'string' ? args.structure.trim() : '';
        if (structure === '') {
          return { ok: false };
        }
        const requested = args && args.mode;
        const looksHelm = /^[A-Z]+\d*\{/.test(structure) && /\$\$\$/.test(structure);
        // Plain peptide/RNA/DNA sequences become HELM; a sequence implies
        // macromolecule mode (unless molecule mode was requested explicitly).
        const helm = !looksHelm ? toHelmSequence(structure) : null;
        const isSequence = helm !== null;
        const mode = requested === 'macromolecule' || (requested !== 'molecule' && (looksHelm || isSequence))
          ? 'macromolecule'
          : 'molecule';
        const finalStructure = isSequence ? helm : structure;
        // Open the system window first: agent-popup.html / 3d.html are served from
        // the same origin, so they can call back into the routes above.
        if (origin) {
          // Small structures pass inline; oversized ones (e.g. a full
          // molfile) go through the short-id store to keep the URL small.
          const large = finalStructure.length > INLINE_STRUCTURE_LIMIT;
          const url = origin + '/chem-draw/agent-popup.html'
            + (large ? ('?id=' + storeStructure(finalStructure)) : ('?structure=' + encodeURIComponent(finalStructure)))
            + '&mode=' + mode;
          spawnPopupWindow(url);
        }
        // Keep the pending entry: the popup page (in the system window) acks
        // after it draws; when no system window can be shown, the in-app
        // window picks the structure up after a grace period.
        pendingGlobal = { structure: finalStructure, mode };
        return { ok: true };
      },
    });
    ctx.effect(() => disposeTool);
  }
}

/**
 * Cordis dependency declaration.
 *
 * `apply()` is deferred until both services are actually active and re-runs if
 * they reload. Without this, `ctx.get('webServer')` is a strict read that can
 * return undefined during boot while the web server fiber is still starting;
 * the old code then silently skipped route registration and the plugin stayed
 * "active" with no routes — see docs/COMPLIANCE.md (启动竞态修复).
 */
export const inject = ['webServer', 'tools'];
