// ── Sounds (notificationSound.ts) ──────────────────────────
/** One note of a sound: pitch, when it starts and how long it rings. */
export interface SoundNote {
  hz: number;
  at: number;
  ring: number;
}
/** An agent finished with nothing for you: a soft "plin", a quick rising
 *  C-major arpeggio rung like a little bell (C6 E6 G6), at half the volume it
 *  had when it also announced "te toca" (that is its own sound now). */
export const DONE_NOTES: readonly SoundNote[] = [
  { hz: 1046.5, at: 0, ring: 0.45 },
  { hz: 1318.51, at: 0.07, ring: 0.45 },
  { hz: 1567.98, at: 0.14, ring: 0.6 },
];
export const DONE_VOLUME = 0.05;
/** One hit on wood: its pitch, when it lands, how long it rings. */
export interface WoodHit {
  hz: number;
  at: number;
  ring: number;
  /** How hard, against the sound's volume (1 when left out). */
  force?: number;
}
/** A sound made of the office's wood (effects/soundSynth.ts): each hit is a
 *  sine body, one inharmonic overtone (a wooden bar's second mode) and a
 *  short click of band-passed noise. */
export interface WoodSound {
  hits: readonly WoodHit[];
  volume: number;
  /** The body starts this many times higher and falls to its pitch in 25 ms:
   *  the thud of a knuckle (1: no fall). */
  thud: number;
  /** The overtone's pitch, as a multiple of the body's. */
  overtone: number;
  overtoneLevel: number;
  /** Centre of the click's band. */
  clickHz: number;
  clickLevel: number;
}
/** The same wood for every sound that calls you, so there is nothing new to learn. */
const WOOD = { overtone: 2.76, clickHz: 1400 } as const;
/** Something blocks an agent until you answer (a permission, a question):
 *  a knock on the door, two low knuckle hits on wood (G3). */
export const DOOR_SOUND: WoodSound = {
  ...WOOD,
  hits: [
    { hz: 196, at: 0, ring: 0.2 },
    { hz: 196, at: 0.17, ring: 0.2, force: 0.85 },
  ],
  volume: 0.32,
  thud: 1.3,
  // Strong enough that a laptop's small speakers, which lose the body, still knock.
  overtoneLevel: 0.8,
  clickLevel: 0.5,
};
/** A finished turn left you something ("te toca": merge, try): two soft
 *  notes going up a fourth on the same wood (D5, G5), well below the door. */
export const TETOCA_SOUND: WoodSound = {
  ...WOOD,
  hits: [
    { hz: 587.33, at: 0, ring: 0.3 },
    { hz: 783.99, at: 0.13, ring: 0.42 },
  ],
  volume: 0.055,
  thud: 1,
  overtoneLevel: 0.25,
  clickLevel: 0.15,
};
/** Something you sent did not reach the agent: one plain tap on the same
 *  wood (G3), softer than the door. */
export const BONK_SOUND: WoodSound = {
  ...WOOD,
  hits: [{ hz: 196, at: 0, ring: 0.22 }],
  volume: 0.2,
  thud: 1.15,
  overtoneLevel: 0.5,
  clickLevel: 0.3,
};
/** "Hecho" pressed or a PR merged: a short sparkle up (G5 B5 D6 G6, an
 *  octave below where it used to shrill), quieter than the rest. */
export const CHEER_NOTES: readonly SoundNote[] = [
  { hz: 783.99, at: 0, ring: 0.25 },
  { hz: 987.77, at: 0.05, ring: 0.25 },
  { hz: 1174.66, at: 0.1, ring: 0.25 },
  { hz: 1567.98, at: 0.15, ring: 0.4 },
];
export const CHEER_VOLUME = 0.06;

/** Default/fallback palette count (bundled characters). Actual count comes from getLoadedCharacterCount(). */
export const PALETTE_COUNT = 6;

// ── WebSocket reconnect (standalone only) ────────────────────
/** Reconnect backoff ladder shared by the /ws transport and every terminal
 *  socket (transport/reconnectBackoff.ts). The last rung repeats. */
export const WS_RECONNECT_DELAYS_MS = [250, 500, 1_000, 2_000, 4_000] as const;

