/**
 * Client half of the chem-draw bundle.
 *
 * The drawing board is an independent floating window in the frame-wide
 * `shell.overlay` layer: draggable by its title bar, resizable from its
 * bottom-right corner, closable with ✕ or Escape, and it never displaces the
 * composer or pushes other UI off screen.
 *
 * - `conversation.input.left` → compact launcher button inside the composer
 *   tool row (always visible and clickable, next to the plan/model controls).
 * - `conversation.input.dock` → invisible bridge that forwards the session
 *   props (`sessionId`, `inputActions`) to the window.
 * - `shell.overlay`           → the floating window with the Ketcher iframe.
 */
window.__ModuleLoader__.load({
  id: 'agent-chemdraw',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useState, useEffect, useRef } = React;

    const KETCHER_URL = '/chem-draw/index.html';
    const MIN_W = 380;
    const MIN_H = 320;
    const EDGE = 16;

    // Shared module state between the composer-row launcher, the dock bridge
    // and the overlay windows.
    const bridge = {
      sessionId: '',
      inputActions: null,
      inputState: null,
      propsKeys: [],
      openWindow: null,
      openBoard: null,
      showChooser: null,
      set3D: null,
      ketcher: null,
      view3D: null,
      topId: null,
      listeners: new Set(),
      setSession(sessionId, inputActions, inputState, propsKeys) {
        if (sessionId === this.sessionId && inputActions === this.inputActions && inputState === this.inputState
          && propsKeys && propsKeys.join(',') === this.propsKeys.join(',')) return;
        this.sessionId = sessionId;
        this.inputActions = inputActions;
        this.inputState = inputState;
        if (propsKeys) this.propsKeys = propsKeys;
        for (const fn of this.listeners) fn();
      },
      raise(id) {
        if (this.topId === id) return;
        this.topId = id;
        for (const fn of this.listeners) fn();
      },
      subscribe(fn) {
        this.listeners.add(fn);
        return () => { this.listeners.delete(fn); };
      },
    };

    /**
     * Keep a floating window inside the viewport: clamp its size to the
     * visible area and its origin so a sliver of the title bar stays
     * reachable. Returns the same object when nothing had to change, which
     * lets React skip a re-render.
     */
    function clampGeom(g) {
      const vw = window.innerWidth || 1;
      const vh = window.innerHeight || 1;
      const w = Math.min(Math.max(g.w, MIN_W), Math.max(MIN_W, vw - EDGE));
      const h = Math.min(Math.max(g.h, MIN_H), Math.max(MIN_H, vh - EDGE));
      const minX = Math.min(96 - w, vw - 96);
      const x = Math.min(Math.max(g.x, minX), Math.max(minX, vw - 96));
      const y = Math.min(Math.max(g.y, 0), Math.max(0, vh - 48));
      if (x === g.x && y === g.y && w === g.w && h === g.h) return g;
      return { x, y, w, h };
    }

    /** Centered default geometry for the manual drawing board. */
    function defaultGeom() {
      const vw = window.innerWidth || 1200;
      const vh = window.innerHeight || 800;
      const w = Math.min(920, Math.max(MIN_W, vw - 2 * EDGE));
      const h = Math.min(720, Math.max(MIN_H, Math.min(Math.round(vh * 0.62), vh - 2 * EDGE)));
      const x = Math.max(EDGE, Math.round((vw - w) / 2));
      const y = Math.max(EDGE, Math.round((vh - h) / 2) - 24);
      return { x, y, w, h };
    }

    function ensureChineseDefault() {
      try {
        if (localStorage.getItem('ketcher-language') === null) {
          localStorage.setItem('ketcher-language', 'zh-CN');
        }
      } catch {
        /* ignore storage failures */
      }
    }

    // Saved drawing boards (user's own snapshots, kept in the browser).
    const BOARDS_KEY = 'chem-draw-saved-boards';

    function loadSavedBoards() {
      try {
        const list = JSON.parse(localStorage.getItem(BOARDS_KEY) || '[]');
        return Array.isArray(list) ? list : [];
      } catch {
        return [];
      }
    }

    function persistSavedBoards(list) {
      try {
        localStorage.setItem(BOARDS_KEY, JSON.stringify(list));
      } catch {
        /* ignore storage failures */
      }
    }

    // Opens the main drawing board in a dedicated system window. Migrates the
    // older in-app saved boards into the host store on first run, and returns
    // false when the system window could not be opened so callers can fall
    // back to the in-app board.
    /**
     * Ask the host to open the board in its own system window (WebView2).
     * Before the first open, legacy in-app saved boards are migrated to the
     * host-side store so both window kinds see the same list.
     * Resolves false when no system window could be created, so the caller
     * can fall back to the in-app overlay.
     */
    async function openSystemBoard(structure) {
      try {
        try {
          if (localStorage.getItem('chem-draw-migrated') !== '1') {
            const legacy = loadSavedBoards();
            if (legacy && legacy.length) {
              const res = await fetch('/chem-draw/boards');
              const existing = (await res.json().catch(() => [])) || [];
              const known = new Set(existing.map((e) => (e.name || '') + '\u0000' + (e.smiles || '')));
              for (const entry of legacy) {
                const key = (entry.name || '') + '\u0000' + (entry.smiles || '');
                if (!entry.smiles || known.has(key)) continue;
                await fetch('/chem-draw/boards', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ action: 'save', name: entry.name || '画板', smiles: entry.smiles }),
                });
              }
            }
            localStorage.setItem('chem-draw-migrated', '1');
          }
        } catch {
          /* migration is best-effort */
        }
        const res = await fetch('/chem-draw/open-board', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ structure: structure || '' }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && (data.opened || data.throttled)) return true;
      } catch {
        /* fall through */
      }
      return false;
    }

    const CSS = `
      .cd-launch {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        border: 1px solid var(--dsw-alias-border-l2);
        background: var(--dsw-alias-bg-layer-2);
        color: var(--dsw-alias-label-primary);
        border-radius: 999px;
        padding: 4px 10px;
        font-size: 12px;
        line-height: 18px;
        cursor: pointer;
        white-space: nowrap;
      }
      .cd-launch:hover { border-color: var(--dsw-alias-brand-primary); }
      .cd-glyph { font-size: 13px; line-height: 1; }
      .cd-win {
        position: fixed;
        display: flex;
        flex-direction: column;
        background: var(--dsw-alias-bg-layer-1);
        border: 1px solid var(--dsw-alias-border-l1);
        border-radius: 12px;
        box-shadow: 0 12px 40px rgba(0, 0, 0, 0.28), 0 2px 8px rgba(0, 0, 0, 0.18);
        overflow: hidden;
        z-index: 900;
      }
      .cd-win-bar {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 7px 8px 7px 12px;
        cursor: move;
        user-select: none;
        background: var(--dsw-alias-bg-layer-2);
        border-bottom: 1px solid var(--dsw-alias-border-l1);
      }
      .cd-win-title {
        flex: 0 0 auto;
        font-size: 13px;
        font-weight: 600;
        color: var(--dsw-alias-label-primary);
      }
      .cd-win-status {
        flex: 1 1 auto;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        color: var(--dsw-alias-label-secondary);
        font-size: 12px;
      }
      .cd-win-btn {
        flex: 0 0 auto;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 24px;
        height: 24px;
        border: none;
        border-radius: 6px;
        background: transparent;
        color: var(--dsw-alias-label-secondary);
        font-size: 13px;
        line-height: 1;
        cursor: pointer;
      }
      .cd-win-btn:hover {
        background: var(--dsw-alias-bg-layer-1);
        color: var(--dsw-alias-label-primary);
      }
      .cd-win-body {
        flex: 1 1 auto;
        min-height: 0;
        display: flex;
        flex-direction: column;
      }
      .cd-frame {
        flex: 1 1 auto;
        min-height: 0;
        width: 100%;
        border: none;
        background: #ffffff;
      }
      .cd-tools {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 8px 10px;
        flex-wrap: wrap;
        border-top: 1px solid var(--dsw-alias-border-l1);
      }
      .cd-input {
        flex: 1 1 220px;
        min-width: 0;
        border: 1px solid var(--dsw-alias-border-l2);
        background: var(--dsw-alias-bg-layer-2);
        color: var(--dsw-alias-label-primary);
        border-radius: 8px;
        padding: 6px 10px;
        font-size: 13px;
      }
      .cd-btn {
        border: 1px solid var(--dsw-alias-border-l2);
        background: var(--dsw-alias-bg-layer-2);
        color: var(--dsw-alias-label-primary);
        border-radius: 8px;
        padding: 6px 12px;
        font-size: 13px;
        line-height: 1;
        cursor: pointer;
      }
      .cd-btn:hover { border-color: var(--dsw-alias-brand-primary); }
      .cd-btn-primary {
        background: var(--dsw-alias-brand-primary);
        border-color: var(--dsw-alias-brand-primary);
        color: #ffffff;
      }
      .cd-btn-active {
        background: var(--dsw-alias-brand-primary);
        border-color: var(--dsw-alias-brand-primary);
        color: #ffffff;
      }
      .cd-seg {
        display: inline-flex;
        gap: 0;
      }
      .cd-seg .cd-btn { border-radius: 0; }
      .cd-seg .cd-btn:first-child { border-radius: 8px 0 0 8px; }
      .cd-seg .cd-btn + .cd-btn { margin-left: -1px; }
      .cd-seg .cd-btn:last-child { border-radius: 0 8px 8px 0; }
      .cd-status {
        padding: 0 10px 8px;
        color: var(--dsw-alias-label-secondary);
        font-size: 12px;
        min-height: 16px;
      }
      .cd-win-resize {
        position: absolute;
        right: 0;
        bottom: 0;
        width: 18px;
        height: 18px;
        cursor: nwse-resize;
      }
      .cd-win-resize::after {
        content: '';
        position: absolute;
        right: 4px;
        bottom: 4px;
        width: 8px;
        height: 8px;
        border-right: 2px solid var(--dsw-alias-border-l2);
        border-bottom: 2px solid var(--dsw-alias-border-l2);
        pointer-events: none;
      }
      .cd3d-stage {
        flex: 1 1 auto;
        min-height: 0;
        position: relative;
        background: #ffffff;
      }
      .cd3d-canvas {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        cursor: grab;
        touch-action: none;
      }
      .cd3d-canvas.dragging { cursor: grabbing; }
      .cd3d-tip {
        position: absolute;
        left: 10px;
        top: 10px;
        padding: 3px 8px;
        border-radius: 6px;
        background: rgba(0, 0, 0, 0.45);
        color: #ffffff;
        font-size: 11px;
        line-height: 16px;
        pointer-events: none;
      }
      .cd3d-empty {
        position: absolute;
        inset: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 0 24px;
        text-align: center;
        color: var(--dsw-alias-label-secondary);
        font-size: 13px;
      }
    `;

    function StyleTag() {
      return h('style', null, CSS);
    }

    // ---------------------------------------------------------------------
    // 3D molfile parsing and rendering (no external libraries).
    // ---------------------------------------------------------------------

    /**
     * Parse a V2000 or V3000 molblock into the minimal model the 3D viewer
     * needs: atom elements + coordinates and bond indices/orders.
     * V3000 is detected by its `M  V30` records.
     */
    function parseMolfile(text) {
      const lines = String(text || '').split(/\r?\n/).map((l) => l.trim());
      if (lines.some((l) => l.startsWith('M  V30'))) return parseV3000(lines);
      return parseV2000(lines);
    }

    /** V3000 records: `M  V30` lines with atom and bond blocks. */
    function parseV3000(lines) {
      const atoms = [];
      const bonds = [];
      let inAtoms = false;
      let inBonds = false;
      for (const line of lines) {
        if (line.startsWith('M  V30 BEGIN ATOM')) { inAtoms = true; inBonds = false; continue; }
        if (line.startsWith('M  V30 END ATOM')) { inAtoms = false; continue; }
        if (line.startsWith('M  V30 BEGIN BOND')) { inBonds = true; continue; }
        if (line.startsWith('M  V30 END BOND')) { inBonds = false; continue; }
        if (inAtoms) {
          const parts = line.split(/\s+/);
          if (parts.length >= 7 && /^-?\d/.test(parts[2])) {
            atoms.push({
              el: parts[3] || 'C',
              x: parseFloat(parts[4]) || 0,
              y: parseFloat(parts[5]) || 0,
              z: parseFloat(parts[6]) || 0,
            });
          }
        } else if (inBonds) {
          const parts = line.split(/\s+/);
          if (parts.length >= 6) {
            bonds.push({
              a: (parseInt(parts[4], 10) || 1) - 1,
              b: (parseInt(parts[5], 10) || 1) - 1,
              order: parts[3] === '2' ? 2 : parts[3] === '3' ? 3 : parts[3] === '4' ? 1.5 : 1,
            });
          }
        }
      }
      return { atoms, bonds };
    }

    /** V2000 fixed-column records: counts line + atom block + bond block. */
    function parseV2000(lines) {
      const atoms = [];
      const bonds = [];
      const counts = lines[3] || '';
      const nAtoms = parseInt(counts.slice(0, 3), 10) || 0;
      const nBonds = parseInt(counts.slice(3, 6), 10) || 0;
      for (let i = 0; i < nAtoms; i++) {
        const line = lines[4 + i] || '';
        const x = parseFloat(line.slice(0, 10));
        const y = parseFloat(line.slice(10, 20));
        const z = parseFloat(line.slice(20, 30));
        const el = (line.slice(31, 34) || '').trim() || 'C';
        atoms.push({
          el,
          x: Number.isFinite(x) ? x : 0,
          y: Number.isFinite(y) ? y : 0,
          z: Number.isFinite(z) ? z : 0,
        });
      }
      for (let i = 0; i < nBonds; i++) {
        const line = lines[4 + nAtoms + i] || '';
        bonds.push({
          a: (parseInt(line.slice(0, 3), 10) || 1) - 1,
          b: (parseInt(line.slice(3, 6), 10) || 1) - 1,
          order: parseInt(line.slice(6, 9), 10) || 1,
        });
      }
      return { atoms, bonds };
    }

    function default3DGeom() {
      const vw = window.innerWidth || 1200;
      const vh = window.innerHeight || 800;
      const w = Math.min(640, Math.max(MIN_W, vw - 2 * EDGE));
      const h = Math.min(540, Math.max(MIN_H, vh - 2 * EDGE));
      const x = Math.max(EDGE, Math.round((vw - w) / 2) + 24);
      const y = Math.max(EDGE, Math.round((vh - h) / 2) - 8);
      return { x, y, w, h };
    }

    function defaultAiGeom() {
      const vw = window.innerWidth || 1200;
      const vh = window.innerHeight || 800;
      const w = Math.min(860, Math.max(MIN_W, vw - 2 * EDGE));
      const h = Math.min(640, Math.max(MIN_H, vh - 2 * EDGE));
      const x = Math.max(EDGE, Math.round((vw - w) / 2));
      const y = Math.max(EDGE, Math.round((vh - h) / 2) - 20);
      return { x, y, w, h };
    }

    /**
     * In-app 3D window (fallback when the system window cannot open).
     * 3Dmol.js runs inside `3d.html`; the molfile and display style are
     * pushed over postMessage and re-sent once the viewer reports ready,
     * because the first push can race the iframe's listener.
     */
    function Chem3DWindow() {
      const [open, setOpen] = useState(false);
      const [molfile, setMolfile] = useState('');
      const [counts, setCounts] = useState(null);
      const [geom, setGeom] = useState(null);
      const [style, setStyle] = useState('ball');
      const [ready3d, setReady3d] = useState(false);
      const [zTop, setZTop] = useState(false);
      const frameRef = useRef(null);
      const latestRef = useRef({ molfile: '', style: 'ball' });
      latestRef.current = { molfile, style };

      useEffect(() => bridge.subscribe(() => {
        setZTop(bridge.topId === 'chem-draw-3d');
      }), []);

      useEffect(() => {
        bridge.set3D = (text) => {
          const model = parseMolfile(text);
          setMolfile(String(text || ''));
          setCounts(model.atoms.length ? { atoms: model.atoms.length, bonds: model.bonds.length } : null);
          setGeom((g) => g || default3DGeom());
          setOpen(true);
        };
        return () => { bridge.set3D = null; };
      });

      // Forward model + style to the 3Dmol iframe whenever they change.
      useEffect(() => {
        const frame = frameRef.current;
        if (frame && frame.contentWindow) {
          frame.contentWindow.postMessage({ type: 'chem3d', molfile, style }, '*');
        }
      }, [molfile, style]);

      // Learn when the iframe's viewer is ready, then push the model again
      // in case the earlier post raced the viewer's listener.
      useEffect(() => {
        function onMessage(event) {
          const frame = frameRef.current;
          if (!frame || event.source !== frame.contentWindow) return;
          if (event.data && event.data.type === 'chem3d-ready') {
            setReady3d(true);
            const latest = latestRef.current;
            if (latest.molfile) {
              frame.contentWindow.postMessage({ type: 'chem3d', molfile: latest.molfile, style: latest.style }, '*');
            }
          }
        }
        window.addEventListener('message', onMessage);
        return () => window.removeEventListener('message', onMessage);
      }, []);

      useEffect(() => {
        const onResize = () => setGeom((g) => (g ? clampGeom(g) : g));
        window.addEventListener('resize', onResize);
        return () => window.removeEventListener('resize', onResize);
      }, []);

      useEffect(() => {
        if (!open) return undefined;
        const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
      }, [open]);

      function onHeaderPointerDown(e) {
        if (e.button !== 0) return;
        if (e.target && e.target.closest && e.target.closest('.cd-win-btn')) return;
        e.preventDefault();
        const start = { x: e.clientX, y: e.clientY, g: geom };
        const onMove = (ev) => {
          setGeom(clampGeom({
            ...start.g,
            x: start.g.x + (ev.clientX - start.x),
            y: start.g.y + (ev.clientY - start.y),
          }));
        };
        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      }

      function onResizePointerDown(e) {
        if (e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        const start = { x: e.clientX, y: e.clientY, g: geom };
        const onMove = (ev) => {
          setGeom(clampGeom({
            ...start.g,
            w: start.g.w + (ev.clientX - start.x),
            h: start.g.h + (ev.clientY - start.y),
          }));
        };
        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      }

      return h(React.Fragment, null,
        h(StyleTag, null),
        molfile ? h('div', {
          className: 'cd-win',
          role: 'dialog',
          'aria-label': '3D 模型',
          onPointerDown: () => bridge.raise('chem-draw-3d'),
          style: {
            display: open ? 'flex' : 'none',
            left: geom.x,
            top: geom.y,
            width: geom.w,
            height: geom.h,
            zIndex: zTop ? 1000 : 900,
          },
        },
          h('div', { className: 'cd-win-bar', onPointerDown: onHeaderPointerDown },
            h('span', { className: 'cd-glyph', 'aria-hidden': true }, '🧊'),
            h('span', { className: 'cd-win-title' }, '3D 模型'),
            h('span', { className: 'cd-win-status' },
              counts ? counts.atoms + ' 个原子 · ' + counts.bonds + ' 条键' : ''),
            h('button', {
              className: 'cd-win-btn',
              type: 'button',
              title: '关闭',
              'aria-label': '关闭 3D 模型',
              onClick: () => setOpen(false),
            }, '✕'),
          ),
          h('div', { className: 'cd-win-body' },
            h('div', { className: 'cd-tools' },
              h('div', { className: 'cd-seg', role: 'group', 'aria-label': '显示样式' },
                h('button', {
                  className: 'cd-btn' + (style === 'ball' ? ' cd-btn-active' : ''),
                  type: 'button',
                  title: '球棍模型',
                  onClick: () => setStyle('ball'),
                }, '球棍'),
                h('button', {
                  className: 'cd-btn' + (style === 'spacefill' ? ' cd-btn-active' : ''),
                  type: 'button',
                  title: '空间填充模型',
                  onClick: () => setStyle('spacefill'),
                }, '空间填充'),
              ),
              h('span', { className: 'cd-win-status', style: { flex: '1 1 auto' } },
                ready3d ? '拖动旋转 · 滚轮缩放 · RDKit 3D 转换' : '正在加载 3D 渲染器…'),
            ),
            h('iframe', {
              ref: frameRef,
              className: 'cd-frame',
              src: '/chem-draw/3d.html',
              title: '3D 模型',
            }),
          ),
          h('div', {
            className: 'cd-win-resize',
            'aria-hidden': true,
            onPointerDown: onResizePointerDown,
          }),
        ) : null,
      );
    }

    // Invisible entry in the session-scoped dock: forwards the session props
    // that the composer owner provides. Occupants receive the standard hooks
    // (useInput/useSession) reliably; data props such as inputActions may be
    // delivered in some slots only, so every source is tried.
    /**
     * Invisible dock occupant that relays the session-scoped composer
     * actions (`inputActions`, input state, session id) into `bridge`, where
     * every floating window reads them. Slot props differ per host version,
     * so hook values and direct props are both accepted.
     */
    function SessionBridge(props) {
      const inputFromHook = props && typeof props.useInput === 'function' ? props.useInput((s) => s) : null;
      const sessionFromHook = props && typeof props.useSession === 'function' ? props.useSession((s) => s) : null;
      const sessionId = (props && props.sessionId) || (sessionFromHook && sessionFromHook.id) || '';
      const inputActions = props && props.inputActions ? props.inputActions : null;
      const inputState = (props && props.input) || inputFromHook || null;
      useEffect(() => {
        bridge.setSession(String(sessionId), inputActions, inputState, Object.keys(props || {}));
      });
      return null;
    }

    /** Composer tool-row launcher: board window first, in-app fallback. */
    function LaunchButton() {
      return h(React.Fragment, null,
        h(StyleTag, null),
        h('button', {
          className: 'cd-launch',
          type: 'button',
          title: '化学画板',
          'aria-haspopup': 'dialog',
          onClick: async () => {
            const ok = await openSystemBoard('');
            if (!ok) {
              if (bridge.showChooser) bridge.showChooser();
              else if (bridge.openWindow) bridge.openWindow();
            }
          },
        },
          h('span', { className: 'cd-glyph', 'aria-hidden': true }, '🧪'),
          h('span', null, '化学画板'),
        ),
        h('button', {
          className: 'cd-launch',
          type: 'button',
          title: '打开画板（其中的「3D 视图」按钮可转换结构）',
          'aria-haspopup': 'dialog',
          onClick: async () => {
            await openSystemBoard('');
          },
        },
          h('span', { className: 'cd-glyph', 'aria-hidden': true }, '🧊'),
          h('span', null, '3D 模型'),
        ),
      );
    }

    /**
     * In-app fallback drawing board (floating overlay with a Ketcher iframe).
     * Owns load / send-to-composer / copy / save / 3D actions, and keeps the
     * shared `bridge` callbacks in sync while it is mounted.
     */
    function ChemDrawWindow() {
      const [open, setOpen] = useState(false);
      const [mounted, setMounted] = useState(false);
      const [ready, setReady] = useState(false);
      const [smilesInput, setSmilesInput] = useState('');
      const [status, setStatus] = useState('');
      const [geom, setGeom] = useState(null);
      const [zTop, setZTop] = useState(false);
      const [session, setSession] = useState(() => ({ id: bridge.sessionId, actions: bridge.inputActions, input: bridge.inputState, keys: bridge.propsKeys }));
      const iframeRef = useRef(null);
      const ketcherRef = useRef(null);
      const initialRef = useRef(null);

      useEffect(() => bridge.subscribe(() => {
        setSession({ id: bridge.sessionId, actions: bridge.inputActions, input: bridge.inputState, keys: bridge.propsKeys });
      }), []);

      useEffect(() => bridge.subscribe(() => {
        setZTop(bridge.topId === 'chem-draw');
      }), []);

      useEffect(() => {
        bridge.openWindow = openPanel;
        bridge.view3D = view3D;
        bridge.openBoard = (structure, clear, name) => {
          initialRef.current = { structure: structure || '', clear: Boolean(clear), name: name || '' };
          openPanel();
          const k = ketcherRef.current;
          if (k) {
            initialRef.current = null;
            if (clear) {
              clearBoard();
            } else if (structure) {
              k.setMolecule(structure)
                .then(() => setStatus(name ? '已载入保存的画板「' + name + '」' : '已载入'))
                .catch((err) => fail('载入画板失败：' + (err && err.message ? err.message : '未知错误')));
            }
          }
        };
        return () => { bridge.openWindow = null; bridge.view3D = null; bridge.openBoard = null; };
      });

      useEffect(() => {
        function onMessage(event) {
          const frame = iframeRef.current;
          if (!frame || event.source !== frame.contentWindow) return;
          if (event.data && event.data.eventType === 'init') {
            ketcherRef.current = frame.contentWindow && frame.contentWindow.ketcher;
            bridge.ketcher = ketcherRef.current || null;
            setReady(Boolean(ketcherRef.current));
            // Pre-warm the RDKit 3D bridge so the first conversion is fast.
            fetch('/chem-draw/warm3d').catch(() => {});
            // Apply the content requested by the chooser (open saved / new).
            const init = initialRef.current;
            if (init && ketcherRef.current) {
              initialRef.current = null;
              if (init.clear) {
                clearBoard();
              } else if (init.structure) {
                ketcherRef.current.setMolecule(init.structure)
                  .then(() => setStatus(init.name ? '已载入保存的画板「' + init.name + '」' : '已载入'))
                  .catch((err) => fail('载入画板失败：' + (err && err.message ? err.message : '未知错误')));
              }
            }
          }
        }
        window.addEventListener('message', onMessage);
        return () => window.removeEventListener('message', onMessage);
      }, []);

      // AI-drawn structures now open a dedicated popup window (AiDrawWindow)
      // instead of mutating this user-owned board; see below.

      // Keep the window inside the viewport when the browser resizes.
      useEffect(() => {
        const onResize = () => setGeom((g) => (g ? clampGeom(g) : g));
        window.addEventListener('resize', onResize);
        return () => window.removeEventListener('resize', onResize);
      }, []);

      // Escape closes the window.
      useEffect(() => {
        if (!open) return undefined;
        const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
      }, [open]);

      function openPanel() {
        ensureChineseDefault();
        setGeom((g) => g || defaultGeom());
        setMounted(true);
        setOpen(true);
      }

      function closePanel() {
        setOpen(false);
      }

      function fail(msg) {
        setStatus(msg);
      }

      function getKetcher() {
        return ketcherRef.current;
      }

      async function loadSmiles() {
        const k = getKetcher();
        if (!k) { fail('编辑器尚未加载完成，请稍候再试'); return; }
        const value = smilesInput.trim();
        if (!value) { fail('请先输入要载入的结构（SMILES / Molfile / 反应式）'); return; }
        try {
          await k.setMolecule(value);
          setStatus('已载入');
        } catch (err) {
          fail('载入失败：' + (err && err.message ? err.message : '无法解析该结构'));
        }
      }

      async function copySmiles() {
        const k = getKetcher();
        if (!k) { fail('编辑器尚未加载完成，请稍候再试'); return; }
        try {
          const s = await k.getSmiles();
          await navigator.clipboard.writeText(s);
          setStatus('已复制 SMILES，粘贴到对话发给我即可');
        } catch (err) {
          fail('复制失败：' + (err && err.message ? err.message : '未知错误'));
        }
      }

      async function sendToChat() {
        const k = getKetcher();
        if (!k) { fail('编辑器尚未加载完成，请稍候再试'); return; }
        let s = '';
        try {
          s = await k.getSmiles();
        } catch (err) {
          fail('获取结构失败：' + (err && err.message ? err.message : '未知错误'));
          return;
        }
        if (!s) { fail('画板中还没有结构'); return; }
        const actions = session.actions;
        if (actions && typeof actions.captureInsertion === 'function' && typeof actions.insertText === 'function') {
          try {
            const span = actions.captureInsertion();
            const result = actions.insertText(s, span);
            if (result !== false) {
              setStatus('已发送到对话输入框');
              return;
            }
          } catch {
            /* fall through */
          }
        }
        const input = session.input;
        if (input && typeof input.insertText === 'function') {
          try {
            if (input.insertText(s) !== false) {
              setStatus('已发送到对话输入框');
              return;
            }
          } catch {
            /* fall through */
          }
        }
        if (input && typeof input.insert === 'function') {
          try {
            if (input.insert(s) !== false) {
              setStatus('已发送到对话输入框');
              return;
            }
          } catch {
            /* fall through */
          }
        }
        try {
          await navigator.clipboard.writeText(s);
          const input = session.input;
          const parts = [];
          parts.push(actions ? 'actions(' + Object.keys(actions).join('、') + ')' : 'actions:无');
          parts.push(input ? 'input(' + Object.keys(input).join('、') + ')' : 'input:无');
          parts.push('props(' + (session.keys && session.keys.length ? session.keys.join('、') : '空') + ')');
          setStatus('未能直接写入输入框（' + parts.join('，') + '），SMILES 已复制到剪贴板，请粘贴发送');
        } catch (err) {
          fail('发送失败，请手动复制该 SMILES：' + s);
        }
      }

      async function copyImage() {
        const k = getKetcher();
        if (!k) { fail('编辑器尚未加载完成，请稍候再试'); return; }
        try {
          const s = await k.getSmiles();
          const blob = await k.generateImage(s, { outputFormat: 'png' });
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
          setStatus('结构图已复制到剪贴板，可直接粘贴到对话');
        } catch (err) {
          fail('复制图片失败：' + (err && err.message ? err.message : '当前浏览器不支持'));
        }
      }

      async function clearBoard() {
        const k = getKetcher();
        if (!k) return;
        try {
          if (typeof k.clear === 'function') {
            await k.clear();
          } else {
            await k.setMolecule('\n  Ketcher\n\n  0  0  0  0  0  0  0  0  0  0999 V2000\nM  END');
          }
          setStatus('已新建空白画板');
        } catch (err) {
          fail('清空画板失败：' + (err && err.message ? err.message : '未知错误'));
        }
      }

      async function saveBoard() {
        const k = getKetcher();
        if (!k) { fail('编辑器尚未加载完成，请稍候再试'); return; }
        try {
          const smiles = (await k.getSmiles()) || '';
          if (!smiles) { fail('画板中还没有结构，无法保存'); return; }
          const now = new Date();
          const pad = (n) => String(n).padStart(2, '0');
          const name = '画板 ' + now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate())
            + ' ' + pad(now.getHours()) + ':' + pad(now.getMinutes());
          const list = loadSavedBoards();
          list.unshift({ name, smiles, savedAt: now.getTime() });
          persistSavedBoards(list);
          setStatus('已保存画板「' + name + '」，下次打开画板时可选择载入');
        } catch (err) {
          fail('保存失败：' + (err && err.message ? err.message : '未知错误'));
        }
      }

      async function view3D() {
        const k = getKetcher();
        if (!k) { fail('编辑器尚未加载完成，请稍候再试'); return; }
        let smiles = '';
        let mol = '';
        try { smiles = (await k.getSmiles()) || ''; } catch { /* keep trying with molfile */ }
        try { mol = (await k.getMolfile()) || ''; } catch { /* ignore */ }
        if (!smiles && !mol) { fail('画板中还没有结构，请先绘制'); return; }
        setStatus('正在生成 3D 模型…');
        const payloads = smiles ? [{ smiles }, { mol }] : [{ mol }];
        let lastError = null;
        for (const payload of payloads) {
          if (!payload.smiles && !payload.mol) continue;
          try {
            const res = await fetch('/chem-draw/open3d', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload),
            });
            const data = await res.json().catch(() => ({}));
            if (data.throttled) {
              setStatus('请稍候，3D 窗口正在打开…');
              return;
            }
            if (!res.ok || data.error) {
              throw new Error(data.error || ('转换失败（HTTP ' + res.status + '）'));
            }
            if (!data.molfile) throw new Error('转换结果为空');
            if (data.opened) {
              setStatus('已生成 3D 模型，已在独立窗口中打开');
              return;
            }
            if (typeof bridge.set3D !== 'function') {
              throw new Error('3D 视图尚未就绪，请稍后再试');
            }
            bridge.set3D(data.molfile);
            setStatus('已生成 3D 模型，可在 3D 窗口中旋转查看');
            return;
          } catch (err) {
            lastError = err;
          }
        }
        fail('3D 转换失败：' + (lastError && lastError.message ? lastError.message : '未知错误'));
      }

      function onHeaderPointerDown(e) {
        if (e.button !== 0) return;
        if (e.target && e.target.closest && e.target.closest('.cd-win-btn')) return;
        e.preventDefault();
        const start = { x: e.clientX, y: e.clientY, g: geom };
        const onMove = (ev) => {
          setGeom(clampGeom({
            ...start.g,
            x: start.g.x + (ev.clientX - start.x),
            y: start.g.y + (ev.clientY - start.y),
          }));
        };
        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      }

      function onResizePointerDown(e) {
        if (e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        const start = { x: e.clientX, y: e.clientY, g: geom };
        const onMove = (ev) => {
          setGeom(clampGeom({
            ...start.g,
            w: start.g.w + (ev.clientX - start.x),
            h: start.g.h + (ev.clientY - start.y),
          }));
        };
        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      }

      return h(React.Fragment, null,
        h(StyleTag, null),
        mounted ? h('div', {
          className: 'cd-win',
          role: 'dialog',
          'aria-label': '化学画板',
          onPointerDown: () => bridge.raise('chem-draw'),
          style: {
            display: open ? 'flex' : 'none',
            left: geom.x,
            top: geom.y,
            width: geom.w,
            height: geom.h,
            zIndex: zTop ? 1000 : 900,
          },
        },
          h('div', { className: 'cd-win-bar', onPointerDown: onHeaderPointerDown },
            h('span', { className: 'cd-glyph', 'aria-hidden': true }, '🧪'),
            h('span', { className: 'cd-win-title' }, '化学画板'),
            ready
              ? h('span', { className: 'cd-win-status' }, status || '')
              : h('span', { className: 'cd-win-status' }, '正在加载编辑器…'),
            h('button', {
              className: 'cd-win-btn',
              type: 'button',
              title: '关闭',
              'aria-label': '关闭化学画板',
              onClick: closePanel,
            }, '✕'),
          ),
          h('div', { className: 'cd-win-body' },
            h('iframe', {
              ref: iframeRef,
              className: 'cd-frame',
              src: KETCHER_URL,
              title: '化学结构编辑器',
            }),
            h('div', { className: 'cd-tools' },
              h('input', {
                className: 'cd-input',
                type: 'text',
                value: smilesInput,
                placeholder: '粘贴 SMILES / Molfile / 反应式，回车或点「载入」',
                onChange: (e) => setSmilesInput(e.target.value),
                onKeyDown: (e) => { if (e.key === 'Enter') loadSmiles(); },
              }),
              h('button', { className: 'cd-btn', type: 'button', onClick: loadSmiles }, '载入'),
              h('button', { className: 'cd-btn cd-btn-primary', type: 'button', onClick: sendToChat }, '发送到对话'),
              h('button', { className: 'cd-btn', type: 'button', onClick: saveBoard }, '保存画板'),
              h('button', { className: 'cd-btn', type: 'button', onClick: view3D }, '3D 视图'),
              h('button', { className: 'cd-btn', type: 'button', onClick: copySmiles }, '复制 SMILES'),
              h('button', { className: 'cd-btn', type: 'button', onClick: copyImage }, '复制图片'),
            ),
            h('div', { className: 'cd-status', role: 'status' },
              ready ? (status || '') : '正在加载编辑器…',
            ),
          ),
          h('div', {
            className: 'cd-win-resize',
            'aria-hidden': true,
            onPointerDown: onResizePointerDown,
          }),
        ) : null,
      );
    }

    // ---------------------------------------------------------------------
    // Dedicated popup for structures the assistant drew via `chem_draw`.
    // It polls the host's pending slot on its own — regardless of whether the
    // user ever opened their manual board — then opens a FRESH Ketcher board
    // in a separate floating window and acks only after the structure was
    // actually drawn, so a slow editor startup can never swallow it.
    // ---------------------------------------------------------------------
    function AiDrawWindow() {
      const [open, setOpen] = useState(false);
      const [mounted, setMounted] = useState(false);
      const [ready, setReady] = useState(false);
      const [status, setStatus] = useState('');
      const [geom, setGeom] = useState(null);
      const [zTop, setZTop] = useState(false);
      const [session, setSession] = useState(() => ({ actions: bridge.inputActions }));
      const iframeRef = useRef(null);
      const ketcherRef = useRef(null);
      const pendingRef = useRef(null);
      const pendingModeRef = useRef('molecule');
      const ackedRef = useRef(true);
      const nativeRef = useRef({ structure: null, sightings: 0 });

      useEffect(() => bridge.subscribe(() => {
        setSession({ actions: bridge.inputActions });
      }), []);

      useEffect(() => bridge.subscribe(() => {
        setZTop(bridge.topId === 'chem-draw-ai');
      }), []);

      function ack() {
        if (ackedRef.current) return;
        ackedRef.current = true;
        pendingRef.current = null;
        fetch('/chem-draw/pending?ack=1').catch(() => {});
      }

      function deliver(structure, mode) {
        const k = ketcherRef.current;
        if (!k) return;
        const helm = /^[A-Z]+\d*\{/.test(structure) && /\$\$\$/.test(structure);
        const loader = mode === 'macromolecule'
          ? Promise.resolve().then(() => {
              if (typeof k.switchToMacromoleculesMode === 'function') {
                try { k.switchToMacromoleculesMode(); } catch { /* ignore */ }
              }
            }).then(() => (helm && typeof k.setHelm === 'function' ? k.setHelm(structure) : k.setMolecule(structure)))
          : k.setMolecule(structure);
        loader
          .then(() => {
            if (pendingRef.current === structure) {
              ack();
              setStatus('已载入助手绘制的结构');
            }
          })
          .catch(() => {
            if (pendingRef.current === structure) setStatus('结构载入失败，稍后自动重试');
          });
      }

      // Poll the host's pending slot regardless of window state, so the
      // popup appears even if the user never touched the manual board.
      //
      // The host opens a dedicated system window (WinForms + WebView2) whose
      // popup page draws the structure and acks by itself. If it never acks
      // (no WebView2 runtime, spawn failure, or draw failure), fall back to
      // the in-app window after a grace period.
      useEffect(() => {
        const timer = setInterval(async () => {
          try {
            const res = await fetch('/chem-draw/pending');
            if (!res.ok) return;
            const data = await res.json();
            if (!data || !data.structure) {
              nativeRef.current.structure = null;
              nativeRef.current.sightings = 0;
              return;
            }
            const s = data.structure;
            if (nativeRef.current.structure !== s) {
              nativeRef.current = { structure: s, sightings: 1 };
              return;
            }
            nativeRef.current.sightings += 1;
            if (nativeRef.current.sightings > 20) {
              // The system-window path did not deliver; use the in-app window.
              ensureChineseDefault();
              pendingRef.current = s;
              pendingModeRef.current = data.mode === 'macromolecule' ? 'macromolecule' : 'molecule';
              ackedRef.current = false;
              setGeom((g) => g || defaultAiGeom());
              setMounted(true);
              setOpen(true);
              deliver(s, pendingModeRef.current);
            }
          } catch {
            /* ignore transient poll failures */
          }
        }, 1500);
        return () => clearInterval(timer);
      }, []);

      // Learn when this window's Ketcher iframe is ready, then draw the
      // pending structure (covers the race where the poll ran before init).
      useEffect(() => {
        function onMessage(event) {
          const frame = iframeRef.current;
          if (!frame || event.source !== frame.contentWindow) return;
          if (event.data && event.data.eventType === 'init') {
            ketcherRef.current = frame.contentWindow && frame.contentWindow.ketcher;
            setReady(Boolean(ketcherRef.current));
            // Pre-warm the RDKit 3D bridge so the first conversion is fast.
            fetch('/chem-draw/warm3d').catch(() => {});
            const structure = pendingRef.current;
            if (structure && ketcherRef.current) deliver(structure, pendingModeRef.current);
          }
        }
        window.addEventListener('message', onMessage);
        return () => window.removeEventListener('message', onMessage);
      }, []);

      // Escape closes the popup.
      useEffect(() => {
        if (!open) return undefined;
        const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
      }, [open]);

      useEffect(() => {
        const onResize = () => setGeom((g) => (g ? clampGeom(g) : g));
        window.addEventListener('resize', onResize);
        return () => window.removeEventListener('resize', onResize);
      }, []);

      function onHeaderPointerDown(e) {
        if (e.button !== 0) return;
        if (e.target && e.target.closest && e.target.closest('.cd-win-btn')) return;
        e.preventDefault();
        const start = { x: e.clientX, y: e.clientY, g: geom };
        const onMove = (ev) => {
          setGeom(clampGeom({
            ...start.g,
            x: start.g.x + (ev.clientX - start.x),
            y: start.g.y + (ev.clientY - start.y),
          }));
        };
        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      }

      async function sendToChat() {
        const k = ketcherRef.current;
        if (!k) { setStatus('编辑器尚未加载完成，请稍候再试'); return; }
        let s = '';
        try {
          s = await k.getSmiles();
        } catch (err) {
          setStatus('获取结构失败：' + (err && err.message ? err.message : '未知错误'));
          return;
        }
        if (!s) { setStatus('画板中还没有结构'); return; }
        const actions = session.actions;
        if (actions && typeof actions.captureInsertion === 'function' && typeof actions.insertText === 'function') {
          try {
            const span = actions.captureInsertion();
            if (actions.insertText(s, span) !== false) {
              setStatus('已发送到对话输入框');
              return;
            }
          } catch {
            /* fall through */
          }
        }
        try {
          await navigator.clipboard.writeText(s);
          setStatus('未能写入输入框，SMILES 已复制到剪贴板，请粘贴发送');
        } catch (err) {
          setStatus('发送失败，请手动复制该 SMILES：' + s);
        }
      }

      async function copySmiles() {
        const k = ketcherRef.current;
        if (!k) { setStatus('编辑器尚未加载完成，请稍候再试'); return; }
        try {
          const s = await k.getSmiles();
          await navigator.clipboard.writeText(s);
          setStatus('已复制 SMILES');
        } catch (err) {
          setStatus('复制失败：' + (err && err.message ? err.message : '未知错误'));
        }
      }

      async function view3D() {
        const k = ketcherRef.current;
        if (!k) { setStatus('编辑器尚未加载完成，请稍候再试'); return; }
        let smiles = '';
        let mol = '';
        try { smiles = (await k.getSmiles()) || ''; } catch { /* keep trying with molfile */ }
        try { mol = (await k.getMolfile()) || ''; } catch { /* ignore */ }
        if (!smiles && !mol) { setStatus('画板中还没有结构'); return; }
        setStatus('正在生成 3D 模型…');
        const payloads = smiles ? [{ smiles }, { mol }] : [{ mol }];
        let lastError = null;
        for (const payload of payloads) {
          if (!payload.smiles && !payload.mol) continue;
          try {
            const res = await fetch('/chem-draw/open3d', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload),
            });
            const data = await res.json().catch(() => ({}));
            if (data.throttled) {
              setStatus('请稍候，3D 窗口正在打开…');
              return;
            }
            if (!res.ok || data.error) {
              throw new Error(data.error || ('转换失败（HTTP ' + res.status + '）'));
            }
            if (!data.molfile) throw new Error('转换结果为空');
            if (data.opened) {
              setStatus('已生成 3D 模型，已在独立窗口中打开');
              return;
            }
            if (typeof bridge.set3D !== 'function') {
              throw new Error('3D 视图尚未就绪，请稍后再试');
            }
            bridge.set3D(data.molfile);
            setStatus('已生成 3D 模型，可在 3D 窗口中旋转查看');
            return;
          } catch (err) {
            lastError = err;
          }
        }
        setStatus('3D 转换失败：' + (lastError && lastError.message ? lastError.message : '未知错误'));
      }

      async function copyImage() {
        const k = ketcherRef.current;
        if (!k) { setStatus('编辑器尚未加载完成，请稍候再试'); return; }
        try {
          const s = await k.getSmiles();
          const blob = await k.generateImage(s, { outputFormat: 'png' });
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
          setStatus('结构图已复制到剪贴板，可直接粘贴到对话');
        } catch (err) {
          setStatus('复制图片失败：' + (err && err.message ? err.message : '当前浏览器不支持'));
        }
      }

      return h(React.Fragment, null,
        h(StyleTag, null),
        mounted ? h('div', {
          className: 'cd-win',
          role: 'dialog',
          'aria-label': '助手绘制的结构',
          onPointerDown: () => bridge.raise('chem-draw-ai'),
          style: {
            display: open ? 'flex' : 'none',
            left: geom.x,
            top: geom.y,
            width: geom.w,
            height: geom.h,
            zIndex: zTop ? 1000 : 900,
          },
        },
          h('div', { className: 'cd-win-bar', onPointerDown: onHeaderPointerDown },
            h('span', { className: 'cd-glyph', 'aria-hidden': true }, '🧪'),
            h('span', { className: 'cd-win-title' }, '助手绘制的结构'),
            h('span', { className: 'cd-win-status' },
              ready ? (status || '') : '正在加载编辑器…'),
            h('button', {
              className: 'cd-win-btn',
              type: 'button',
              title: '关闭',
              'aria-label': '关闭助手绘制的结构',
              onClick: () => setOpen(false),
            }, '✕'),
          ),
          h('div', { className: 'cd-win-body' },
            h('iframe', {
              ref: iframeRef,
              className: 'cd-frame',
              src: KETCHER_URL,
              title: '化学结构编辑器',
            }),
            h('div', { className: 'cd-tools' },
              h('button', { className: 'cd-btn cd-btn-primary', type: 'button', onClick: sendToChat }, '发送到对话'),
              h('button', { className: 'cd-btn', type: 'button', onClick: view3D }, '3D 视图'),
              h('button', { className: 'cd-btn', type: 'button', onClick: copySmiles }, '复制 SMILES'),
              h('button', { className: 'cd-btn', type: 'button', onClick: copyImage }, '复制图片'),
              h('span', { className: 'cd-win-status', style: { flex: '1 1 auto' } }, '助手每次绘制都会在此弹出新画板'),
            ),
          ),
        ) : null,
      );
    }

    // ---------------------------------------------------------------------
    // Invisible coordinator for the native system window. The popup page
    // (assets/agent-popup.html) posts its requests to /chem-draw/native-action;
    // this bridge polls them and performs the parts that must happen in the
    // app window: writing the SMILES into the composer, and opening the
    // in-app 3D model window after conversion.
    // ---------------------------------------------------------------------
    /**
     * Write a SMILES string into the conversation composer using whichever
     * insertion API this DSH version exposes. Falls back to the clipboard;
     * never throws, because it runs inside a polling loop.
     */
    async function insertIntoComposer(smiles, actions) {
      if (!smiles) return;
      if (actions && typeof actions.captureInsertion === 'function' && typeof actions.insertText === 'function') {
        try {
          const span = actions.captureInsertion();
          if (actions.insertText(smiles, span) !== false) return;
        } catch {
          /* fall through */
        }
      }
      try {
        await navigator.clipboard.writeText(smiles);
      } catch {
        /* ignore */
      }
    }

    /**
     * Convert via the host route and hand the molfile to the in-app 3D
     * window; a system window opened by the host wins (returns early).
     */
    async function convertAndOpen3D(smiles) {
      if (!smiles) return;
      try {
        const res = await fetch('/chem-draw/open3d', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ smiles }),
        });
        const data = await res.json().catch(() => ({}));
        if (data.throttled) return;
        if (!res.ok || data.error || !data.molfile) return;
        if (data.opened) return;
        if (typeof bridge.set3D === 'function') bridge.set3D(data.molfile);
      } catch {
        /* ignore */
      }
    }

    /**
     * Invisible bridge for the native system window. `agent-popup.html` posts
     * requests to /chem-draw/native-action; this poller performs the parts
     * that must run in the app window (write into the composer, or show the
     * in-app 3D window when the host could not open a system one).
     */
    function AiNativeBridge() {
      const [actions, setActions] = useState(() => bridge.inputActions);

      useEffect(() => bridge.subscribe(() => {
        setActions(bridge.inputActions);
      }), []);

      useEffect(() => {
        const timer = setInterval(async () => {
          try {
            const res = await fetch('/chem-draw/native-action');
            if (!res.ok) return;
            const data = await res.json();
            if (!data || !data.action) return;
            if (data.action === 'send') {
              await insertIntoComposer(String(data.smiles || ''), actions);
            } else if (data.action === '3d') {
              await convertAndOpen3D(String(data.smiles || ''));
            }
          } catch {
            /* ignore transient poll failures */
          }
        }, 1200);
        return () => clearInterval(timer);
      }, [actions]);

      return null;
    }

    /** Saved-board chooser: start a blank board or reopen a snapshot. */
    function BoardChooserWindow() {
      const [open, setOpen] = useState(false);
      const [boards, setBoards] = useState([]);
      const [zTop, setZTop] = useState(false);

      useEffect(() => {
        bridge.showChooser = () => {
          setBoards(loadSavedBoards());
          setOpen(true);
        };
        return () => { bridge.showChooser = null; };
      });

      useEffect(() => bridge.subscribe(() => {
        setZTop(bridge.topId === 'chem-draw-chooser');
      }), []);

      useEffect(() => {
        if (!open) return undefined;
        const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
      }, [open]);

      function fmtTime(ts) {
        try {
          const d = new Date(ts);
          const pad = (n) => String(n).padStart(2, '0');
          return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
            + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
        } catch {
          return '';
        }
      }

      function removeBoard(index) {
        const list = loadSavedBoards();
        list.splice(index, 1);
        persistSavedBoards(list);
        setBoards(list.slice());
      }

      async function openSaved(entry) {
        setOpen(false);
        const ok = await openSystemBoard(entry.smiles);
        if (!ok && bridge.openBoard) bridge.openBoard(entry.smiles, false, entry.name);
      }

      async function openNew() {
        setOpen(false);
        const ok = await openSystemBoard('');
        if (!ok && bridge.openBoard) bridge.openBoard(null, true, '');
      }

      return h(React.Fragment, null,
        h(StyleTag, null),
        open ? h('div', {
          className: 'cd-win',
          role: 'dialog',
          'aria-label': '选择画板',
          onPointerDown: () => bridge.raise('chem-draw-chooser'),
          style: {
            display: 'flex',
            left: '50%',
            top: '50%',
            transform: 'translate(-50%, -50%)',
            width: 440,
            maxWidth: 'calc(100vw - 32px)',
            maxHeight: 'calc(100vh - 120px)',
            zIndex: zTop ? 1000 : 900,
          },
        },
          h('div', { className: 'cd-win-bar' },
            h('span', { className: 'cd-glyph', 'aria-hidden': true }, '🧪'),
            h('span', { className: 'cd-win-title' }, '打开画板'),
            h('button', {
              className: 'cd-win-btn',
              type: 'button',
              title: '关闭',
              'aria-label': '关闭画板选择',
              onClick: () => setOpen(false),
            }, '✕'),
          ),
          h('div', { className: 'cd-win-body', style: { overflow: 'auto' } },
            h('div', { style: { padding: 14, display: 'flex', flexDirection: 'column', gap: 12 } },
              h('button', {
                className: 'cd-btn cd-btn-primary',
                type: 'button',
                onClick: openNew,
                style: { padding: '10px 12px' },
              }, '＋ 新建画板'),
              h('div', { className: 'cd-win-status', style: { minHeight: 0 } },
                boards.length ? '已保存的画板' : '暂无已保存的画板'),
              boards.map((entry, index) => h('div', {
                key: String(entry.savedAt) + '-' + index,
                style: {
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  border: '1px solid var(--dsw-alias-border-l2)',
                  borderRadius: 8,
                  padding: '8px 10px',
                  background: 'var(--dsw-alias-bg-layer-2)',
                },
              },
                h('div', { style: { flex: '1 1 auto', minWidth: 0 } },
                  h('div', {
                    style: {
                      fontSize: 13,
                      color: 'var(--dsw-alias-label-primary)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    },
                  }, entry.name),
                  h('div', {
                    style: {
                      fontSize: 12,
                      color: 'var(--dsw-alias-label-secondary)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    },
                  }, (entry.smiles || '') + ' · ' + fmtTime(entry.savedAt)),
                ),
                h('button', { className: 'cd-btn', type: 'button', onClick: () => openSaved(entry) }, '打开'),
                h('button', { className: 'cd-btn', type: 'button', onClick: () => removeBoard(index) }, '删除'),
              )),
            ),
          ),
        ) : null,
      );
    }

    return {
      inject: ['slots'],
      /**
       * Client entry point. Every surface is a slot registration:
       * two composer-row entries (launcher + session bridge), an overlay
       * window per visual surface, and two invisible bridges that keep the
       * windows fed and service the system-window requests.
       */
      apply(ctx) {
        // Launcher inside the composer tool row (optimized entry position).
        ctx.slots.inject('conversation.input.left', () => ctx.slots.register({
          name: 'conversation.input.left', id: 'chem-draw-launch', order: 0, label: '化学画板',
        }, LaunchButton));
        // Composer-row bridge: the composer-bar subtree may deliver
        // inputActions here even when the dock does not.
        ctx.slots.inject('conversation.input.left', () => ctx.slots.register({
          name: 'conversation.input.left', id: 'chem-draw-input-bridge', order: 1,
        }, SessionBridge));
        // Invisible session bridge: forwards sessionId + inputActions.
        ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({
          name: 'conversation.input.dock', id: 'chem-draw-bridge',
        }, SessionBridge));
        // Independent floating window above every column.
        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay', id: 'chem-draw', order: 0, label: '化学画板',
        }, ChemDrawWindow));
        // Floating 3D model window (RDKit-powered 2D → 3D conversion).
        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay', id: 'chem-draw-3d', order: 1, label: '3D 模型',
        }, Chem3DWindow));
        // Board chooser: new board or a saved snapshot.
        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay', id: 'chem-draw-chooser', order: 2, label: '选择画板',
        }, BoardChooserWindow));
        // Dedicated popup for structures the assistant drew via `chem_draw`.
        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay', id: 'chem-draw-ai', order: 3, label: '助手绘制的结构',
        }, AiDrawWindow));
        // Invisible bridge that services the native system window's requests.
        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay', id: 'chem-draw-native-bridge', order: 4, label: '原生窗口桥接',
        }, AiNativeBridge));
      },
    };
  },
});
