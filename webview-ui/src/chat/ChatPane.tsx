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
import { useCalmMode } from '../effects/calmMode.js';
import { seenAt } from '../identity/seenStore.js';
import { playBonkSound } from '../notificationSound.js';
import { ApproveButtons } from '../permissions/ApproveButtons.js';
import { useWritableAgents } from '../terminal/agentInput.js';
import { terminalShortcut } from '../terminal/terminalShortcuts.js';
import type { AgentActions } from '../views/agentActions.js';
import { agentColor } from '../views/agentColor.js';
import { useAgentNamed } from '../views/agentsContext.js';
import type { AgentView } from '../views/agentViews.js';
import { offersQuickReplies } from '../views/cardRules.js';
import { useChatFontSize, zoomChatFont } from './chatFont.js';
import { type Attachment, saveImage } from './chatImages.js';
import { authorOf, rowsOf } from './chatRows.js';
import {
  addPending,
  dropPending,
  type PendingMessage,
  picturesOf,
  settleDelivery,
  useAgentChat,
  usePendingMessages,
} from './chatStore.js';
import { isLongAnswer, pendingNote, withChatHint, withoutChatHint } from './chatText.js';
import { ChoiceReplies } from './ChoiceReplies.js';
import { Composer, type SendResult } from './Composer.js';
import { Markdown } from './Markdown.js';
import { PathAgentContext } from './pathAgent.js';

