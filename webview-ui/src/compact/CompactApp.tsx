import { useCallback, useEffect, useState } from 'react';

import { AgentRegistry } from '../agents/agentRegistry.js';
import { ConnectionIndicator } from '../components/ConnectionIndicator.js';
import { LoadingScreen } from '../components/LoadingScreen.js';
import { TerminalPane } from '../components/TerminalPane.js';
import { useAppTheme } from '../effects/appTheme.js';
import { useExtensionMessages } from '../hooks/useExtensionMessages.js';
import { markYourTurnDone } from '../identity/yourTurnStore.js';
import { JarvisChat } from '../jarvis/JarvisChat.js';
import { useJarvisChatState } from '../jarvis/jarvisChatState.js';
import { askedPermission, findJarvis, jarvisLine } from '../jarvis/jarvisRules.js';
import { useTalkShortcut } from '../jarvis/talk.js';
import { useWaitingAsks } from '../jarvis/useWaitingAsks.js';
import { usePendingAsks } from '../pendingAsks/pendingAsksStore.js';
import { agentLabel } from '../permissions/agentLabel.js';
import { usePermissionCards } from '../permissions/usePermissionCards.js';
import { ResolutionsTray } from '../screen/ResolutionsTray.js';
import { transport } from '../transport/index.js';
import type { AgentActions } from '../views/agentActions.js';
import { AgentsContext } from '../views/agentsContext.js';
import { useAgentViews } from '../views/useAgentViews.js';
import { compactBridge } from './compactBridge.js';
import { CompactTitleBar } from './CompactTitleBar.js';
import { askOffice } from './officeRequests.js';

const registry = new AgentRegistry();
const getRegistry = (): AgentRegistry => registry;
const bridge = compactBridge();

/** The app opened it, or the shortcut: the box is where you write. */
function useFocusSignal(): number {
  const [signal, setSignal] = useState(0);
  useEffect(() => bridge?.onFocus(() => setSignal((n) => n + 1)), []);
  return signal;
}

/**
 * Jarvis's compact chat (`?vista=compacta`, desktop/compactChat.ts): only his
 * chat — messages, the box with the microphone and pasted images, what he
 * asks of you and how many «Te toca» wait — in a small window above the other
 * apps. The same office and conversation as the big window; that one keeps
 * the sounds, the Windows notices and his voice.
 */
export function CompactApp() {
  const {
    agents,
    agentTools,
    agentStatuses,
    subagentTools,
    subagentCharacters,
    layoutReady,
    officeReadOnly,
    terminalAgentIds,
  } = useExtensionMessages(getRegistry);
  const describe = useCallback(
    (card: { id?: number; cwd?: string }) => agentLabel(getRegistry(), card.id, card.cwd),
    [],
  );
  const permissionCards = usePermissionCards(describe);
  usePendingAsks();
  const views = useAgentViews({
    getRegistry,
    agents,
    agentTools,
    subagentCharacters,
    subagentTools,
    permissions: permissionCards.cards,
    terminalAgentIds,
    agentStatuses,
  });
  const jarvis = findJarvis(views);
  const state = useJarvisChatState(jarvis, true);
  const waiting = useWaitingAsks().length;
  const theme = useAppTheme();
  const focusSignal = useFocusSignal();
  useTalkShortcut(officeReadOnly ? undefined : jarvis?.id);

  // The round button shows how many wait, his mood and the theme.
  useEffect(() => {
    bridge?.report({ waiting, mood: state.mood, dark: theme === 'dark' });
  }, [waiting, state.mood, theme]);
  useEffect(() => {
    document.title = 'Jarvis';
  }, []);

  if (!layoutReady) return <LoadingScreen />;

  // Another agent («Ver su chat» in his lines) and his terminal (a question
  // with options is answered there) open in the office's big window.
  const showOffice = () => bridge?.showOffice();
  const openInOffice = (id: number) => {
    askOffice({ type: 'abrir', id });
    showOffice();
  };
  const actions: AgentActions = officeReadOnly
    ? { onSelect: openInOffice }
    : {
        onSelect: openInOffice,
        onOpenTerminal: (id) => {
          askOffice({ type: 'terminal', id });
          showOffice();
        },
        onAllow: permissionCards.allow,
        onDeny: (requestId) => permissionCards.deny(requestId),
        onYourTurnDone: (turnId) => {
          markYourTurnDone(turnId);
          transport.send({ type: 'markYourTurnsDone', ids: [turnId] });
        },
      };
  // What he writes goes through his terminal, so this page keeps it mounted,
  // hidden (a hidden pane never resizes the PTY: TerminalPane's fit).
  const terminal = jarvis && terminalAgentIds.includes(jarvis.id) ? jarvis.id : undefined;

  return (
    <AgentsContext.Provider value={views}>
      <div className="w-full h-full relative overflow-hidden flex flex-col bg-bg">
        <CompactTitleBar
          bridge={bridge}
          mood={state.mood}
          line={jarvis ? jarvisLine(jarvis) : 'No está en la oficina.'}
        />
        <section aria-label="Jarvis" className="relative flex-1 min-h-0 flex flex-col">
          <JarvisChat
            jarvis={jarvis}
            actions={actions}
            state={state}
            composerFocus={focusSignal}
            asked={askedPermission(jarvis, views)}
            permissionsOnly
            bare
            onShowAsks={bridge ? showOffice : undefined}
            aboveBox={<ResolutionsTray />}
          />
        </section>
        {terminal !== undefined && (
          <div className="hidden" aria-hidden="true">
            <TerminalPane agentId={terminal} isActive={false} autoFocus={false} />
          </div>
        )}
        <ConnectionIndicator />
      </div>
    </AgentsContext.Provider>
  );
}