// ── Terminal drawer (standalone only) ────────────────────────

// This file is the one place inline colors are allowed (see eslint.config.js),
// which is why xterm's theme lives here rather than next to the component.

// The panel docks on an edge (right by default; the operator picks it in
// Ajustes), in flow beside the office region, which flexes to fill the rest.
/** Open width the panel starts at, in px; the user can drag to resize. */
export const TERMINAL_DRAWER_DEFAULT_WIDTH_PX = 520;
/** Clamp for the drag: never narrower than this. */
export const TERMINAL_DRAWER_MIN_WIDTH_PX = 320;
/** Clamp for the drag: never wider than this fraction of the window. */
export const TERMINAL_DRAWER_MAX_WIDTH_RATIO = 0.8;
/** Same three, for a panel docked above or below the office. */
export const TERMINAL_DRAWER_DEFAULT_HEIGHT_PX = 340;
export const TERMINAL_DRAWER_MIN_HEIGHT_PX = 180;
export const TERMINAL_DRAWER_MAX_HEIGHT_RATIO = 0.75;
/** Width of the always-visible agent-card column beside the office — fits the
 *  stacked agent cards (40px mug shot + 16px close/status column + card
 *  chrome ≈ 63px, plus a little air each side). */
export const TERMINAL_SIDEBAR_WIDTH_PX = 72;
/** Height of the same cards laid out as a row (panel docked top or bottom). */
export const TERMINAL_STRIP_HEIGHT_PX = 64;
/** Grab width of the drag handle on the panel's inner edge. */
export const TERMINAL_DRAWER_RESIZE_HANDLE_PX = 6;

/** Terminal CONTENT is monospace on purpose: FS Pixel Sans is not a mono font,
 *  and a TUI mis-renders in a proportional face. The drawer chrome around it
 *  still uses the pixel font. */
export const TERMINAL_FONT_FAMILY =
  'ui-monospace, SFMono-Regular, Menlo, Consolas, "DejaVu Sans Mono", monospace';
export const TERMINAL_FONT_SIZE_PX = 13;
/** The chat view's default font size (chatFont.ts zooms it, 12–20). */
export const CHAT_FONT_SIZE_PX = 14;
/** Lines xterm retains client-side (independent of the server's replay ring). */
export const TERMINAL_SCROLLBACK_LINES = 5_000;
/** Debounce for propagating a resize to the PTY (fit on every frame thrashes it). */
export const TERMINAL_RESIZE_DEBOUNCE_MS = 100;
/** URL schemes a click in the terminal pane may open (see terminalLinks.ts). */
export const TERMINAL_LINK_PROTOCOLS: readonly string[] = ['http:', 'https:'];
/** window.open features for terminal links: no opener handle, no Referer. */
export const TERMINAL_LINK_WINDOW_FEATURES = 'noopener,noreferrer';
/** THE plain-URL pattern of the terminal pane: TerminalPane hands it to
 *  @xterm/addon-web-links (`urlRegex`) for mouse clicks and urlAtCell matches
 *  it for touch taps, so a URL that is clickable is exactly one that is
 *  tappable. Equivalent to the addon's built-in strictUrlRegex. Deliberately
 *  NOT global: the addon rebuilds it as `new RegExp(source, flags + 'g')`, so
 *  a `g` here would throw on the duplicate flag; matchAll callers make their
 *  own global copy. */
