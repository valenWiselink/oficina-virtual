import {
  type DragEvent,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import type { ChatItem } from '../../../core/src/messages.js';
import { Button } from '../components/ui/Button.js';
import { seenAt } from '../identity/seenStore.js';
import { playBonkSound } from '../notificationSound.js';
import { useWritableAgents } from '../terminal/agentInput.js';
import { terminalShortcut } from '../terminal/terminalShortcuts.js';
import type { AgentActions } from '../views/agentActions.js';
import { agentColor } from '../views/agentColor.js';
import type { AgentView } from '../views/agentViews.js';
import { offersQuickReplies } from '../views/cardRules.js';
import { useChatFontSize, zoomChatFont } from './chatFont.js';
import { type Attachment, saveImage } from './chatImages.js';
import {
  authorOf,
  endsWithYours,
  type LaidRow,
  layoutRows,
  rowsOf,
  shownRows,
} from './chatRows.js';
import {
  AgentLine,
  AgentMessage,
  AgentNow,
  NewMark,
  NoteBubble,
  PendingBubble,
  type Speaker,
  ThreadLine,
  ToolLines,
  UserBubble,
} from './ChatRowViews.js';
import {
  addPending,
  dropPending,
  settleDelivery,
  useAgentChat,
  usePendingMessages,
} from './chatStore.js';
import { withChatHint } from './chatText.js';
import { ChoiceReplies } from './ChoiceReplies.js';
import { Composer, type SendResult } from './Composer.js';

/**
 * An agent's conversation as a chat, in a centred reading column (design
 * «Lectura», 2026-12-09): its answers as plain text under its name, yours in
 * a soft bubble on the right, what it did with agents as quiet lines, what it
 * is doing now at the bottom, and a box to write to it (sent to its terminal
 * exactly as if typed there).
 */
export function ChatPane({
  view,
  actions,
  onSend,
  onShowTerminal,
  composerLeading,
  composerTop,
  focusSignal,
  onlyMessages = false,
  fontControl = true,
}: {
  view: AgentView;
  actions: AgentActions;
  /** Type the text into the agent's terminal (after its images' paths) and
   *  press Enter; resolves whether it got there (sendToAgent). */
  onSend: (text: string, images?: readonly string[]) => Promise<boolean>;
  onShowTerminal: () => void;
  /** Before the box where you write (Jarvis's microphone). */
  composerLeading?: ReactNode;
  /** Right above the box, never over it (what Jarvis asks, the ask you answer). */
  composerTop?: ReactNode;
  /** Changes when something wants the box focused. */
  focusSignal?: number;
  /** Only the messages: no lines of what it did with agents and tools. */
  onlyMessages?: boolean;
  /** Its own A− / A+ (off where the bar above brings one). */
  fontControl?: boolean;
}) {
  const { items, failed, retry } = useAgentChat(view.id);
  const sending = usePendingMessages(view.id);
  const fontPx = useChatFontSize();
  const root = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const pinnedToEnd = useRef(true);
  // Images dragged over the chat: it says where to drop them.
  const [dragging, setDragging] = useState(false);
  const [dropped, setDropped] = useState<File[]>();
  // When you last looked, as the chat opened: «Nuevo» marks what came after.
  const [seen] = useState(() => seenAt(view.key));

  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && pinnedToEnd.current) el.scrollTop = el.scrollHeight;
  }, [items, sending, view.statusText, fontPx, onlyMessages]);

  // Ctrl + wheel sizes the chat's text (not the page's): a non-passive
  // listener, the only kind that may cancel the browser's own zoom.
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey || e.deltaY === 0) return;
      e.preventDefault();
      zoomChatFont(e.deltaY < 0 ? 1 : -1);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const busy =
    view.kind === 'work' ||
    view.kind === 'think' ||
    view.kind === 'meet' ||
    view.kind === 'research';
  // Written in the chat: it asks for a chat-sized answer, and shows at once.
  const deliver = (text: string, pictures?: { previews: string[]; paths: string[] }) => {
    const key = addPending(view.id, text, pictures);
    void onSend(withChatHint(text), pictures?.paths).then((sent) => {
      settleDelivery(view.id, key, sent);
      if (!sent) void playBonkSound();
    });
    pinnedToEnd.current = true;
  };
  // Its images are saved in the office first: their paths are what is pasted.
  const send = async (text: string, images: Attachment[]): Promise<SendResult> => {
    let paths: string[];
    try {
      paths = await Promise.all(images.map((a) => saveImage(a.file)));
    } catch (err) {
      return `No se mandó: ${(err as Error).message}`;
    }
    deliver(text, images.length ? { previews: images.map((a) => a.preview), paths } : undefined);
    return undefined;
  };
  const hasFiles = (e: DragEvent) => e.dataTransfer.types.includes('Files');

  const speaker: Speaker = {
    jarvis: view.supervision?.kind === 'all',
    color: agentColor(view.palette, view.hueShift),
  };
  const rows = items ? shownRows(rowsOf(items, seen), onlyMessages) : [];
  const laid = layoutRows(rows, sending.length > 0);
  const yoursLast = endsWithYours(rows);
  return (
    // -inset-4: cover the gap the terminal keeps around itself.
    <div
      ref={root}
      className="absolute -inset-4 flex flex-col bg-bg pointer-events-auto"
      style={{ fontSize: fontPx }}
      onKeyDown={(e) => {
        const shortcut = terminalShortcut(e);
        if (!shortcut || shortcut === 'search') return;
        e.preventDefault();
        zoomChatFont(shortcut === 'zoomIn' ? 1 : shortcut === 'zoomOut' ? -1 : 0);
      }}
      onDragOver={(e) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={(e) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        setDragging(false);
        setDropped(Array.from(e.dataTransfer.files));
      }}
    >
      {dragging && (
        <div className="absolute inset-8 z-10 rounded-xl border-2 border-dashed border-accent bg-bg/85 flex items-center justify-center pointer-events-none">
          <p className="m-0 text-sm font-semibold text-text">
            Soltá la imagen para mandársela a {view.name}
          </p>
        </div>
      )}
      {fontControl && <FontControl fontPx={fontPx} />}
      {/* px-[2.8em]: room for the speaker's mark hung left of the column. */}
      <div
        ref={scroller}
        className="flex-1 min-h-0 overflow-y-auto px-[2.8em] py-[1.2em]"
        onScroll={(e) => {
          const el = e.currentTarget;
          pinnedToEnd.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
        }}
      >
        <div className="w-full max-w-[46em] min-h-full mx-auto flex flex-col">
          <ChatState
            items={items}
            failed={failed}
            onRetry={retry}
            onShowTerminal={onShowTerminal}
          />
          {laid.map((laidRow) => (
            <ChatRow
              key={laidRow.row.kind === 'msg' ? laidRow.row.item.id : laidRow.row.key}
              laid={laidRow}
              view={view}
              actions={actions}
              speaker={speaker}
            />
          ))}
          {sending.map((p, i) => (
            <PendingBubble
              key={p.key}
              message={p}
              busy={busy}
              last={i === sending.length - 1}
              gap={i > 0 || yoursLast ? 'group' : laid.length ? 'turn' : 'none'}
              onRetry={() => {
                dropPending(view.id, p.key);
                deliver(p.text, p.paths && { previews: p.images ?? [], paths: p.paths });
              }}
              onDiscard={() => dropPending(view.id, p.key)}
            />
          ))}
          <AgentNow
            view={view}
            actions={actions}
            speaker={speaker}
            onShowTerminal={onShowTerminal}
          />
        </div>
      </div>
      <ChatChoices
        view={view}
        actions={actions}
        track={(text) => {
          // Drawn before it goes, like a written one: its line may come
          // back before the terminal says it got it.
          const key = addPending(view.id, text);
          pinnedToEnd.current = true;
          return (sent) => (sent ? settleDelivery(view.id, key, true) : dropPending(view.id, key));
        }}
      />
      {composerTop}
      <Composer
        view={view}
        onSend={send}
        dropped={dropped}
        leading={composerLeading}
        focusSignal={focusSignal}
      />
    </div>
  );
}

