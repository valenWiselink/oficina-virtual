import { BrowserWindow, ipcMain, Menu, type Rectangle, screen } from 'electron';

import { type CompactState, readState, writeState } from './appState.js';
import { BUBBLE_WINDOW_PX, bubblePage } from './bubblePage.js';
import { OFFICE_BG, OFFICE_BG_DARK, TRANSPARENT } from './colors.js';
import { guardLinks } from './links.js';
import { present } from './present.js';

/** Ctrl+Alt+J opens and closes it from any app (Alt+J alone is the office's
 *  «talk to Jarvis», only while the office has the focus). */
export const COMPACT_SHORTCUT = 'Control+Alt+J';
const DEFAULT_SIZE = { width: 400, height: 620 };
const MIN_SIZE = { width: 340, height: 420 };
/** Away from the screen's edge when it opens for the first time. */
const EDGE_PX = 24;

/** What the compact page reports for the bubble (how many «Te toca», Jarvis's
 *  mood, the office's theme). */
export interface BubbleState {
  waiting: number;
  mood: string;
  dark: boolean;
}

/** What the compact page may ask about itself. */
export interface CompactPageState {
  onTop: boolean;
  shortcut?: string;
}

interface Deps {
  iconPath: string;
  preload: string;
  /** The office's tokened URL, once it answers. */
  officeUrl: () => string | undefined;
  /** Bring the office's own window up. */
  showOffice: () => void;
  /** Hide the office's window (the compact one stands in for it). */
  hideOffice: () => void;
  log: (line: string) => void;
}

/** The office's address showing only Jarvis's chat (webview-ui/src/compact/). */
export const compactUrl = (officeUrl: string): string => {
  const url = new URL(officeUrl);
  url.searchParams.set('vista', 'compacta');
  return url.toString();
};

/** The rectangle moved inside the screen it is mostly on. */
function onScreen(r: Rectangle): Rectangle {
  const a = screen.getDisplayMatching(r).workArea;
  const width = Math.min(r.width, a.width);
  const height = Math.min(r.height, a.height);
  return {
    width,
    height,
    x: Math.min(Math.max(r.x, a.x), a.x + a.width - width),
    y: Math.min(Math.max(r.y, a.y), a.y + a.height - height),
  };
}

/** Bottom right of the main screen, the first time. */
function firstBounds(): Rectangle {
  const a = screen.getPrimaryDisplay().workArea;
  return {
    ...DEFAULT_SIZE,
    x: a.x + a.width - DEFAULT_SIZE.width - EDGE_PX,
    y: a.y + a.height - DEFAULT_SIZE.height - EDGE_PX,
  };
}

/**
 * Jarvis's chat alone in a small window that stays above the other apps (it
 * can stop doing so), moves, folds into a round button and remembers where it
 * was. Another page of the same office (`?vista=compacta`): the conversation
 * is the same one the big window shows.
 */
export class CompactChat {
  private chat: BrowserWindow | null = null;
  private bubble: BrowserWindow | null = null;
  private state: CompactState;
  private quitting = false;
  private dragFrom: { x: number; y: number } | null = null;
  private lastBubble: BubbleState = { waiting: 0, mood: 'idle', dark: false };
  private shortcut: string | undefined;

  constructor(private readonly deps: Deps) {
    this.state = readState().compact ?? {};
    this.listen();
  }

  /** The shortcut that works (registering it can fail: another app holds it). */
  setShortcut(accelerator: string | undefined): void {
    this.shortcut = accelerator;
  }

  /** Quitting: let the windows close for real. */
  allowClose(): void {
    this.quitting = true;
  }

  /** It was open when the app last closed: open it the same way again. */
  restore(): void {
    if (!this.state.open) return;
    if (this.state.collapsed) this.collapse();
    else this.open(false);
  }