const hm = (at?: number) => {
  if (at === undefined) return '';
  const d = new Date(at);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

/**
 * An agent's conversation as a chat: your messages on the right in a warm
 * bubble, its answers on the left formatted, its tools as small foldable
 * lines, what it is doing now at the bottom, and a box to write to it (sent
 * to its terminal exactly as if typed there).
 */
export function ChatPane({
  view,
  actions,
  onSend,
  onShowTerminal,
  composerLeading,
  composerTop,
  focusSignal,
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
  }, [items, sending, view.statusText, fontPx]);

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

  const color = agentColor(view.palette, view.hueShift);
  return (
    // -inset-4: cover the dark gap the terminal keeps around itself.
    <div
      ref={root}
      className="absolute -inset-4 flex flex-col bg-bg-dark pointer-events-auto"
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
      <FontControl fontPx={fontPx} />
      <div
        ref={scroller}
        className="flex-1 min-h-0 overflow-y-auto px-12 py-12 flex flex-col gap-10"
        onScroll={(e) => {
          const el = e.currentTarget;
          pinnedToEnd.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
        }}
      >
        {items === null && !failed && (
          <p className="m-auto text-xs text-text-muted">Cargando la conversación…</p>
        )}
        {failed && (
          <div className="m-auto flex flex-col items-center gap-6 text-center max-w-[280px]">
            <p className="m-0 text-xs text-text-muted">
              No llegó la conversación. Si la oficina se actualizó hace poco, falta reiniciarla (el
              servidor que corre todavía no sabe mandarla).
            </p>
            <div className="flex gap-4">
              <Button size="sm" onClick={retry}>
                Reintentar
              </Button>
              <Button size="sm" variant="ghost" onClick={onShowTerminal}>
                Ver la terminal
              </Button>
            </div>
          </div>
        )}
        {/* A fresh session may be waiting in the terminal (the first run
            asks for a theme and a login there), which the chat cannot show. */}
        {items?.length === 0 && (
          <div className="m-auto flex flex-col items-center gap-8 max-w-260 text-center">
            <p className="m-0 text-sm text-text">Todavía no hay mensajes.</p>
            <p className="m-0 text-xs text-text-muted leading-relaxed">
              Si recién arrancó, puede estar esperándote en la terminal: la primera vez Claude te
              pide elegir unas opciones e iniciar sesión.
            </p>
            <Button size="sm" onClick={onShowTerminal}>
              Ver la terminal
            </Button>
          </div>
        )}
        {items &&
          rowsOf(items, seen).map((row) =>
            row.kind === 'new' ? (
              <NewMark key={row.key} />
            ) : row.kind === 'thread' ? (
              <ThreadLine key={row.key} nick={row.nick} at={row.at} actions={actions} />
            ) : row.kind === 'tools' ? (
              <ToolLines key={row.key} items={row.items} />
            ) : row.item.role === 'user' ? (
              <UserBubble key={row.item.id} item={row.item} />
            ) : row.item.role === 'note' ? (
              <NoteBubble key={row.item.id} item={row.item} />
            ) : (
              <AgentMessage
                key={row.item.id}
                item={row.item}
                color={color}
                agentId={view.id}
                author={authorOf(view)}
              />
            ),
          )}
        {sending.map((p) => (
          <PendingBubble
            key={p.key}
            message={p}
            busy={busy}
            onRetry={() => {
              dropPending(view.id, p.key);
              deliver(p.text, p.paths && { previews: p.images ?? [], paths: p.paths });
            }}
            onDiscard={() => dropPending(view.id, p.key)}
          />
        ))}
        <AgentNow view={view} actions={actions} onShowTerminal={onShowTerminal} />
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

function UserBubble({ item }: { item: ChatItem }) {
  const text = withoutChatHint(item.text);
  return (
    <div className="self-end max-w-[85%] flex flex-col items-end gap-2">
      <SentImages previews={picturesOf(item.id)} count={item.images} />
      {text && (
        <div className="bg-active-bg text-text rounded-2xl rounded-br-sm px-[0.75em] py-[0.45em] whitespace-pre-wrap break-words leading-relaxed">
          {text}
        </div>
      )}
      <span className="text-2xs text-text-muted">
        {item.voice ? 'Vos · por voz' : 'Vos'} · {hm(item.at)}
      </span>
    </div>
  );
}

/** Something the office (or a supervisor) wrote into the conversation:
 *  neither you nor the agent, so it reads as a quiet note on the left. */
function NoteBubble({ item }: { item: ChatItem }) {
  const from = item.from === 'Oficina' || !item.from ? 'Aviso de la oficina' : `De ${item.from}`;
  return (
    <div className="self-start max-w-[85%] flex flex-col items-start gap-2">
      <div className="bg-bg-dark text-text-2 border border-border rounded-xl px-[0.75em] py-[0.45em] whitespace-pre-wrap break-words leading-relaxed text-[0.92em]">
        {item.text}
      </div>
      <span className="text-2xs text-text-muted">
        {from} · {hm(item.at)}
      </span>
    </div>
  );
}

/** How long a sent message may take to show before the chat says so. */
const LATE_MS = 20_000;

/** A message you sent that the conversation does not show yet: see-through
 *  while it goes out, whole (a fade, outside calm mode) with a ✓ beside
 *  "Vos" once it is in the agent's terminal. */
function PendingBubble({
  message,
  busy,
  onRetry,
  onDiscard,
}: {
  message: PendingMessage;
  busy: boolean;
  onRetry: () => void;
  onDiscard: () => void;
}) {
  // "Late" counts from when it is in the terminal and the agent is not busy
  // (a busy one reads it when its turn ends): a long turn never makes it late.
  const [late, setLate] = useState(false);
  const waiting = message.delivery === 'sent' && !busy;
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => setLate(true), LATE_MS);
    return () => clearTimeout(timer);
  }, [waiting]);
  const calm = useCalmMode();
  const failed = message.delivery === 'failed';
  const note = pendingNote(message.delivery, busy, late);
  return (
    <div
      className={`self-end max-w-[85%] flex flex-col items-end gap-2 ${
        message.delivery === 'sending' ? 'opacity-75' : ''
      } ${calm ? '' : 'transition-opacity duration-300'}`}
    >
      <SentImages previews={message.images} />
      {message.text && (
        <div className="bg-active-bg text-text rounded-2xl rounded-br-sm px-[0.75em] py-[0.45em] whitespace-pre-wrap break-words leading-relaxed">
          {message.text}
        </div>
      )}
      <span className={`text-2xs ${failed ? 'text-danger' : 'text-text-muted'}`} role="status">
        Vos
        {message.delivery === 'sent' && (
          <span className="text-status-success" title="Le llegó a su terminal">
            {' '}
            ✓<span className="sr-only"> le llegó</span>
          </span>
        )}
        {note && ` · ${note}`}
      </span>
      {failed && (
        <div className="flex gap-4">
          <Button size="sm" variant="accent" onClick={onRetry}>
            Reintentar
          </Button>
          <Button size="sm" variant="ghost" onClick={onDiscard}>
            Descartar
          </Button>
        </div>
      )}
    </div>
  );
}

function AgentMessage({
  item,
  color,
  agentId,
  author,
}: {
  item: ChatItem;
  color: string;
  agentId: number;
  author: string;
}) {
  // A long answer folds to its start; "Ver todo" opens it.
  const long = isLongAnswer(item.text);
  const [open, setOpen] = useState(false);
  const folded = long && !open;
  return (
    <div className="self-start max-w-[92%] min-w-0 flex flex-col gap-2">
      <span className="text-2xs text-text-muted flex items-center gap-4">
        <span className="w-6 h-6 rounded-full" style={{ background: color }} />
        {author} · {hm(item.at)}
      </span>
      <div className="bg-bg text-text border border-border rounded-2xl rounded-tl-sm px-[0.8em] py-[0.6em] min-w-0">
        <div className={folded ? 'relative max-h-[18em] overflow-hidden' : undefined}>
          <PathAgentContext.Provider value={agentId}>
            <Markdown text={item.text} />
          </PathAgentContext.Provider>
          {folded && (
            <div className="absolute inset-x-0 bottom-0 h-[3em] bg-linear-to-t from-bg to-transparent pointer-events-none" />
          )}
        </div>
        {long && (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="mt-[0.4em] bg-transparent border-0 p-0 cursor-pointer text-[0.85em] text-accent-bright hover:underline"
          >
            {open ? 'Ver menos' : 'Ver todo'}
          </button>
        )}
      </div>
    </div>
  );
}

