import { type ReactNode, type RefObject, useEffect, useRef } from 'react';

import type { Meeting } from '../../../core/src/messages.js';
import { useArtifacts } from '../artifacts/artifactsStore.js';
import { isCalm } from '../effects/calmMode.js';
import type { JarvisLink } from '../now/AskActions.js';
import type { NowModel } from '../now/useNowQueue.js';
import { nextMeeting } from '../nucleo/nucleoRules.js';
import { AutoClosedAsks } from '../pendingAsks/AutoClosedAsks.js';
import { DelegatedAsk } from '../pendingAsks/PendingAsksPanel.js';
import type { AgentActions } from '../views/agentActions.js';
import type { AgentView } from '../views/agentViews.js';
import type { ThreadGroups } from './threadGroups.js';
import { GroupTitle, NeedCard, NextMeeting, ThreadRow, TocaRow } from './ThreadRows.js';

export type PanelTab = 'hilos' | 'historial' | 'artifacts';

const TABS: Array<{ id: PanelTab; label: string }> = [
  { id: 'hilos', label: 'Hilos' },
  { id: 'historial', label: 'Historial' },
  { id: 'artifacts', label: 'Artifacts' },
];

/** The agents that run elsewhere and still work or wait there, folded. */
function OtherSessions({
  views,
  now,
  actions,
}: {
  views: AgentView[];
  now: number;
  actions: AgentActions;
}) {
  if (views.length === 0) return null;
  const waiting = views.filter((v) => v.waitsElsewhere).length;
  return (
    <details className="group">
      <summary className="cursor-pointer px-8 pt-14 pb-4 text-xs text-text-2">
        <span className="font-semibold text-text">Otras sesiones</span> · {views.length}
        {waiting > 0 && ` · ${waiting === 1 ? '1 te espera ahí' : `${waiting} te esperan ahí`}`}
      </summary>
      <ul className="m-0 p-0 list-none">
        {views.map((v) => (
          <ThreadRow key={v.id} view={v} look="working" now={now} actions={actions} />
        ))}
      </ul>
    </details>
  );
}

/** «Hilos»: the next meeting, what needs you, and every agent by state. */
function Threads({
  groups,
  outside,
  model,
  meetings,
  actions,
  jarvis,
}: {
  groups: ThreadGroups;
  outside: AgentView[];
  model: NowModel;
  meetings: readonly Meeting[];
  actions: AgentActions;
  jarvis?: JarvisLink;
}) {
  const meeting = nextMeeting(meetings, model.now);
  const toca = [...(model.queue.first ? [model.queue.first] : []), ...model.queue.next].map(
    (r) => r.ask,
  );
  const needs = groups.needs.length + toca.length;
  const now = model.now;
  return (
    <>
      {meeting && <NextMeeting meeting={meeting} now={now} />}
      <section aria-label="Te necesita" data-tour="te-necesita">
        <GroupTitle title="Te necesita" count={needs} />
        {needs === 0 && <p className="m-0 px-8 py-4 text-xs text-text-2">Nada por ahora.</p>}
        {groups.needs.length > 0 && (
          <ul className="m-0 px-4 py-2 list-none flex flex-col gap-6">
            {groups.needs.map((v) => (
              <NeedCard key={v.id} view={v} actions={actions} />
            ))}
          </ul>
        )}
        {toca.length > 0 && (
          <ul className="m-0 p-0 list-none" data-te-toca="">
            {toca.map((ask) => (
              <TocaRow key={ask.id} ask={ask} model={model} jarvis={jarvis} />
            ))}
          </ul>
        )}
        <div className="px-8">
          <AutoClosedAsks closed={model.closed} now={now} />
        </div>
        {model.delegated.length > 0 && (
          <details className="px-8 pt-6">
            <summary className="cursor-pointer text-xs text-text-2">
              Lo hacen agentes · {model.delegated.length}
            </summary>
            <ul className="m-0 p-0 pt-4 list-none">
              {model.delegated.map((ask) => (
                <DelegatedAsk key={ask.id} ask={ask} now={now} />
              ))}
            </ul>
          </details>
        )}
      </section>
      <section aria-label="En marcha">
        <GroupTitle title="En marcha" count={groups.working.length} />
        {groups.working.length === 0 ? (
          <p className="m-0 px-8 py-4 text-xs text-text-2">Nadie trabajando ahora.</p>
        ) : (
          <ul className="m-0 p-0 list-none">
            {groups.working.map((v) => (
              <ThreadRow key={v.id} view={v} look="working" now={now} actions={actions} />
            ))}
          </ul>
        )}
      </section>
      {groups.paused.length > 0 && (
        <section aria-label="En pausa">
          <GroupTitle title="En pausa" count={groups.paused.length} />
          <ul className="m-0 p-0 list-none">
            {groups.paused.map((v) => (
              <ThreadRow key={v.id} view={v} look="paused" now={now} actions={actions} />
            ))}
          </ul>
        </section>
      )}
      {groups.doneToday.length > 0 && (
        <details>
          <summary className="cursor-pointer px-8 pt-14 pb-4 text-xs text-text-2">
            <span className="font-semibold text-text">Terminados hoy</span> ·{' '}
            {groups.doneToday.length}
          </summary>
          <ul className="m-0 p-0 list-none">
            {groups.doneToday.map((v) => (
              <ThreadRow key={v.id} view={v} look="done" now={now} actions={actions} />
            ))}
          </ul>
        </details>
      )}
      <OtherSessions views={outside} now={now} actions={actions} />
    </>
  );
}

