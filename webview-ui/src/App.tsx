import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';

import { AgentRegistry } from './agents/agentRegistry.js';
import { useEditAgent } from './agents/useEditAgent.js';
import { ArtifactsPanel } from './artifacts/ArtifactsPanel.js';
import { showTerminalOf } from './chat/chatMode.js';
import { BroadcastDialog } from './command/BroadcastDialog.js';
import { CommandPalette } from './command/CommandPalette.js';
import { useCommandPaletteShortcut } from './command/usePaletteShortcut.js';
import { AgentCardBar } from './components/AgentCardBar.js';
import { BottomToolbar } from './components/BottomToolbar.js';
import { drawerPull, officeRoom, stripOverlap } from './components/cardBar.js';
import { CloseAgentConfirm } from './components/CloseAgentConfirm.js';
import { ConnectionIndicator } from './components/ConnectionIndicator.js';
import { DirectoryModal } from './components/DirectoryModal.js';
import { HookHealthNotice } from './components/HookHealthNotice.js';
import { LaunchFailedNotice } from './components/LaunchFailedNotice.js';
import { LoadingScreen } from './components/LoadingScreen.js';
import { SettingsModal } from './components/SettingsModal.js';
import { ShutdownScreen } from './components/ShutdownScreen.js';
import { TerminalDrawer } from './components/TerminalDrawer.js';
import { useDayTint } from './effects/dayTint.js';
import { FocusBanner } from './focus/FocusBanner.js';
import { endFocus, isFocused, startFocus } from './focus/focusMode.js';
import { useAdopt } from './handoff/useAdopt.js';
import { useHandOff } from './handoff/useHandOff.js';
import { HistoryPanel, type HistoryTab } from './history/HistoryPanel.js';
import { useDirectoryEditor } from './hooks/useDirectoryEditor.js';
import { useExtensionMessages } from './hooks/useExtensionMessages.js';
import { useTerminalDock } from './hooks/useTerminalDock.js';
import { useTerminalDrawer } from './hooks/useTerminalDrawer.js';
import { markYourTurnDone } from './identity/yourTurnStore.js';
import { askedPermission, findJarvis, jarvisHome, withoutJarvis } from './jarvis/jarvisRules.js';
import { useTalkShortcut } from './jarvis/talk.js';
import { useJarvisSpeech } from './jarvis/useJarvisSpeech.js';
import { useLaunchDialog } from './launch/LaunchDialog.js';
import type { TakenLook } from './launch/launchMemory.js';
import { OfficeTopRow } from './meetings/OfficeTopRow.js';
import { useAgentsInView } from './notificationSound.js';
import { NucleoView } from './nucleo/NucleoView.js';
import { useOnboarding } from './onboarding/useOnboarding.js';
import { usePendingAsks } from './pendingAsks/pendingAsksStore.js';
import { agentLabel } from './permissions/agentLabel.js';
import { usePermissionCards } from './permissions/usePermissionCards.js';
import { isBrowserRuntime } from './runtime.js';
import { SideDock } from './sideDock/SideDock.js';
import { toggledPanel } from './sideDock/sideDockRules.js';
import { setSidePanel, useSidePanel } from './sideDock/sidePanelStore.js';
import { transport } from './transport/index.js';
import { UpdateCorner } from './updates/UpdateCorner.js';
import type { AgentActions } from './views/agentActions.js';
import { AgentsContext } from './views/agentsContext.js';
import type { AgentKind } from './views/agentViews.js';
import { useReadMarks } from './views/unread.js';
import { useAgentViews } from './views/useAgentViews.js';
import { useNeedsYouSignals } from './views/useNeedsYouSignals.js';
import { useOfficeKeys } from './views/useOfficeKeys.js';

// The agents live outside React: the message handlers update them in place.
const registry = new AgentRegistry();
const getRegistry = (): AgentRegistry => registry;

/** Desktop: the office first, then the terminal on the chosen edge. */
const DOCK_DIRECTION = {
  right: 'flex-row',
  left: 'flex-row-reverse',
  bottom: 'flex-col',
  top: 'flex-col-reverse',
} as const;

