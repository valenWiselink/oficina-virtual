/**
 * Jarvis's compact chat: the desktop app's small window that shows only his
 * chat, above the other apps (desktop/compactChat.ts). It is this same page
 * opened with `?vista=compacta`; the app's preload gives both pages
 * `oficinaDesktop.compact` (keep the shapes in step with desktop/preload.ts).
 */

/** What the compact window knows about itself. */
export interface CompactPageState {
  /** Above the other apps. */
  onTop: boolean;
  /** The shortcut that opens and closes it from anywhere, if it registered. */
  shortcut?: string;
}

/** What the compact page tells its round button. */
export interface BubbleReport {
  waiting: number;
  mood: string;
  dark: boolean;
}

export interface CompactBridge {
  /** From the office: open the compact chat (the office steps aside). */
  open: () => void;
  close: () => void;
  /** Fold it into the round button. */
  collapse: () => void;
  showOffice: () => void;
  setOnTop: (on: boolean) => void;
  state: () => Promise<CompactPageState>;
  onChange: (listener: (state: CompactPageState) => void) => () => void;
  /** The app wants the box focused (it was just opened). */
  onFocus: (listener: () => void) => () => void;
  report: (state: BubbleReport) => void;
}

export const COMPACT_VIEW = 'compacta';

/** The compact chat's bridge, or undefined in a browser (or an older app). */
export function compactBridge(): CompactBridge | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as { oficinaDesktop?: { compact?: CompactBridge } }).oficinaDesktop?.compact;
}

/** Whether this page is the compact chat (`?vista=compacta`). */
export function isCompactView(
  search = typeof window === 'undefined' ? '' : window.location.search,
) {
  try {
    return new URLSearchParams(search).get('vista') === COMPACT_VIEW;
  } catch {
    return false;
  }
}

/** Read once: a page never changes what it is. */
export const compactView = isCompactView();
