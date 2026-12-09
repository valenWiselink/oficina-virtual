import { type ReactNode, useLayoutEffect, useRef, useState } from 'react';

import type { Meeting } from '../../../core/src/messages.js';
import { JarvisChat } from '../jarvis/JarvisChat.js';
import { useJarvisChatState } from '../jarvis/jarvisChatState.js';
import type { AskedPermission } from '../jarvis/jarvisRules.js';
import { useUpcomingMeetings } from '../meetings/meetingsStore.js';
import { useMeetingToasts } from '../meetings/meetingToasts.js';
import type { JarvisLink } from '../now/AskActions.js';
import { useNowQueue } from '../now/useNowQueue.js';
import { JarvisPresence, type PresenceHandle } from '../nucleo/JarvisPresence.js';
import { needKeyOf, outsideWorthSeeing, workingCount } from '../nucleo/nucleoRules.js';
import { useWritableAgents } from '../terminal/agentInput.js';
import type { AgentActions } from '../views/agentActions.js';
import type { AgentView } from '../views/agentViews.js';
import { inOfficeOnly } from '../views/inOffice.js';
import { ResolutionsTray } from './ResolutionsTray.js';
import { groupThreads, needsCount } from './threadGroups.js';
import { NeedCard } from './ThreadRows.js';
import { type PanelTab, ThreadsPanel } from './ThreadsPanel.js';

/** Under this width (the office's, not the window's) it is one column. */
const NARROW_PX = 900;
const NO_MEETINGS: Meeting[] = [];

/** Whether the element is narrower than `px`, kept up to date. */
function useNarrow(ref: React.RefObject<HTMLElement | null>, px: number): boolean {
  const [narrow, setNarrow] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => setNarrow(el.clientWidth < px);
    check();
    const sizes = new ResizeObserver(check);
    sizes.observe(el);
    return () => sizes.disconnect();
  }, [ref, px]);
  return narrow;
}

/**
 * The office (stage 4 of the redesign, 2026-12-08): a thin header with
 * Jarvis's small sphere and the actions; Jarvis's chat wide on the left; the
 * threads panel on the right (Hilos, Historial, Artifacts). Narrow (a phone):
 * one column, the panel opens with «Hilos · N» and the permissions move into
 * the chat, right above the box.
 */
export function OfficeScreen({
  views,
  actions,
  jarvis,
  onSummonJarvis,
  asked,
  headerActions,
  tab,
  onTab,
  history,
  artifacts,
}: {
  views: AgentView[];
  actions: AgentActions;
  jarvis: AgentView | undefined;
  onSummonJarvis?: () => void;
  asked?: AskedPermission;
  /** + Agente, Ctrl K, Ajustes, the usage meter. */
  headerActions?: ReactNode;
  tab: PanelTab;
  onTab: (tab: PanelTab) => void;
  history: ReactNode;
  artifacts: ReactNode;
}) {
  // Only the office's own agents (a VS Code or desktop-app session is not one
  // more thread; those still at work peek in as «Otras sesiones»).
  const office = inOfficeOnly(views);
  const model = useNowQueue(office, jarvis?.id);
  const meetingsMsg = useUpcomingMeetings();
  const meetings = meetingsMsg?.connected ? meetingsMsg.meetings : NO_MEETINGS;
  useMeetingToasts(meetings, model.now);
  const state = useJarvisChatState(jarvis, true);
  const writable = useWritableAgents();
  const [writeSignal, setWriteSignal] = useState(0);
  const presence = useRef<PresenceHandle>(null);
  const root = useRef<HTMLDivElement>(null);
  const narrow = useNarrow(root, NARROW_PX);
  const [threadsOpen, setThreadsOpen] = useState(false);

  const others = office.filter((v) => v.id !== jarvis?.id);
  const groups = groupThreads(others, model.now);
  const outside = outsideWorthSeeing(
    views.filter((v) => !v.canSetRun && v.id !== jarvis?.id),
    model.now,
  );
  const asks = (model.queue.first ? 1 : 0) + model.queue.next.length;
  const waiting = needsCount(groups, asks);

  const link: JarvisLink | undefined = jarvis
    ? {
        id: jarvis.id,
        writable: writable.has(jarvis.id),
        onWrite: () => setWriteSignal((n) => n + 1),
      }
    : undefined;

  const panelOpen = !narrow || threadsOpen;
  // A thread chosen on a phone: back to the chat (its own opens docked).
  const panelActions: AgentActions = narrow
    ? {
        ...actions,
        onSelect: (id) => {
          setThreadsOpen(false);
          actions.onSelect(id);
        },
      }
    : actions;

  return (
    // In flow, not absolute: the office keeps room for the agent strip as padding.
    <div ref={root} className="relative flex-1 min-h-0 min-w-0 flex flex-col">
      <header className="shrink-0 h-56 flex items-center gap-12 pl-14 pr-10 border-b border-border bg-bg">
        <JarvisPresence
          ref={presence}
          jarvis={jarvis}
          needKey={needKeyOf(others, model)}
          compact
          working={workingCount(others)}
          inline
        />
        <span className="flex-1" />
        {narrow && (
          <button
            type="button"
            onClick={() => setThreadsOpen((v) => !v)}
            aria-expanded={threadsOpen}
            className={`shrink-0 rounded-md border px-10 py-5 text-xs font-medium cursor-pointer ${
              waiting > 0
                ? 'border-status-permission bg-status-permission-bg text-status-permission-text'
                : 'border-border bg-bg-thumb text-text'
            }`}
          >
            Hilos · {waiting}
          </button>
        )}
        {headerActions}
      </header>
      <div className="relative flex-1 min-h-0 flex">
        <section
          aria-label="Jarvis"
          className="flex-1 min-w-0 flex flex-col bg-bg-dark"
          // Reading as the events bubble: a key in his box makes him lean in.
          onInput={() => presence.current?.key()}
        >
          <JarvisChat
            jarvis={jarvis}
            actions={actions}
            state={state}
            onSummon={onSummonJarvis}
            composerFocus={writeSignal}
            asked={asked}
            permissionsOnly
            bare
            aboveBox={
              <>
                <ResolutionsTray />
                {narrow && groups.needs.length > 0 && (
                  <ul className="m-0 mx-10 mb-6 p-0 list-none flex flex-col gap-6">
                    {groups.needs.map((v) => (
                      <NeedCard key={v.id} view={v} actions={actions} />
                    ))}
                  </ul>
                )}
              </>
            }
          />
        </section>
        {panelOpen && (
          <ThreadsPanel
            tab={tab}
            onTab={onTab}
            history={history}
            artifacts={artifacts}
            className={
              narrow ? 'absolute inset-0 z-20' : 'w-[340px] shrink-0 border-l border-border'
            }
            onClose={narrow ? () => setThreadsOpen(false) : undefined}
            groups={groups}
            outside={outside}
            model={model}
            meetings={meetings}
            actions={panelActions}
            jarvis={link}
          />
        )}
      </div>
    </div>
  );
}
