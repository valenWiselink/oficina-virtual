import { useEffect, useState } from 'react';

import type { ChatItem } from '../../../core/src/messages.js';
import { Button } from '../components/ui/Button.js';
import { useCalmMode } from '../effects/calmMode.js';
import { ApproveButtons } from '../permissions/ApproveButtons.js';
import type { AgentActions } from '../views/agentActions.js';
import { agentColor } from '../views/agentColor.js';
import { useAgentNamed } from '../views/agentsContext.js';
import type { AgentView } from '../views/agentViews.js';
import { type AgentEvent, type RowGap } from './chatRows.js';
import { type PendingMessage, picturesOf } from './chatStore.js';
import { isLongAnswer, pendingNote, withoutChatHint } from './chatText.js';
import { Markdown } from './Markdown.js';
import { PathAgentContext } from './pathAgent.js';
import { LinkedText, UserText } from './UserText.js';

/**
 * The rows of a chat in the reading column (design «Lectura», 2026-12-09):
 * answers as plain text under the speaker's name, yours in a soft bubble on
 * the right, and what Jarvis did with agents as quiet centred lines.
 */

const hm = (at?: number) => {
  if (at === undefined) return '';
  const d = new Date(at);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

/** Air above a row: wide between turns, close within one. */
const GAP: Record<RowGap, string> = {
  none: '',
  turn: 'mt-[1.4em]',
  group: 'mt-[0.7em]',
};

/** Jarvis's small sphere (the one in the office header), lit from the top left. */
const JARVIS_SPHERE =
  'radial-gradient(circle at 35% 30%, color-mix(in srgb, var(--color-jarvis) 22%, white), var(--color-jarvis) 72%)';

/** Who speaks: Jarvis's ring, or the agent's colour as a dot. */
export interface Speaker {
  jarvis: boolean;
  color: string;
}

/** The speaker's mark, hung in the column's left margin so the name, the
 *  text, lists and cards all start on the same edge. */
function SpeakerMark({ speaker }: { speaker: Speaker }) {
  return (
    <span
      className="absolute right-full mr-[0.6em] top-1/2 -translate-y-1/2 w-18 h-18 flex items-center justify-center"
      aria-hidden="true"
    >
      {speaker.jarvis ? (
        <span className="w-16 h-16 rounded-full" style={{ background: JARVIS_SPHERE }} />
      ) : (
        <span className="w-8 h-8 rounded-full" style={{ background: speaker.color }} />
      )}
    </span>
  );
}

/** «14:16 ✓ le llegó» under your message (and «por voz» when it was). */
function YourMeta({ at, voice, delivered }: { at?: number; voice?: boolean; delivered: boolean }) {
  return (
    <>
      {at !== undefined && <span>{hm(at)}</span>}
      {voice && <span>por voz</span>}
      {delivered && (
        <span className="inline-flex items-center gap-2 text-status-success" title="Le llegó">
          <span className="material-symbols-sharp text-[1.15em] leading-none" aria-hidden="true">
            check
          </span>
          le llegó
        </span>
      )}
    </>
  );
}

const BUBBLE =
  'bg-active-bg text-text rounded-2xl rounded-br-sm px-[0.85em] py-[0.45em] whitespace-pre-wrap break-words leading-relaxed';
const META = 'text-2xs flex flex-wrap items-center justify-end gap-x-[0.5em]';

export function UserBubble({ item, meta, gap }: { item: ChatItem; meta: boolean; gap: RowGap }) {
  const text = withoutChatHint(item.text);
  return (
    <div className={`${GAP[gap]} self-end max-w-[85%] flex flex-col items-end gap-[0.2em]`}>
      <SentImages previews={picturesOf(item.id)} count={item.images} />
      {text && (
        <div className={BUBBLE}>
          <UserText text={text} />
        </div>
      )}
      {(meta || item.voice) && (
        <span className={`${META} text-text-muted`}>
          {meta ? (
            <YourMeta at={item.at} voice={item.voice} delivered />
          ) : (
            <YourMeta voice delivered={false} />
          )}
        </span>
      )}
    </div>
  );
}

/** Something the office (or a supervisor) wrote into the conversation:
 *  neither you nor the agent, so it reads as a quiet note on the left. */
export function NoteBubble({ item, gap }: { item: ChatItem; gap: RowGap }) {
  const from = item.from === 'Oficina' || !item.from ? 'Aviso de la oficina' : `De ${item.from}`;
  return (
    <div className={`${GAP[gap]} self-start max-w-[85%] flex flex-col items-start gap-[0.2em]`}>
      <div className="bg-bg-thumb text-text-2 rounded-xl px-[0.75em] py-[0.45em] whitespace-pre-wrap break-words leading-relaxed text-[0.9em]">
        <LinkedText text={item.text} />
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
 *  while it goes out, whole (a fade, outside calm mode) with «✓ le llegó»
 *  once it is in the agent's terminal. Its hour and ✓ only on the run's
 *  last one, unless it has something to say (queued, late, failed). */
export function PendingBubble({
  message,
  busy,
  last,
  gap,
  onRetry,
  onDiscard,
}: {
  message: PendingMessage;
  busy: boolean;
  last: boolean;
  gap: RowGap;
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
  const shown = last || note !== undefined;
  return (
    <div
      className={`${GAP[gap]} self-end max-w-[85%] flex flex-col items-end gap-[0.2em] ${
        message.delivery === 'sending' ? 'opacity-75' : ''
      } ${calm ? '' : 'transition-opacity duration-300'}`}
    >
      <SentImages previews={message.images} />
      {message.text && (
        <div className={BUBBLE}>
          <UserText text={message.text} />
        </div>
      )}
      <span
        className={shown ? `${META} ${failed ? 'text-danger' : 'text-text-muted'}` : 'sr-only'}
        role="status"
      >
        {shown && <YourMeta at={message.at} delivered={message.delivery === 'sent'} />}
        {shown && note && <span>{note}</span>}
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

/** An answer: no bubble, the text right on the page under its speaker. */
export function AgentMessage({
  item,
  speaker,
  agentId,
  author,
  gap,
}: {
  item: ChatItem;
  speaker: Speaker;
  agentId: number;
  author: string;
  gap: RowGap;
}) {
  // A long answer folds to its start; "Ver todo" opens it.
  const long = isLongAnswer(item.text);
  const [open, setOpen] = useState(false);
  const folded = long && !open;
  return (
    <article
      aria-label={item.at === undefined ? author : `${author}, ${hm(item.at)}`}
      className={`${GAP[gap]} min-w-0 flex flex-col text-text`}
    >
      <div className="relative flex items-baseline gap-[0.45em] min-w-0 mb-[0.2em]">
        <SpeakerMark speaker={speaker} />
        <span className="text-[0.93em] font-medium text-text truncate">{author}</span>
        <span className="text-2xs text-text-muted shrink-0">{hm(item.at)}</span>
      </div>
      <div className={folded ? 'relative max-h-[18em] overflow-hidden' : 'min-w-0'}>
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
          className="self-start mt-[0.4em] bg-transparent border-0 p-0 cursor-pointer text-[0.85em] text-accent-bright hover:underline"
        >
          {open ? 'Ver menos' : 'Ver todo'}
        </button>
      )}
    </article>
  );
}

/** Where what came after you last looked starts. */
export function NewMark({ gap }: { gap: RowGap }) {
  return (
    <div
      className={`${GAP[gap]} flex items-center gap-8 text-2xs text-accent-bright`}
      role="separator"
    >
      <span className="flex-1 h-px bg-accent/40" />
      Nuevo
      <span className="flex-1 h-px bg-accent/40" />
    </div>
  );
}

/** An agent's colour dot (a neutral one when it is not in the office). */
function AgentDot({ agent }: { agent?: AgentView }) {
  const color = agent ? agentColor(agent.palette, agent.hueShift) : undefined;
  return (
    <span
      className={`w-7 h-7 rounded-full shrink-0 ${color ? '' : 'bg-border-strong'}`}
      style={color ? { background: color } : undefined}
      aria-hidden="true"
    />
  );
}

/** An agent's name in an event line: a link to its chat while it is here. */
function AgentName({ nick, actions }: { nick: string; actions: AgentActions }) {
  const agent = useAgentNamed(nick);
  if (!agent) return <span className="font-medium text-text">{nick}</span>;
  return (
    <button
      type="button"
      onClick={() => actions.onSelect(agent.id)}
      title={`Ver el chat de ${agent.name}`}
      className="bg-transparent border-0 p-0 cursor-pointer font-medium text-text hover:underline"
    >
      {agent.name}
    </button>
  );
}

/** What Jarvis did with an agent («Le escribió a Pase»): a quiet centred
 *  line, the agent's name opening its chat. */
export function AgentLine({
  event,
  at,
  actions,
  gap,
}: {
  event: AgentEvent;
  at?: number;
  actions: AgentActions;
  gap: RowGap;
}) {
  const agent = useAgentNamed(event.nick);
  return (
    <div
      className={`${GAP[gap]} self-center max-w-full flex flex-wrap items-center justify-center gap-x-[0.4em] text-xs text-text-2`}
    >
      <AgentDot agent={agent} />
      <span>{event.verb}</span>
      <AgentName nick={event.nick} actions={actions} />
      {event.then && (
        <>
          <span>{event.then.verb}</span>
          <AgentName nick={event.then.nick} actions={actions} />
        </>
      )}
      {at !== undefined && <span className="text-2xs text-text-muted">{hm(at)}</span>}
    </div>
  );
}

/** An agent Jarvis opened: a centred pill with its state and its chat. */
export function ThreadLine({
  nick,
  at,
  actions,
  gap,
}: {
  nick: string;
  at?: number;
  actions: AgentActions;
  gap: RowGap;
}) {
  const agent = useAgentNamed(nick);
  return (
    <div className={`${GAP[gap]} self-center max-w-full`}>
      <div
        className={`inline-flex max-w-full items-center gap-[0.55em] rounded-full bg-bg-thumb py-[0.2em] pl-[0.85em] text-xs text-text-2 ${
          agent ? 'pr-[0.25em]' : 'pr-[0.85em]'
        }`}
      >
        <AgentDot agent={agent} />
        <span className="shrink-0">
          Abrió a <span className="font-medium text-text">{agent?.name ?? nick}</span>
        </span>
        {agent && <span className="text-2xs text-text-muted truncate">{agent.statusText}</span>}
        {at !== undefined && <span className="text-2xs text-text-muted shrink-0">{hm(at)}</span>}
        {agent && (
          <Button
            size="sm"
            variant="ghost"
            className="shrink-0 rounded-full! py-2! text-text-2!"
            onClick={() => actions.onSelect(agent.id)}
          >
            Ver su chat
          </Button>
        )}
      </div>
    </div>
  );
}

/** The other tools, folded into one quiet line that opens to the list. */
export function ToolLines({ items, gap }: { items: ChatItem[]; gap: RowGap }) {
  const [open, setOpen] = useState(false);
  const head = items
    .slice(0, 2)
    .map((i) => i.text)
    .join(' · ');
  return (
    <div className={`${GAP[gap]} self-center max-w-full flex flex-col items-center`}>
      <button
        type="button"
        className="bg-transparent border-0 p-0 cursor-pointer text-2xs text-text-muted text-left hover:text-text inline-flex items-center gap-2 max-w-full"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <span className="material-symbols-sharp text-sm leading-none" aria-hidden="true">
          {open ? 'expand_more' : 'chevron_right'}
        </span>
        <span className="truncate">
          {head}
          {items.length > 2 && ` (+${items.length - 2})`}
        </span>
      </button>
      {open && (
        <ul className="m-0 mt-2 p-0 list-none flex flex-col gap-1 text-left">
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

/** Three quiet dots that breathe while it works (still in calm mode). */
function WorkingDots() {
  const calm = useCalmMode();
  return (
    <>
      {[0, 0.2, 0.4].map((delay) => (
        <span
          key={delay}
          aria-hidden="true"
          className={`w-5 h-5 rounded-full bg-accent ${calm ? 'opacity-60' : 'soft-pulse'}`}
          style={calm ? undefined : { animationDelay: `${delay}s` }}
        />
      ))}
    </>
  );
}

const isBusy = (view: AgentView) =>
  view.kind === 'work' || view.kind === 'think' || view.kind === 'meet' || view.kind === 'research';

/** What the agent is doing right now, under the last message. */
export function AgentNow({
  view,
  actions,
  speaker,
  onShowTerminal,
}: {
  view: AgentView;
  actions: AgentActions;
  speaker: Speaker;
  onShowTerminal: () => void;
}) {
  const ask = 'mt-[1.2em] self-stretch rounded-xl bg-status-permission-bg p-[0.75em] flex gap-8';
  const askText = 'text-xs font-medium text-status-permission-text';
  if (view.permission && actions.onAllow && actions.onDeny) {
    return (
      <div className={`${ask} flex-col`}>
        <span className={askText}>Necesita tu permiso</span>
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
      <div className={`${ask} items-center justify-between`}>
        <span className={askText}>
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
  if (!isBusy(view)) return null;
  return (
    <div
      role="status"
      className="mt-[1em] relative min-h-18 flex items-center gap-[0.3em] text-2xs text-text-muted"
    >
      <SpeakerMark speaker={speaker} />
      <WorkingDots />
      <span className="ml-[0.4em]">{view.statusText}</span>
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