function App() {
  // Browser runtime (dev or static dist): dispatch mock messages after the
  // useExtensionMessages listener has been registered.
  useEffect(() => {
    // browserMock is for Vite dev mode only (UI prototyping without a server).
    // In standalone server mode, the server sends all state over WebSocket.
    // In VS Code mode, the extension sends all state via postMessage.
    if (isBrowserRuntime && import.meta.env.DEV) {
      void import('./browserMock.js').then(({ dispatchMockMessages }) => dispatchMockMessages());
    }
  }, []);

  const {
    agents,
    agentTools,
    agentStatuses,
    subagentTools,
    subagentCharacters,
    layoutReady,
    directories,
    directoryRejection,
    directorySaved,
    directorySuggestions,
    watchAllSessions,
    setWatchAllSessions,
    hooksInstalled,
    bypassPermissions,
    setBypassPermissions,
    showHostDirectories,
    setShowHostDirectories,
    officeReadOnly,
    terminalAvailable,
    terminalUnavailableReason,
    terminalAgentIds,
    claudeStatus,
    consentRequest,
    dismissConsentRequest,
  } = useExtensionMessages(getRegistry);
  const dayTint = useDayTint();

  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isShuttingDown, setIsShuttingDown] = useState(false);
  // Historial, Artifacts and Pendientes share the left column's spot: one open
  // at a time, and the one open comes back with the office.
  const leftPanel = useSidePanel();
  const setLeftPanel = setSidePanel;
  const toggleLeftPanel = (panel: NonNullable<typeof leftPanel>) =>
    setSidePanel(toggledPanel(leftPanel, panel));
  const [historyTab, setHistoryTab] = useState<HistoryTab>('dia');
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);
  const [isBroadcastOpen, setIsBroadcastOpen] = useState(false);
  const [launchSignal, setLaunchSignal] = useState(0);
  // The visor's «Contestar» focuses what you write to Jarvis in its bar.
  useCommandPaletteShortcut(() => setIsPaletteOpen(true));
  const openHistory = (tab: HistoryTab) => {
    setHistoryTab(tab);
    setLeftPanel('historial');
  };
  // The selected agent, mirrored into React so the card bar highlights it.
  const focusedAgentId = useSyncExternalStore(
    useCallback((onChange: () => void) => getRegistry().subscribeSelection(onChange), []),
    () => getRegistry().selectedAgentId,
  );

  // Where the terminal panel docks, chosen in Ajustes. One screen for every
  // width (the phone's own shell went 2026-12-08): a narrow window stacks
  // Núcleo in one column and the terminal opens over it.
  const [terminalDock, setTerminalDock] = useTerminalDock();
  // The tab dots read the same state the board shows; the views are built
  // further down, so the drawer reads them through this ref.
  const kindRef = useRef<(id: number) => AgentKind | undefined>(() => undefined);
  const kindOf = useCallback((id: number) => kindRef.current(id), []);
  // Jarvis's terminal never opens by itself (it has no tab); known further down.
  const jarvisIdRef = useRef<number | undefined>(undefined);
  const isJarvisTerminal = useCallback((id: number) => id === jarvisIdRef.current, []);
  const terminalDrawer = useTerminalDrawer({
    terminalAgentIds,
    getRegistry,
    kindOf,
    dock: terminalDock,
    isHidden: isJarvisTerminal,
  });

  // Every launch (desktop drawer and mobile bar) asks name and colour first,
  // avoiding the names and colours already in the office (views come later).
  const takenRef = useRef<() => TakenLook[]>(() => []);
  const takenLooks = useCallback(() => takenRef.current(), []);
  // One Jarvis per office: the dialog stops offering it once there is one.
  const hasJarvisRef = useRef(false);
  const jarvisTaken = useCallback(() => hasJarvisRef.current, []);
  const { requestLaunch, launchDialog } = useLaunchDialog(takenLooks, jarvisTaken);

  const directoryEditor = useDirectoryEditor({
    directories,
    directoryRejection,
    directorySaved,
  });

  // The Settings surface renders one provider today; its checkbox binds to
  // the Claude row of the per-provider install-state map.
  const claudeHooksInstalled = hooksInstalled['claude'] === true;

  // Closing kills the session: every close goes through the confirmation.
  const [closingAgentId, setClosingAgentId] = useState<number | null>(null);
  const handleCloseAgent = useCallback((id: number) => setClosingAgentId(id), []);
  const confirmCloseAgent = useCallback(() => {
    if (closingAgentId !== null) transport.send({ type: 'closeAgent', id: closingAgentId });
    setClosingAgentId(null);
  }, [closingAgentId]);

  const describePermissionAgent = useCallback(
    (card: { id?: number; cwd?: string }) => agentLabel(getRegistry(), card.id, card.cwd),
    [],
  );
  const permissionCards = usePermissionCards(describePermissionAgent);

  const nameOfAgent = useCallback((id: number) => agentLabel(getRegistry(), id), []);
  const { requestHandOff, handOffTo, handOffDialog } = useHandOff({
    terminalAgentIds,
    nameOf: nameOfAgent,
  });
  const { requestAdopt, adoptDialog } = useAdopt(nameOfAgent);
  // Closing an ask anywhere ends its «Te toca» on the card and the visor: redraw.
  usePendingAsks();
  const agentViews = useAgentViews({
    getRegistry,
    agents,
    agentTools,
    subagentCharacters,
    subagentTools,
    permissions: permissionCards.cards,
    terminalAgentIds,
    agentStatuses,
  });
  kindRef.current = (id) => agentViews.find((v) => v.id === id)?.kind;
  takenRef.current = () => agentViews.map((v) => ({ name: v.name, palette: v.palette }));
  // Jarvis has no avatar: everything that shows agents (board, graph, lists,
  // tabs) gets the office without it; it lives in its bar and its visor.
  const jarvis = findJarvis(agentViews);
  hasJarvisRef.current = jarvis !== undefined;
  const officeViews = withoutJarvis(agentViews, jarvis);
  // Its voice: it speaks when a turn of its ends; Alt+J talks to it.
  useJarvisSpeech(jarvis);
  useTalkShortcut(officeReadOnly ? undefined : jarvis?.id);
  const { requestEdit, editDialog } = useEditAgent(agentViews);
  useNeedsYouSignals(agentViews);
  // A chat or terminal on screen is read ("Terminó" loses its dot) and its
  // plin is not news.
  const onScreen = terminalDrawer.isOpen
    ? [terminalDrawer.shownAgentId, terminalDrawer.pinnedId]
    : [];
  useReadMarks(agentViews, onScreen);
  useAgentsInView(onScreen);

  const { reveal: revealTerminal } = terminalDrawer;
  const handleClick = useCallback(
    (agentId: number) => {
      // If clicked agent is a sub-agent, focus the parent's terminal instead
      const os = getRegistry();
      const focusId = os.terminalOwnerOf(agentId);
      transport.send({ type: 'focusAgent', id: focusId });
      // focusAgent is a no-op server-side (there's no editor to raise a
      // panel in), so focus is resolved here: reveal the agent's tab. A
      // Teammate without a terminal of its own runs in its Lead's.
      const leadId = os.characters.get(focusId)?.leadAgentId;
      const terminalId =
        leadId !== undefined && !terminalAgentIds.includes(focusId) ? leadId : focusId;
      if (terminalAgentIds.includes(terminalId)) {
        revealTerminal(terminalId);
      } else if (terminalAvailable && !officeReadOnly) {
        // It runs outside the office (VS Code, a console): there is no
        // terminal here to show, so say so and offer to bring it in rather
        // than ignore the click.
        requestAdopt(focusId);
      }
    },
    [terminalAgentIds, revealTerminal, terminalAvailable, officeReadOnly, requestAdopt],
  );
  // Opening an agent from anywhere (Alt+N, Ctrl+K, the history).
  const openAgent = handleClick;
  useOfficeKeys(officeViews, openAgent, officeViews);
  const selectTab = terminalDrawer.select;
  // Jarvis's terminal is no tab: it shows only while you opened it (from its
  // conversation), and stays mounted so the bar can write to it.
  const jarvisId = jarvis?.id;
  jarvisIdRef.current = jarvisId;
  // A Jarvis just launched opens its terminal before the office knows it is
  // Jarvis (its identity comes right after): put that away, once.
  const autoOpened = terminalDrawer.lastOpened;
  const handledAutoOpen = useRef(-1);
  const { close: closeDrawer, showTab: showDrawerTab } = terminalDrawer;
  useEffect(() => {
    if (jarvisId === undefined || autoOpened?.agentId !== jarvisId) return;
    if (handledAutoOpen.current === autoOpened.seq) return;
    handledAutoOpen.current = autoOpened.seq;
    const other = terminalAgentIds.find((id) => id !== jarvisId);
    if (other !== undefined) showDrawerTab(other);
    closeDrawer();
  }, [jarvisId, autoOpened, closeDrawer, showDrawerTab, terminalAgentIds]);
  // Its tab shows only while its terminal is open on purpose («Ver la terminal»).
  const shownTabId = terminalDrawer.isOpen ? terminalDrawer.shownAgentId : null;
  const drawerTabIds = terminalAgentIds.filter((id) => id !== jarvisId || id === shownTabId);
  // The drawer's strip of tabs (see-through) lies over the office's edge.
  const stripOver = stripOverlap(
    terminalDock,
    terminalAvailable &&
      terminalAgentIds.length > 0 &&
      (drawerTabIds.length > 0 || !officeReadOnly),
  );
  const summonHome = jarvisHome(directories, officeViews);
  const summonJarvis =
    !officeReadOnly && terminalAvailable && summonHome
      ? () => requestLaunch(summonHome, true)
      : undefined;

  // First run: the welcome (checks, a folder, the first agent), then the tour.
  const onboarding = useOnboarding({
    ready: layoutReady && terminalAvailable && !officeReadOnly,
    agents,
    directories,
    terminalAgentIds,
    welcome: {
      claude: claudeStatus,
      consent: consentRequest,
      onConsentAnswered: dismissConsentRequest,
      directories,
      suggestions: directorySuggestions,
      saved: directorySaved,
      rejection: directoryRejection,
    },
  });

  // Card click when there is no terminal pane to switch (a watch-only
  // session): select the agent so its card stands out.
  const handleCardSelect = (agentId: number) => {
    transport.send({ type: 'focusAgent', id: agentId });
    getRegistry().selectAndFollow(agentId);
  };

  if (!layoutReady) {
    return <LoadingScreen />;
  }

  // What a card lets you do with an agent.
  // A read-only viewer only looks: the server would refuse every action.
  const agentActions: AgentActions = officeReadOnly
    ? { onSelect: handleClick }
    : {
        onSelect: handleClick,
        onAllow: permissionCards.allow,
        onDeny: (requestId) => permissionCards.deny(requestId),
        onAdopt: terminalAvailable ? requestAdopt : undefined,
        onHandOff: requestHandOff,
        onHandOffTo: handOffTo,
        onClose: handleCloseAgent,
        onEdit: requestEdit,
        onOpenTerminal: (id) => {
          showTerminalOf(id);
          handleClick(id);
        },
        onYourTurnDone: (turnId) => {
          markYourTurnDone(turnId);
          transport.send({ type: 'markYourTurnsDone', ids: [turnId] });
        },
      };

  // What Jarvis asks you about another agent's permission (above its box).
  const jarvisAsked = askedPermission(jarvis, agentViews);

  // What the left column holds besides the meetings.
  const closeSidePanel = () => setLeftPanel(null);
  const sidePanel =
    leftPanel === 'historial' ? (
      <HistoryPanel
        tab={historyTab}
        onTabChange={setHistoryTab}
        views={officeViews}
        onClose={closeSidePanel}
        onOpenAgent={openAgent}
      />
    ) : leftPanel === 'artifacts' ? (
      <ArtifactsPanel onClose={closeSidePanel} />
    ) : null;

  // The office: the left column (Historial, Artifacts) beside Núcleo, in
  // flow, so it never lies over the cards or Jarvis (asked 2026-11-06).
  const officeRegion = (
    <div
      // @container: the toolbar's usage meter shrinks with the office, not the window.
      className="@container relative overflow-hidden flex flex-col flex-1 min-w-0 min-h-0"
      style={officeRoom(stripOver)}
    >
      <div className="relative flex-1 min-h-0 flex">
        <SideDock panel={sidePanel} meetings={false} />
        <div className="relative flex-1 min-w-0">
          <div className="absolute inset-0">
            <NucleoView
              views={officeViews}
              actions={agentActions}
              jarvis={jarvis}
              onSummonJarvis={summonJarvis}
              asked={jarvisAsked}
            />
          </div>

          {/* The next meeting lives in Núcleo's own column. */}
          <OfficeTopRow bar={null} meetings={false} />
          <FocusBanner />
          {/* The desktop app's updates (nothing in a browser). */}
          <UpdateCorner views={agentViews} permissions={permissionCards.cards} />

          {officeReadOnly && (
            <div className="absolute mobile-safe-top left-1/2 -translate-x-1/2 z-10 text-sm text-text-muted pointer-events-none select-none whitespace-nowrap">
              Solo lectura
            </div>
          )}

          <ConnectionIndicator />
          {/* Claude Code's hooks failing to reach us: say so, offer to reinstall. */}
          <HookHealthNotice
            onReinstall={
              officeReadOnly || !('claude' in hooksInstalled)
                ? undefined
                : () =>
                    transport.send({ type: 'setHooksEnabled', providerId: 'claude', enabled: true })
            }
          />
        </div>

        {/* A read-only office gets no toolbar: the server would refuse it all. */}
        {!officeReadOnly && (
          <BottomToolbar
            isSettingsOpen={isSettingsOpen}
            onToggleSettings={() => setIsSettingsOpen((v) => !v)}
            isHistoryOpen={leftPanel === 'historial'}
            onToggleHistory={() => toggleLeftPanel('historial')}
            isArtifactsOpen={leftPanel === 'artifacts'}
            onToggleArtifacts={() => toggleLeftPanel('artifacts')}
            launchSignal={launchSignal}
            directories={directories}
            onAddDirectory={directoryEditor.add}
            onEditDirectory={directoryEditor.edit}
            terminalAvailable={terminalAvailable}
            terminalUnavailableReason={terminalUnavailableReason}
            onLaunch={requestLaunch}
          />
        )}
      </div>
    </div>
  );

  return (
    <AgentsContext.Provider value={agentViews}>
      {/* The office flexes beside the terminal panel, docked on the chosen edge. */}
      <div
        className="w-full h-full relative overflow-hidden flex flex-col"
        // The hour's backdrop behind everything, so the card bar and the
        // terminal panel sit on the same paper as Núcleo.
        style={{ background: `var(${dayTint})` }}
      >
        <div className={`flex-1 min-h-0 flex ${DOCK_DIRECTION[terminalDock]}`}>
          {officeRegion}
          {/* A terminal (the server has a working PTY, tokened page): the panel
            with its tabs. Otherwise (watch-only) the card bar stands alone. */}
          {terminalAvailable ? (
            <TerminalDrawer
              agentIds={terminalAgentIds}
              onNewAgent={officeReadOnly ? undefined : () => setLaunchSignal((n) => n + 1)}
              tabIds={drawerTabIds}
              shownAgentId={terminalDrawer.shownAgentId}
              onSelectAgent={selectTab}
              onCloseAgent={handleCloseAgent}
              isOpen={terminalDrawer.isOpen}
              onClosePanel={terminalDrawer.close}
              dock={terminalDock}
              style={drawerPull(stripOver)}
              sizePx={terminalDrawer.sizePx}
              onResizeStart={terminalDrawer.onResizeStart}
              statusFor={terminalDrawer.statusFor}
              onStatusChange={terminalDrawer.onStatusChange}
              viewFor={(id) => agentViews.find((v) => v.id === id)}
              actions={agentActions}
              pinnedId={terminalDrawer.pinnedId}
              onTogglePin={terminalDrawer.togglePin}
            />
          ) : (
            <AgentCardBar
              agentIds={agents}
              onNewAgent={officeReadOnly ? undefined : () => setLaunchSignal((n) => n + 1)}
              focusedAgentId={focusedAgentId}
              labelFor={(id) => agentViews.find((v) => v.id === id)?.name}
              statusFor={terminalDrawer.statusFor}
              onSelect={handleCardSelect}
              onClose={handleCloseAgent}
            />
          )}
        </div>

        {launchDialog}
        {handOffDialog}
        {adoptDialog}
        {editDialog}
        <LaunchFailedNotice />
        {!officeReadOnly && (
          <>
            <CommandPalette
              open={isPaletteOpen}
              onClose={() => setIsPaletteOpen(false)}
              views={officeViews}
              onOpenAgent={openAgent}
              onNewAgent={() => setLaunchSignal((n) => n + 1)}
              onOpenHistory={() => openHistory('dia')}
              onOpenSettings={() => setIsSettingsOpen(true)}
              onBroadcast={() => setIsBroadcastOpen(true)}
              onToggleFocus={() => (isFocused() ? endFocus() : startFocus())}
              onOpenPrs={() => openHistory('prs')}
            />
            <BroadcastDialog
              open={isBroadcastOpen}
              onClose={() => setIsBroadcastOpen(false)}
              views={officeViews}
            />
          </>
        )}
        <CloseAgentConfirm
          agentLabel={closingAgentId === null ? null : agentLabel(getRegistry(), closingAgentId)}
          onConfirm={confirmCloseAgent}
          onCancel={() => setClosingAgentId(null)}
        />

        {/* Rendered at the composition root, not inside a launch surface: the
          drawer that opens it lives in BottomToolbar on desktop and
          MobileAgentBar on mobile, and both close as soon as it appears. */}
        <DirectoryModal
          isOpen={directoryEditor.modal.open}
          editing={directoryEditor.modal.editing}
          error={directoryEditor.error}
          suggestions={directorySuggestions}
          onSubmit={directoryEditor.submit}
          onDelete={directoryEditor.remove}
          onClose={directoryEditor.close}
        />

        {onboarding.element}
        {isShuttingDown && <ShutdownScreen />}

        <SettingsModal
          isOpen={isSettingsOpen}
          onClose={() => setIsSettingsOpen(false)}
          terminalDock={terminalAvailable ? terminalDock : undefined}
          onTerminalDockChange={setTerminalDock}
          onShutdown={
            terminalAvailable
              ? () => {
                  transport.send({ type: 'shutdownOffice' });
                  setIsSettingsOpen(false);
                  setIsShuttingDown(true);
                }
              : undefined
          }
          onShowGuide={() => {
            setIsSettingsOpen(false);
            onboarding.showTour();
          }}
          watchAllSessions={watchAllSessions}
          onToggleWatchAllSessions={() => {
            const newVal = !watchAllSessions;
            setWatchAllSessions(newVal);
            transport.send({ type: 'setWatchAllSessions', enabled: newVal });
          }}
          hooksInstalled={claudeHooksInstalled}
          onToggleHooksEnabled={() => {
            // Toggle the DISPLAYED state (actual install), not the preference: when the two disagree — preference on,
            // nothing installed while consent is pending — toggling the preference would turn hooks OFF for a user
            // asking for ON. No optimistic local update either; both backends answer with the truthful hooksStatus this
            // checkbox renders, so it lands correct instead of flickering when an install fails. The providerId is
            // ECHOED from that row (never originated here), so nothing sends until the row has arrived.
            const [rowProviderId] =
              Object.entries(hooksInstalled).find(([id]) => id === 'claude') ?? [];
            if (rowProviderId !== undefined) {
              transport.send({
                type: 'setHooksEnabled',
                providerId: rowProviderId,
                enabled: !claudeHooksInstalled,
              });
            }
          }}
          bypassPermissions={bypassPermissions}
          onToggleBypassPermissions={() => {
            const newVal = !bypassPermissions;
            setBypassPermissions(newVal);
            transport.send({ type: 'setBypassPermissions', enabled: newVal });
          }}
          showHostDirectories={showHostDirectories}
          onToggleShowHostDirectories={() => {
            const newVal = !showHostDirectories;
            setShowHostDirectories(newVal);
            transport.send({ type: 'setShowHostDirectories', enabled: newVal });
          }}
        />
      </div>
    </AgentsContext.Provider>
  );
}

export default App;