export const TERMINAL_URL_PATTERN =
  /(https?|HTTPS?):[/]{2}[^\s"'!*(){}|\\^<>`]*[^\s"':,.!?{}|\\^~[\]`()<>]/;
/** Largest OSC 52 clipboard write the terminal honours (clipboardKeys.ts),
 *  in base64 characters (~3 MB of text). Bigger ones are dropped rather than
 *  decoded: a runaway program shouldn't be able to stall the page. */
export const TERMINAL_OSC52_MAX_BASE64_CHARS = 4_000_000;

/** Light or dark: what Claude Code's theme is made for, and the base of
 *  every terminal scheme. Which scheme is in use: terminalLook.ts. */
export type { TerminalLook } from '../../core/src/messages.js';

/** The 16 ANSI colours plus the basics, all #rrggbb (the decorations are
 *  derived from them, terminalSchemes.ts). */
export interface TerminalPalette {
  background: string;
  foreground: string;
  /** The scheme's highlight: cursor, your messages' band, the active match. */
  accent: string;
  black: string;
  red: string;
  green: string;
  yellow: string;
  blue: string;
  magenta: string;
  cyan: string;
  white: string;
  brightBlack: string;
  brightRed: string;
  brightGreen: string;
  brightYellow: string;
  brightBlue: string;
  brightMagenta: string;
  brightCyan: string;
  brightWhite: string;
}

export interface TerminalPreset {
  id: string;
  label: string;
  look: 'light' | 'dark';
  palette: TerminalPalette;
}

/** The terminal's colour schemes (Ajustes → Colores de la terminal). The
 *  first dark and the first light one are what "Automático" picks. */
export const TERMINAL_PRESETS: readonly TerminalPreset[] = [
  {
    id: 'calido',
    label: 'Cálido',
    look: 'dark',
    palette: {
      background: '#24201d',
      foreground: '#ece5de',
      accent: '#d97757',
      black: '#2e2925',
      red: '#d14249',
      green: '#89d185',
      yellow: '#cca700',
      blue: '#3794ff',
      magenta: '#746fff',
      cyan: '#4ad9d9',
      white: '#e9e9e8',
      brightBlack: '#6b6058',
      brightRed: '#ff6b72',
      brightGreen: '#a8e5a4',
      brightYellow: '#ffd700',
      brightBlue: '#66aaff',
      brightMagenta: '#a29bff',
      brightCyan: '#7fe8e8',
      brightWhite: '#ffffff',
    },
  },
  {
    id: 'papel',
    label: 'Papel',
    look: 'light',
    palette: {
      background: '#fffdf9',
      foreground: '#2e2925',
      accent: '#d97757',
      black: '#2e2925',
      red: '#c4314b',
      green: '#2e7d32',
      yellow: '#8a6400',
      blue: '#1f5fbf',
      magenta: '#8a3ab9',
      cyan: '#0e7490',
      white: '#8f867c',
      brightBlack: '#7a7068',
      brightRed: '#d14249',
      brightGreen: '#3a9440',
      brightYellow: '#a67c00',
      brightBlue: '#2f74d6',
      brightMagenta: '#9b4fcc',
      brightCyan: '#11899e',
      brightWhite: '#6b6058',
    },
  },
  {
    id: 'medianoche',
    label: 'Medianoche',
    look: 'dark',
    palette: {
      background: '#1a1b26',
      foreground: '#c0caf5',
      accent: '#7aa2f7',
      black: '#15161e',
      red: '#f7768e',
      green: '#9ece6a',
      yellow: '#e0af68',
      blue: '#7aa2f7',
      magenta: '#bb9af7',
      cyan: '#7dcfff',
      white: '#a9b1d6',
      brightBlack: '#565f89',
      brightRed: '#ff899d',
      brightGreen: '#afd67a',
      brightYellow: '#e9c582',
      brightBlue: '#8db0ff',
      brightMagenta: '#c7a9ff',
      brightCyan: '#a4daff',
      brightWhite: '#c0caf5',
    },
  },
  {
    id: 'nordico',
    label: 'Nórdico',
    look: 'dark',
    palette: {
      background: '#2e3440',
      foreground: '#d8dee9',
      accent: '#88c0d0',
      black: '#3b4252',
      red: '#bf616a',
      green: '#a3be8c',
      yellow: '#ebcb8b',
      blue: '#81a1c1',
      magenta: '#b48ead',
      cyan: '#88c0d0',
      white: '#e5e9f0',
      brightBlack: '#616e88',
      brightRed: '#d08770',
      brightGreen: '#b5cfa0',
      brightYellow: '#f0d9a8',
      brightBlue: '#94b3d1',
      brightMagenta: '#c5a3c0',
      brightCyan: '#8fbcbb',
      brightWhite: '#eceff4',
    },
  },
  {
    id: 'dracula',
    label: 'Drácula',
    look: 'dark',
    palette: {
      background: '#282a36',
      foreground: '#f8f8f2',
      accent: '#ff79c6',
      black: '#21222c',
      red: '#ff5555',
      green: '#50fa7b',
      yellow: '#f1fa8c',
      blue: '#bd93f9',
      magenta: '#ff79c6',
      cyan: '#8be9fd',
      white: '#f8f8f2',
      brightBlack: '#6272a4',
      brightRed: '#ff6e6e',
      brightGreen: '#69ff94',
      brightYellow: '#ffffa5',
      brightBlue: '#d6acff',
      brightMagenta: '#ff92df',
      brightCyan: '#a4ffff',
      brightWhite: '#ffffff',
    },
  },
  {
    id: 'bosque',
    label: 'Bosque',
    look: 'dark',
    palette: {
      background: '#1d2420',
      foreground: '#dfe8dc',
      accent: '#8fc98a',
      black: '#26302a',
      red: '#e06c6c',
      green: '#8fc98a',
      yellow: '#e5c07b',
      blue: '#7fb4d6',
      magenta: '#c792d6',
      cyan: '#6fc2b4',
      white: '#cfd8cc',
      brightBlack: '#64736a',
      brightRed: '#f08080',
      brightGreen: '#a6dba1',
      brightYellow: '#f0d08f',
      brightBlue: '#9ccbe8',
      brightMagenta: '#d9a8e6',
      brightCyan: '#8ad6c9',
      brightWhite: '#f2f7f0',
    },
  },
  {
    id: 'solarizado',
    label: 'Solarizado',
    look: 'light',
    palette: {
      background: '#fdf6e3',
      foreground: '#586e75',
      accent: '#cb4b16',
      black: '#073642',
      red: '#dc322f',
      green: '#859900',
      yellow: '#b58900',
      blue: '#268bd2',
      magenta: '#d33682',
      cyan: '#2aa198',
      white: '#93a1a1',
      brightBlack: '#839496',
      brightRed: '#cb4b16',
      brightGreen: '#6c7d00',
      brightYellow: '#a07800',
      brightBlue: '#1f74b0',
      brightMagenta: '#6c71c4',
      brightCyan: '#23877f',
      brightWhite: '#657b83',
    },
  },
  {
    id: 'rosa',
    label: 'Rosa',
    look: 'light',
    palette: {
      background: '#fff5f7',
      foreground: '#3d2b33',
      accent: '#e2709a',
      black: '#3d2b33',
      red: '#c4314b',
      green: '#2e7d4f',
      yellow: '#9a6a00',
      blue: '#3b5fc4',
      magenta: '#b03c86',
      cyan: '#1f7a8c',
      white: '#9c8a91',
      brightBlack: '#8a7880',
      brightRed: '#d9485f',
      brightGreen: '#3a9460',
      brightYellow: '#b07d00',
      brightBlue: '#4f74d6',
      brightMagenta: '#c4529a',
      brightCyan: '#2a8fa3',
      brightWhite: '#6b5a61',
    },
  },
];

/** "Personalizado" starts from these (the warm dark scheme's basics). */
export const TERMINAL_CUSTOM_DEFAULT = {
  background: '#24201d',
  foreground: '#ece5de',
  accent: '#d97757',
} as const;

/** Mixing toward white or black (terminalSchemes.ts, the derived colours). */
export const MIX_WHITE = '#ffffff';
export const MIX_BLACK = '#000000';

/** Text darker or lighter than this against its background is nudged until
 *  it reads — the net under a scheme that does not match Claude Code's theme
 *  (dark text on the dark terminal was unreadable, 2026-10-19). */
export const TERMINAL_MIN_CONTRAST = 3;

/** Width of xterm's overview ruler, where your messages and the search
 *  matches show up beside the scrollbar. */
export const TERMINAL_OVERVIEW_RULER_PX = 8;

// ── Touch input (every surface) ──────────────────────────────
/** Tap slop shared by every touch surface (withinTapSlop): a finger that
 *  travels less than this from where it landed is still a tap; beyond it the
 *  gesture becomes that surface's drag (pan, scroll, reorder). */
export const TOUCH_TAP_MAX_MOVE_PX = 10;
/** A press longer than this is not a tap even if the finger never moved. */
export const TOUCH_TAP_MAX_DURATION_MS = 350;

// ── Terminal touch (touchGesture.ts, selectionOverlay.ts, flowCopy.ts) ──
/** Hold a finger within the tap slop for this long on the terminal to start
 *  text selection instead of scrolling: the word under the finger is
 *  selected, and dragging then extends the selection cell by cell. */
export const TERMINAL_LONG_PRESS_MS = 500;
/** Vertical gap between the selection's top row and the floating copy pill
 *  hovering above it (clears the start handle's knob). */
export const TERMINAL_COPY_PILL_GAP_PX = 56;
/** The copy pill's center stays at least this far from the pane's left and
 *  right edges — or half its measured width, when that is more — so it is
 *  never clipped. */
export const TERMINAL_COPY_PILL_EDGE_INSET_X_PX = 44;
/** The copy pill's top stays at least this far above the pane's bottom edge
 *  (its own height plus a margin). */
export const TERMINAL_COPY_PILL_BOTTOM_CLEARANCE_PX = 48;
/** The copy pill's top never goes above this; a pill that would (selection
 *  near the top of the pane) drops below the selection instead. */
export const TERMINAL_COPY_PILL_MIN_TOP_PX = 4;
/** Gap below the selection's last row when the pill drops beneath it (clears
 *  the end handle's knob). */
export const TERMINAL_COPY_PILL_BELOW_OFFSET_PX = 16;
/** Width of a selection handle's touch strip, centered on the selection edge.
 *  Feeds the `.terminal-sel-handle` CSS through --sel-handle-w. */
export const TERMINAL_SEL_HANDLE_WIDTH_PX = 24;
/** Side of a selection handle's square knob (above the start bar, below the
 *  end bar). Feeds the `.terminal-sel-handle` CSS through --sel-knob. */
export const TERMINAL_SEL_HANDLE_KNOB_PX = 12;
/** Copy-flowing (flowCopy.ts) judges "the next word would not have fit on
 *  the row above" against `cols` minus this: Claude Code wraps prose a few
 *  columns short of the terminal width (its own gutters). Too small and real
 *  soft wraps stay broken; too large and short deliberate lines get joined. */
export const TERMINAL_COPY_WRAP_SLACK_COLS = 4;
/** Flick decay after a terminal touch-scroll release, applied per millisecond
 *  of frame time (0.998 ≈ iOS UIScrollView's normal deceleration rate). */
export const TERMINAL_FLICK_DECAY_PER_MS = 0.998;
/** Release velocity (px/ms) below which no flick starts and at which a
 *  running flick stops. */
export const TERMINAL_FLICK_MIN_VELOCITY_PX_PER_MS = 0.05;
/** Exponential smoothing of the touch-scroll velocity: weight of the newest
 *  move's sample (the running value keeps the rest). The release velocity
 *  comes from the last move event, which is noisy on its own. */
export const TERMINAL_FLICK_VELOCITY_SMOOTHING = 0.8;
/** xterm's cell-grid element: hit-testing, row height and the selection
 *  chrome all measure THIS rect (not the host, which keeps up to a row of
 *  slack below the grid after fit). */
export const XTERM_SCREEN_SELECTOR = '.xterm-screen';
/** Class of xterm's hidden input textarea — focused while typing into a
 *  terminal (see isTypingInTerminal). */
export const XTERM_HELPER_TEXTAREA_CLASS = 'xterm-helper-textarea';

/** Holding a drawer's Directory row this long opens its edit modal — the touch
 *  stand-in for the pencil, which only exists where rows can be hovered. */
export const DRAWER_EDIT_LONG_PRESS_MS = 500;
/** Finger slop for that hold: moving beyond this is a scroll, not a press. */
export const DRAWER_EDIT_LONG_PRESS_MAX_MOVE_PX = 10;
/** Gap a viewport-fitted Dropdown (the launch drawer) keeps from the top of
 *  the viewport when its content is taller than the room above its anchor. */
export const DROPDOWN_VIEWPORT_MARGIN_PX = 8;

/** Each agent palette's colour (an agent is palette + hue shift). */
export const CLAWD_BODY_COLORS = ['#d97757', '#5b8def', '#4fae6b', '#9a6ad6', '#e2709a', '#8c8f99'];