/** Where what came after you last looked starts. */
function NewMark() {
  return (
    <div className="flex items-center gap-8 text-2xs text-accent-bright" role="separator">
      <span className="flex-1 h-px bg-accent/40" />
      Nuevo
      <span className="flex-1 h-px bg-accent/40" />
    </div>
  );
}

/** An agent Jarvis opened: a thread line to its own chat. */
function ThreadLine({ nick, at, actions }: { nick: string; at?: number; actions: AgentActions }) {
  const agent = useAgentNamed(nick);
  const color = agent ? agentColor(agent.palette, agent.hueShift) : undefined;
  return (
    <div className="self-start flex items-center gap-6 pl-4 text-xs text-text-2">
      <span className="material-symbols-sharp text-sm text-text-muted" aria-hidden="true">
        subdirectory_arrow_right
      </span>
      {color && <span className="w-6 h-6 rounded-full shrink-0" style={{ background: color }} />}
      <span>
        Abrió a <span className="font-medium text-text">{nick}</span>
        {agent ? ` · ${agent.statusText}` : ''}
      </span>
      {agent && (
        <button
          type="button"
          onClick={() => actions.onSelect(agent.id)}
          className="bg-transparent border-0 p-0 cursor-pointer text-accent-bright hover:underline [font:inherit]"
        >
          Ver su chat
        </button>
      )}
      <span className="text-2xs text-text-muted">{hm(at)}</span>
    </div>
  );
}

function ToolLines({ items }: { items: ChatItem[] }) {
  const [open, setOpen] = useState(false);
  const head = items
    .slice(0, 2)
    .map((i) => i.text)
    .join(' · ');
  return (
    <div className="self-start max-w-[92%] pl-10">
      <button
        type="button"
        className="bg-transparent border-0 p-0 cursor-pointer text-2xs text-text-muted text-left hover:text-text"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        {open ? '▾' : '▸'} {head}
        {items.length > 2 && ` (+${items.length - 2})`}
      </button>
      {open && (
        <ul className="m-0 mt-2 pl-12 list-none flex flex-col gap-1">
          {items.map((i) => (
            <li key={i.id} className="text-2xs text-text-muted">
              {i.text}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** What the agent is doing right now, under the last message. */
function AgentNow({
  view,
  actions,
  onShowTerminal,
}: {
  view: AgentView;
  actions: AgentActions;
  onShowTerminal: () => void;
}) {
  if (view.permission && actions.onAllow && actions.onDeny) {
    return (
      <div className="self-stretch soft-panel border-status-permission p-8 flex flex-col gap-6">
        <span className="text-xs font-semibold text-status-permission-text">
          Necesita tu permiso
        </span>
        <ApproveButtons
          permission={view.permission}
          onAllow={actions.onAllow}
          onDeny={actions.onDeny}
        />
      </div>
    );
  }
  if (view.kind === 'needs' && view.blocking) {
    return (
      <div className="self-stretch soft-panel p-8 flex items-center justify-between gap-8">
        <span className="text-xs text-status-permission-text font-semibold">
          {view.asksInTerminal
            ? 'Te pide permiso: se contesta en la terminal.'
            : 'Te hizo una pregunta con opciones: se contesta en la terminal.'}
        </span>
        <Button size="sm" variant="accent" onClick={onShowTerminal}>
          Ir a la terminal
        </Button>
      </div>
    );
  }
  const busy =
    view.kind === 'work' ||
    view.kind === 'think' ||
    view.kind === 'meet' ||
    view.kind === 'research';
  if (!busy) return null;
  return (
    <div className="self-start text-2xs text-text-muted flex items-center gap-6 pl-10">
      <span className="soft-pulse">●</span>
      {view.statusText}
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

/** The images that went with a message: their previews when they were sent
 *  from this page, else how many (the transcript only counts them). */
function SentImages({ previews, count }: { previews?: readonly string[]; count?: number }) {
  if (previews?.length) {
    return (
      <div className="flex flex-wrap justify-end gap-4">
        {previews.map((src) => (
          <img
            key={src}
            src={src}
            alt="Imagen que mandaste"
            className="block max-w-160 max-h-120 object-cover rounded-xl border border-border"
          />
        ))}
      </div>
    );
  }
  if (!count) return null;
  return (
    <span className="inline-flex items-center gap-4 text-2xs text-text-2 bg-bg border border-border rounded-full px-8 py-2">
      <span className="material-symbols-sharp text-sm" aria-hidden="true">
        image
      </span>
      {count === 1 ? '1 imagen' : `${count} imágenes`}
    </span>
  );
}