/**
 * «1 te toca» in Jarvis's bar (2026-12-09): each new `signal` scrolls «Hilos»
 * to its «Te toca» and puts the focus on the first, once the tab shows.
 */
function useRevealAsks(
  body: RefObject<HTMLDivElement | null>,
  signal: number | undefined,
  shown: boolean,
) {
  const handled = useRef(0);
  useEffect(() => {
    if (!signal || signal === handled.current || !shown) return;
    handled.current = signal;
    const list =
      body.current?.querySelector<HTMLElement>('[data-te-toca]') ??
      body.current?.querySelector<HTMLElement>('[data-tour="te-necesita"]');
    if (!list) return;
    // Only the panel scrolls: scrollIntoView also moved the office's own box
    // (it hangs 4 px past its frame) and cut the header.
    const box = body.current;
    box?.scrollTo?.({
      top: box.scrollTop + list.getBoundingClientRect().top - box.getBoundingClientRect().top,
      behavior: isCalm() ? 'auto' : 'smooth',
    });
    const first = list.querySelector<HTMLElement>(':scope > li') ?? list;
    first.tabIndex = -1;
    first.focus({ preventScroll: true });
  }, [body, signal, shown]);
}

/**
 * The right side of the office (stage 4 of the redesign, 2026-12-08): the
 * threads by state, with Historial and Artifacts as tabs beside them.
 */
export function ThreadsPanel({
  tab,
  onTab,
  history,
  artifacts,
  className = '',
  onClose,
  revealAsks,
  ...threads
}: {
  tab: PanelTab;
  onTab: (tab: PanelTab) => void;
  /** Historial's own panel, embedded. */
  history: ReactNode;
  /** Artifacts' own panel, embedded. */
  artifacts: ReactNode;
  className?: string;
  /** On a phone it lies over the chat: «Volver al chat». */
  onClose?: () => void;
  groups: ThreadGroups;
  outside: AgentView[];
  model: NowModel;
  meetings: readonly Meeting[];
  actions: AgentActions;
  jarvis?: JarvisLink;
  /** Changes when «Te toca» should come into view (Jarvis's «1 te toca»). */
  revealAsks?: number;
}) {
  const body = useRef<HTMLDivElement>(null);
  useRevealAsks(body, revealAsks, tab === 'hilos');
  const hasArtifacts = useArtifacts() !== null;
  const tabs = TABS.filter((t) => t.id !== 'artifacts' || hasArtifacts);
  return (
    <aside aria-label="Hilos" className={`flex flex-col min-h-0 bg-bg-dark ${className}`}>
      <div className="shrink-0 flex items-center gap-6 px-12 pt-10 pb-6">
        <div className="flex rounded-lg bg-bg-thumb p-2" role="tablist" aria-label="Panel">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              data-tour={t.id === 'artifacts' ? undefined : t.id}
              onClick={() => onTab(t.id)}
              className={`border-0 rounded-md px-10 py-3 text-sm cursor-pointer ${
                tab === t.id
                  ? 'bg-bg text-text font-semibold shadow-soft'
                  : 'bg-transparent text-text-2 hover:text-text'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <span className="flex-1" />
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="border-0 bg-transparent p-4 text-sm text-text-2 cursor-pointer hover:text-text"
          >
            Volver al chat
          </button>
        )}
      </div>
      {tab === 'hilos' && (
        <div
          ref={body}
          role="tabpanel"
          className="flex-1 min-h-0 overflow-y-auto px-6 pb-14 thin-scrollbar"
        >
          <Threads {...threads} />
        </div>
      )}
      {tab === 'historial' && (
        <div role="tabpanel" className="flex-1 min-h-0 flex">
          {history}
        </div>
      )}
      {tab === 'artifacts' && (
        <div role="tabpanel" className="flex-1 min-h-0 flex">
          {artifacts}
        </div>
      )}
    </aside>
  );
}