/** Loading, a conversation that did not come, or one with nothing yet. */
function ChatState({
  items,
  failed,
  onRetry,
  onShowTerminal,
}: {
  items: ChatItem[] | null;
  failed: boolean;
  onRetry: () => void;
  onShowTerminal: () => void;
}) {
  if (failed) {
    return (
      <div className="m-auto flex flex-col items-center gap-6 text-center max-w-[280px]">
        <p className="m-0 text-xs text-text-muted">
          No llegó la conversación. Si la oficina se actualizó hace poco, falta reiniciarla (el
          servidor que corre todavía no sabe mandarla).
        </p>
        <div className="flex gap-4">
          <Button size="sm" onClick={onRetry}>
            Reintentar
          </Button>
          <Button size="sm" variant="ghost" onClick={onShowTerminal}>
            Ver la terminal
          </Button>
        </div>
      </div>
    );
  }
  if (items === null) {
    return <p className="m-auto text-xs text-text-muted">Cargando la conversación…</p>;
  }
  if (items.length > 0) return null;
  // A fresh session may be waiting in the terminal (the first run asks for
  // a theme and a login there), which the chat cannot show.
  return (
    <div className="m-auto flex flex-col items-center gap-8 max-w-260 text-center">
      <p className="m-0 text-sm text-text">Todavía no hay mensajes.</p>
      <p className="m-0 text-xs text-text-muted leading-relaxed">
        Si recién arrancó, puede estar esperándote en la terminal: la primera vez Claude te pide
        elegir unas opciones e iniciar sesión.
      </p>
      <Button size="sm" onClick={onShowTerminal}>
        Ver la terminal
      </Button>
    </div>
  );
}

