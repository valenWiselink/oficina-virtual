import { useContext } from 'react';

import type { Meeting, PendingAskEntry } from '../../../core/src/messages.js';
import { LinkedText } from '../chat/UserText.js';
import { Button } from '../components/ui/Button.js';
import { useCalmMode } from '../effects/calmMode.js';
import { seenAt } from '../identity/seenStore.js';
import { AskButtons, type JarvisLink } from '../now/AskActions.js';
import type { NowModel } from '../now/useNowQueue.js';
import { untilText } from '../nucleo/nucleoRules.js';
import { askWhen } from '../pendingAsks/pendingAsksView.js';
import { ApproveButtons } from '../permissions/ApproveButtons.js';
import type { AgentActions } from '../views/agentActions.js';
import { agentColor } from '../views/agentColor.js';
import type { AgentView } from '../views/agentViews.js';
import { permissionSummary } from '../views/permissionSummary.js';
import { isUnread } from '../views/unread.js';
import { OpenThread } from './openThread.js';
import { sinceText } from './threadGroups.js';

const hourOf = (ms: number) =>
  new Date(ms).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false });

/** A group's title: «En marcha · 3». */
export function GroupTitle({ title, count }: { title: string; count: number }) {
  return (
    <h3 className="m-0 px-8 pt-14 pb-4 text-xs text-text-2">
      <span className="font-semibold text-text">{title}</span> · {count}
    </h3>
  );
}

/** The next meeting, above «Te necesita»: its hour, title, and «Unirse». */
export function NextMeeting({ meeting, now }: { meeting: Meeting; now: number }) {
  const soon = meeting.start - now <= 15 * 60_000;
  return (
    <section
      aria-label="Próxima reunión"
      className={`mx-4 mt-10 flex items-center gap-10 rounded-lg px-10 py-8 ${soon ? 'bg-active-bg' : 'bg-bg-thumb'}`}
    >
      <span className="material-symbols-sharp text-lg text-text-2" aria-hidden="true">
        event
      </span>
      <span className="flex-1 min-w-0 flex flex-col gap-2">
        <span className="text-sm font-medium text-text truncate">
          {hourOf(meeting.start)} · {meeting.title}
        </span>
        <span className="text-2xs text-text-2">{untilText(meeting, now)}</span>
      </span>
      {meeting.joinUrl && (
        <a
          href={meeting.joinUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="shrink-0 rounded-md px-10 py-5 text-xs font-semibold no-underline bg-accent-solid text-white hover:bg-accent-solid-hover"
        >
          Unirse
        </a>
      )}
    </section>
  );
}

/**
 * Who waits on you: a permission with its command and Aprobar / Rechazar /
 * Ver, or a question with Ver. The only amber on the screen, with no stripe.
 */
export function NeedCard({ view, actions }: { view: AgentView; actions: AgentActions }) {
  const ask = permissionSummary(view);
  return (
    <li className="flex flex-col gap-6 rounded-lg border border-status-permission bg-status-permission-bg px-10 py-8">
      <span className="flex items-center gap-6 min-w-0">
        <span
          className="w-8 h-8 rounded-full shrink-0"
          style={{ background: agentColor(view.palette, view.hueShift) }}
          aria-hidden="true"
        />
        <span className="text-xs text-status-permission-text truncate">
          <span className="font-semibold">{view.name}</span>{' '}
          {ask ? 'pide permiso' : view.statusText}
        </span>
      </span>
      {ask && (
        <code
          className="block rounded-md bg-bg px-8 py-5 font-mono text-2xs text-text break-all line-clamp-3"
          title={ask.detail ?? ask.title}
        >
          {ask.detail ?? ask.title}
        </code>
      )}
      <span className="flex flex-wrap items-center gap-6">
        {ask && view.permission && actions.onAllow && actions.onDeny && (
          <ApproveButtons
            permission={view.permission}
            onAllow={actions.onAllow}
            onDeny={actions.onDeny}
          />
        )}
        <Button size="sm" variant="ghost" onClick={() => actions.onSelect(view.id)}>
          Ver
        </Button>
      </span>
    </li>
  );
}

/** One «Te toca»: what, who and when, and the buttons that settle it. */
export function TocaRow({
  ask,
  model,
  jarvis,
}: {
  ask: PendingAskEntry;
  model: NowModel;
  jarvis?: JarvisLink;
}) {
  return (
    <li className="flex flex-col gap-4 px-8 py-8 rounded-md">
      <span className="flex items-baseline gap-8">
        <span className="w-8 h-8 rounded-full shrink-0 border-2 border-accent" aria-hidden="true" />
        <span className="flex-1 min-w-0 text-sm text-text leading-snug break-words">
          <LinkedText text={ask.text} />
        </span>
      </span>
      <span className="pl-16 text-2xs text-text-2">
        <span className="font-mono">{ask.id}</span> · {ask.from} · {askWhen(ask.at, model.now)}
      </span>
      <span className="pl-16">
        <AskButtons ask={ask} now={model.now} meetings={model.meetings} jarvis={jarvis} />
      </span>
    </li>
  );
}

export type ThreadLook = 'working' | 'paused' | 'done';

function StateIcon({ view, look }: { view: AgentView; look: ThreadLook }) {
  const calm = useCalmMode();
  if (look === 'working') {
    return (
      <span
        className={`thread-ring ${calm ? '' : 'thread-spin'} w-12 h-12 rounded-full border-2 shrink-0`}
        style={{ borderColor: agentColor(view.palette, view.hueShift) }}
        aria-hidden="true"
      />
    );
  }
  return (
    <span
      className={`material-symbols-sharp text-sm leading-none shrink-0 ${look === 'done' ? 'text-status-success' : 'text-text-muted'}`}
      aria-hidden="true"
    >
      {look === 'done' ? 'check' : 'pause'}
    </span>
  );
}

/** One thread: state, name, a dot if it said something you have not seen,
 *  how long ago, and what it does. A click opens its chat. */
export function ThreadRow({
  view,
  look,
  now,
  actions,
}: {
  view: AgentView;
  look: ThreadLook;
  now: number;
  actions: AgentActions;
}) {
  const unread = isUnread(view, seenAt(view.key));
  const open = useContext(OpenThread) === view.id;
  const status = view.askingSupervisor
    ? `Lo atiende ${view.askingSupervisor.name}`
    : view.statusText;
  return (
    <li>
      <button
        type="button"
        onClick={() => actions.onSelect(view.id)}
        title={`${view.name}: ${status}`}
        aria-current={open ? 'true' : undefined}
        className={`w-full grid grid-cols-[16px_minmax(0,1fr)_auto] items-center gap-x-8 gap-y-2 px-8 py-6 border-0 rounded-md text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-accent ${
          open ? 'bg-active-bg' : 'bg-transparent hover:bg-bg-thumb'
        }`}
      >
        <span className="flex justify-center">
          <StateIcon view={view} look={look} />
        </span>
        <span className="flex items-center gap-6 min-w-0">
          <span className="text-sm font-medium text-text truncate">{view.name}</span>
          {unread && (
            <span className="w-6 h-6 rounded-full bg-accent shrink-0" aria-label="sin leer" />
          )}
        </span>
        <span className="text-2xs text-text-2 tabular-nums">
          {sinceText(view.lastRecordAt, now)}
        </span>
        <span />
        <span className="col-span-2 text-xs text-text-2 truncate">{status}</span>
      </button>
    </li>
  );
}