  /** The office came (back) up, maybe on another port: follow it. */
  officeChanged(): void {
    const url = this.deps.officeUrl();
    if (url && this.chat && !this.chat.isDestroyed()) void this.chat.loadURL(compactUrl(url));
  }

  /** Open the chat (from the office's button the office steps aside). */
  open(hideOffice: boolean): void {
    const chat = this.chatWindow();
    if (!chat) {
      this.deps.log('[app] El chat de Jarvis espera a que la oficina arranque');
      this.deps.showOffice();
      return;
    }
    this.bubble?.hide();
    this.save({ open: true, collapsed: false });
    if (hideOffice) this.deps.hideOffice();
    present(chat);
    chat.webContents.send('oficina:compact-focus');
  }

  /** The shortcut and the tray: open it (from its button, if folded), or
   *  close it when it is in front. */
  toggle(): void {
    const chat = this.chat && !this.chat.isDestroyed() ? this.chat : null;
    if (chat?.isVisible() && chat.isFocused()) this.close();
    else if (this.bubble && !this.bubble.isDestroyed() && this.bubble.isVisible()) this.expand();
    else this.open(false);
  }

  close(): void {
    this.chat?.hide();
    this.bubble?.hide();
    this.save({ open: false });
  }

  /** Fold it into the round button, where the chat's top right corner was. */
  collapse(): void {
    const chat = this.chatWindow();
    if (!chat) return;
    const b = this.bounds();
    const bubble = this.bubbleWindow();
    bubble.setBounds(
      onScreen({
        x: b.x + b.width - BUBBLE_WINDOW_PX,
        y: b.y,
        width: BUBBLE_WINDOW_PX,
        height: BUBBLE_WINDOW_PX,
      }),
    );
    chat.hide();
    bubble.showInactive();
    this.save({ open: true, collapsed: true });
  }

  /** Open it again from the button: its top right corner where the button is. */
  expand(): void {
    const chat = this.chatWindow();
    if (!chat) return;
    if (this.bubble?.isVisible()) {
      const p = this.bubble.getBounds();
      const b = this.bounds();
      chat.setBounds(onScreen({ ...b, x: p.x + p.width - b.width, y: p.y }));
      this.save({ bounds: chat.getBounds() });
    }
    this.open(false);
  }

  private bounds(): Rectangle {
    return this.state.bounds ?? firstBounds();
  }

  private save(patch: Partial<CompactState>): void {
    this.state = { ...this.state, ...patch };
    writeState({ compact: this.state });
  }

  private pageState(): CompactPageState {
    return { onTop: this.state.onTop !== false, shortcut: this.shortcut };
  }