/** One row of the conversation, drawn by its kind. */
function ChatRow({
  laid: { row, gap, meta },
  view,
  actions,
  speaker,
}: {
  laid: LaidRow;
  view: AgentView;
  actions: AgentActions;
  speaker: Speaker;
}) {
  switch (row.kind) {
    case 'new':
      return <NewMark gap={gap} />;
    case 'thread':
      return <ThreadLine nick={row.nick} at={row.at} actions={actions} gap={gap} />;
    case 'agent':
      return <AgentLine event={row} at={row.at} actions={actions} gap={gap} />;
    case 'tools':
      return <ToolLines items={row.items} gap={gap} />;
  }
  if (row.item.role === 'user') return <UserBubble item={row.item} meta={meta} gap={gap} />;
  if (row.item.role === 'note') return <NoteBubble item={row.item} gap={gap} />;
  return (
    <AgentMessage
      item={row.item}
      speaker={speaker}
      agentId={view.id}
      author={authorOf(view)}
      gap={gap}
    />
  );
}

/** A− / A+ for the chat's text (also Ctrl + wheel and Ctrl + / − / 0). */
function FontControl({ fontPx }: { fontPx: number }) {
  const button =
    'bg-transparent border-0 px-4 py-0 cursor-pointer text-text-muted hover:text-text font-semibold';
  return (
    <div className="flex justify-end items-center gap-2 px-10 pt-4 text-2xs">
      <button
        type="button"
        className={button}
        onClick={() => zoomChatFont(-1)}
        title="Letra más chica (Ctrl −)"
        aria-label="Letra del chat más chica"
      >
        A−
      </button>
      <button
        type="button"
        className="bg-transparent border-0 p-0 cursor-pointer text-text-muted hover:text-text tabular-nums"
        onClick={() => zoomChatFont(0)}
        title="Tamaño normal (Ctrl 0)"
      >
        {fontPx}px
      </button>
      <button
        type="button"
        className={button}
        onClick={() => zoomChatFont(1)}
        title="Letra más grande (Ctrl +)"
        aria-label="Letra del chat más grande"
      >
        A+
      </button>
    </div>
  );
}

/** The options its last answer offers, right above the box: one tap answers
 *  ("Andá con la 2."), and a "te toca" counts as done only if it went out. */
function ChatChoices({
  view,
  actions,
  track,
}: {
  view: AgentView;
  actions: AgentActions;
  track: (text: string) => (sent: boolean) => void;
}) {
  const writable = useWritableAgents().has(view.id);
  if (!view.choices || !offersQuickReplies(view, writable)) return null;
  return (
    <div className="border-t border-border bg-bg px-10 pt-8 pb-2">
      <ChoiceReplies
        view={view}
        track={track}
        onSent={() => {
          if (view.yourTurnId) actions.onYourTurnDone?.(view.yourTurnId);
        }}
      />
    </div>
  );
}
