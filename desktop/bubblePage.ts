import {
  AMBER_BG,
  AMBER_BG_DARK,
  AMBER_TEXT,
  AMBER_TEXT_DARK,
  BUBBLE_FOCUS,
  BUBBLE_SHADOW,
  COUNT_SHADOW,
  JARVIS_SOLID,
  JARVIS_SOLID_HOVER,
  ON_JARVIS,
} from './colors.js';

/** The window around the bubble: the button plus room for its shadow and
 *  the count that sits on its corner. */
export const BUBBLE_WINDOW_PX = 76;

/**
 * The compact chat folded into a round button (desktop/compactChat.ts): Jarvis's
 * ring on its blue, and how many «Te toca» wait on you. A page of its own
 * (data: URL, in a transparent window) so it costs no second office page. It
 * talks through the preload: drag moves the window, a click opens the chat,
 * the right button shows a small menu.
 */
const STYLE = `
html,body{margin:0;height:100%;background:transparent;overflow:hidden;user-select:none}
body{display:flex;align-items:center;justify-content:center;font-family:"Segoe UI",system-ui,sans-serif}
button{position:relative;width:52px;height:52px;border-radius:50%;border:0;padding:0;cursor:pointer;
background:${JARVIS_SOLID};color:${ON_JARVIS};display:flex;align-items:center;justify-content:center;
box-shadow:${BUBBLE_SHADOW};outline:none;touch-action:none}
button:hover{background:${JARVIS_SOLID_HOVER}}
button:focus-visible{box-shadow:0 0 0 3px ${BUBBLE_FOCUS},${BUBBLE_SHADOW}}
.count{position:absolute;top:-4px;right:-6px;min-width:20px;height:20px;padding:0 6px;box-sizing:border-box;
border-radius:10px;font-size:12px;line-height:20px;font-weight:500;text-align:center;
background:${AMBER_BG};color:${AMBER_TEXT};box-shadow:${COUNT_SHADOW}}
.dark .count{background:${AMBER_BG_DARK};color:${AMBER_TEXT_DARK}}
.count[hidden]{display:none}
.busy .arc{transform-origin:17px 17px;animation:turn 2.4s linear infinite}
@keyframes turn{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){.busy .arc{animation:none}}`;

const RING = `<svg width="30" height="30" viewBox="0 0 34 34" aria-hidden="true">
<circle cx="17" cy="17" r="15" fill="none" stroke="currentColor" stroke-width="1.5" opacity=".45"/>
<g class="arc"><circle cx="17" cy="17" r="10" fill="none" stroke="currentColor" stroke-width="2.5" stroke-dasharray="40 12" stroke-linecap="round"/></g>
<circle cx="17" cy="17" r="3.5" fill="currentColor"/></svg>`;

// Plain JS in the page: the preload's oficinaDesktop.compact does the rest.
const SCRIPT = `
const api = window.oficinaDesktop && window.oficinaDesktop.compact;
const button = document.querySelector('button');
const count = document.querySelector('.count');
let start = null;
let moved = false;
button.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  start = { x: e.screenX, y: e.screenY };
  moved = false;
  try { button.setPointerCapture(e.pointerId); } catch {}
  api.dragStart();
});
button.addEventListener('pointermove', (e) => {
  if (!start) return;
  const dx = e.screenX - start.x, dy = e.screenY - start.y;
  if (!moved && Math.hypot(dx, dy) < 4) return;
  moved = true;
  api.drag(dx, dy);
});
button.addEventListener('pointerup', () => {
  if (!start) return;
  start = null;
  if (moved) api.dragEnd(); else api.expand();
});
button.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); api.expand(); }
});
button.addEventListener('contextmenu', (e) => { e.preventDefault(); api.bubbleMenu(); });
api.onBubble((s) => {
  document.body.classList.toggle('dark', !!s.dark);
  button.classList.toggle('busy', s.mood === 'busy');
  count.hidden = !s.waiting;
  count.textContent = s.waiting > 9 ? '9+' : String(s.waiting || '');
  const asks = s.waiting === 1 ? '1 te toca' : s.waiting + ' te tocan';
  button.title = 'Abrir el chat con Jarvis' + (s.waiting ? ' (' + asks + ')' : '');
  button.setAttribute('aria-label', button.title);
});`;

export const bubblePage = (): string =>
  'data:text/html;charset=utf-8,' +
  encodeURIComponent(
    `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Jarvis</title><style>${STYLE}</style></head>` +
      `<body><button type="button" title="Abrir el chat con Jarvis" aria-label="Abrir el chat con Jarvis">${RING}<span class="count" hidden></span></button>` +
      `<script>${SCRIPT}</script></body></html>`,
  );