  /** The chat's window, made the first time (null: the office is not up yet). */
  private chatWindow(): BrowserWindow | null {
    if (this.chat && !this.chat.isDestroyed()) return this.chat;
    const url = this.deps.officeUrl();
    if (!url) return null;
    const saved = this.state.bounds;
    const chat = new BrowserWindow({
      ...(saved ? onScreen(saved) : firstBounds()),
      minWidth: MIN_SIZE.width,
      minHeight: MIN_SIZE.height,
      title: 'Jarvis',
      icon: this.deps.iconPath,
      frame: false,
      // A double click on its bar must not fill the screen.
      maximizable: false,
      fullscreenable: false,
      show: false,
      alwaysOnTop: this.state.onTop !== false,
      backgroundColor: this.lastBubble.dark || this.state.dark ? OFFICE_BG_DARK : OFFICE_BG,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        preload: this.deps.preload,
      },
    });
    guardLinks(chat, this.deps.officeUrl);
    const remember = () => {
      if (!chat.isDestroyed() && chat.isVisible() && !chat.isMinimized())
        this.save({ bounds: chat.getBounds() });
    };
    chat.on('moved', remember);
    chat.on('resized', remember);
    // Alt+F4 or the taskbar's close: it hides, like the ✕ in its bar.
    chat.on('close', (event) => {
      if (this.quitting) return;
      event.preventDefault();
      this.close();
    });
    chat.on('closed', () => {
      this.chat = null;
    });
    void chat.loadURL(compactUrl(url));
    this.chat = chat;
    return chat;
  }

  private bubbleWindow(): BrowserWindow {
    if (this.bubble && !this.bubble.isDestroyed()) return this.bubble;
    const bubble = new BrowserWindow({
      width: BUBBLE_WINDOW_PX,
      height: BUBBLE_WINDOW_PX,
      title: 'Jarvis',
      icon: this.deps.iconPath,
      frame: false,
      transparent: true,
      backgroundColor: TRANSPARENT,
      resizable: false,
      maximizable: false,
      minimizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      hasShadow: false,
      // A floating button: always above, whatever the chat does.
      alwaysOnTop: true,
      show: false,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        preload: this.deps.preload,
      },
    });
    bubble.on('close', (event) => {
      if (this.quitting) return;
      event.preventDefault();
      this.close();
    });
    bubble.on('closed', () => {
      this.bubble = null;
    });
    bubble.webContents.on('did-finish-load', () =>
      bubble.webContents.send('oficina:compact-bubble', this.lastBubble),
    );
    void bubble.loadURL(bubblePage());
    this.bubble = bubble;
    return bubble;
  }

  private setOnTop(on: boolean): void {
    this.save({ onTop: on });
    this.chat?.setAlwaysOnTop(on);
    this.chat?.webContents.send('oficina:compact-changed', this.pageState());
  }

  private listen(): void {
    ipcMain.on('oficina:compact-open', () => this.open(true));
    ipcMain.on('oficina:compact-close', () => this.close());
    ipcMain.on('oficina:compact-collapse', () => this.collapse());
    ipcMain.on('oficina:compact-expand', () => this.expand());
    ipcMain.on('oficina:compact-show-office', () => this.deps.showOffice());
    ipcMain.on('oficina:compact-on-top', (_e, on: unknown) => this.setOnTop(on === true));
    ipcMain.handle('oficina:compact-state', () => this.pageState());
    ipcMain.on('oficina:compact-report', (_e, report: BubbleState) => {
      this.lastBubble = {
        waiting: Number(report?.waiting) || 0,
        mood: String(report?.mood ?? 'idle'),
        dark: report?.dark === true,
      };
      if (this.state.dark !== this.lastBubble.dark) this.save({ dark: this.lastBubble.dark });
      if (this.bubble && !this.bubble.isDestroyed())
        this.bubble.webContents.send('oficina:compact-bubble', this.lastBubble);
    });
    // The button is moved by hand: a transparent window's drag region would
    // swallow its click.
    ipcMain.on('oficina:compact-drag-start', () => {
      const b = this.bubble?.getBounds();
      this.dragFrom = b ? { x: b.x, y: b.y } : null;
    });
    ipcMain.on('oficina:compact-drag', (_e, dx: number, dy: number) => {
      if (!this.dragFrom || !this.bubble) return;
      this.bubble.setPosition(
        Math.round(this.dragFrom.x + Number(dx)),
        Math.round(this.dragFrom.y + Number(dy)),
      );
    });
    ipcMain.on('oficina:compact-drag-end', () => {
      this.dragFrom = null;
      if (!this.bubble) return;
      const p = onScreen(this.bubble.getBounds());
      this.bubble.setBounds(p);
      // The chat opens from where the button is.
      const b = this.bounds();
      this.save({ bounds: { ...b, x: p.x + p.width - b.width, y: p.y } });
    });
    ipcMain.on('oficina:compact-bubble-menu', () => {
      Menu.buildFromTemplate([
        { label: 'Abrir el chat con Jarvis', click: () => this.expand() },
        { label: 'Abrir la oficina', click: () => this.deps.showOffice() },
        { type: 'separator' },
        { label: 'Cerrar el chat', click: () => this.close() },
      ]).popup({ window: this.bubble ?? undefined });
    });
  }
}
