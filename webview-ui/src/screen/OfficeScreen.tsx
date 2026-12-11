import { type ReactNode, useCallback, useLayoutEffect, useRef, useState } from 'react';

import type { Meeting } from '../../../core/src/messages.js';
import { CompactButton } from '../compact/CompactButton.js';
import { JarvisChat } from '../jarvis/JarvisChat.js';
import { useJarvisChatState } from '../jarvis/jarvisChatState.js';
import type { AskedPermission } from '../jarvis/jarvisRules.js';
import { useUpcomingMeetings } from '../meetings/meetingsStore.js';
import { useMeetingToasts } from '../meetings/meetingToasts.js';
import type { JarvisLink } from '../now/AskActions.js';
import { useNowQueue } from '../now/useNowQueue.js';
import { JarvisPresence, type PresenceHandle } from '../nucleo/JarvisPresence.js';
import { needKeyOf, outsideWorthSeeing, workingCount } from '../nucleo/nucleoRules.js';
import { Sidebar } from '../sidebar/Sidebar.js';
import { SIDEBAR_DOCK_PX } from '../sidebar/sidebarRules.js';
import { setSidebarShown, useSidebarShortcut, useSidebarShown } from '../sidebar/sidebarToggle.js';
import { useWritableAgents } from '../terminal/agentInput.js';
import type { AgentActions } from '../views/agentActions.js';
import type { AgentView } from '../views/agentViews.js';
import { inOfficeOnly } from '../views/inOffice.js';
import { OpenThread } from './openThread.js';
import { ResolutionsTray } from './ResolutionsTray.js';
import { groupThreads, needsCount } from './threadGroups.js';
import { NeedCard } from './ThreadRows.js';
import { type PanelTab, ThreadsPanel } from './ThreadsPanel.js';

/** Under this width (the office's, not the window's) it is one column. */
const NARROW_PX = 900;
const NO_MEETINGS: Meeting[] = [];

/** The element's width, kept up to date (0 before the first layout). */
function useWidth(ref: React.RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => setWidth(el.clientWidth);
    check();
    const sizes = new ResizeObserver(check);
    sizes.observe(el);
    return () => sizes.disconnect();
  }, [ref]);
  return width;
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
  openAgentId = null,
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
  /** The agent open beside the office (its row stands out in Hilos). */
  openAgentId?: number | null;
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
  const width = useWidth(root);
  const narrow = width > 0 && width < NARROW_PX;
  const [threadsOpen, setThreadsOpen] = useState(false);
  // The sidebar: docked when there is room, else over the chat on demand.
  const sidebarWanted = useSidebarShown();
  const dock = width >= SIDEBAR_DOCK_PX;
  const [sidebarOver, setSidebarOver] = useState(false);
  const sidebarDocked = dock && sidebarWanted;
  const sidebarShown = sidebarDocked || (!dock && sidebarOver);
  const toggleSidebar = useCallback(() => {
    if (dock) setSidebarShown(!sidebarWanted);
    else setSidebarOver((v) => !v);
  }, [dock, sidebarWanted]);
  useSidebarShortcut(toggleSidebar);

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
  // «1 te toca» in Jarvis's bar: «Hilos» open on its «Te toca».
  const [asksSignal, setAsksSignal] = useState(0);
  const showAsks = useCallback(() => {
    if (narrow) setThreadsOpen(true);
    onTab('hilos');
    setAsksSignal((n) => n + 1);
  }, [narrow, onTab]);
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
      <header className="shrink-0 h-52 flex items-center gap-12 pl-8 pr-10 border-b border-border bg-bg">
        <button
          type="button"
          onClick={toggleSidebar}
          aria-expanded={sidebarShown}
          aria-controls="oficina-a-mano"
          title={
            sidebarShown ? 'Ocultar el panel lateral (Ctrl B)' : 'Mostrar el panel lateral (Ctrl B)'
          }
          className="shrink-0 w-32 h-32 flex items-center justify-center rounded-md border-0 bg-transparent text-text-2 cursor-pointer hover:bg-btn-bg hover:text-text focus-visible:outline-2 focus-visible:outline-accent"
        >
          <span className="material-symbols-sharp text-lg" aria-hidden="true">
            {sidebarShown ? 'left_panel_close' : 'left_panel_open'}
          </span>
        </button>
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
        {sidebarShown && (
          <>
            {!sidebarDocked && (
              <button
                type="button"
                aria-label="Cerrar el panel lateral"
                onClick={() => setSidebarOver(false)}
                className="absolute inset-0 z-20 border-0 p-0 bg-text/20 cursor-default"
              />
            )}
            <div
              id="oficina-a-mano"
              className={
                sidebarDocked
                  ? 'w-[248px] shrink-0 flex border-r border-border'
                  : 'absolute inset-y-0 left-0 z-30 w-[272px] max-w-[85%] flex border-r border-border shadow-soft'
              }
            >
              <Sidebar
                className="flex-1 min-w-0"
                meetings={meetings}
                calendarConnected={meetingsMsg?.connected === true}
                onShowArtifacts={() => {
                  setSidebarOver(false);
                  if (narrow) setThreadsOpen(true);
                  onTab('artifacts');
                }}
              />
            </div>
          </>
        )}
        <section
          aria-label="Jarvis"
          className="flex-1 min-w-0 flex flex-col bg-bg"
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
            onShowAsks={showAsks}
            barButtons={<CompactButton />}
            aboveBox={
              <>
                <ResolutionsTray />
                {narrow && groups.needs.length > 0 && (
                  <ul className="m-0 p-0 list-none flex flex-col gap-6">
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
          <OpenThread.Provider value={openAgentId}>
            <ThreadsPanel
              tab={tab}
              onTab={onTab}
              history={history}
              artifacts={artifacts}
              className={
                narrow ? 'absolute inset-0 z-20' : 'w-[320px] shrink-0 border-l border-border'
              }
              onClose={narrow ? () => setThreadsOpen(false) : undefined}
              groups={groups}
              outside={outside}
              model={model}
              // Docked, the sidebar already shows the meetings.
              meetings={sidebarDocked && meetingsMsg?.connected ? NO_MEETINGS : meetings}
              actions={panelActions}
              jarvis={link}
              revealAsks={asksSignal}
            />
          </OpenThread.Provider>
        )}
      </div>
    </div>
  );
}
