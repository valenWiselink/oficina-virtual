/**
 * Browser runtime mock for Vite dev (UI prototyping without a server): it
 * plays the end of the server's handshake, so the page leaves the loading
 * screen. Screenshots dispatch the rest of the state themselves.
 *
 * Only imported in browser dev runtime; tree-shaken from the built app.
 */

/** Kept as a step so main.tsx stays the same shape (nothing to load now). */
export async function initBrowserMock(): Promise<void> {}

/**
 * Call inside a useEffect in App.tsx, after the window message listener in
 * useExtensionMessages has been registered.
 */
export function dispatchMockMessages(): void {
  const dispatch = (data: unknown) => window.dispatchEvent(new MessageEvent('message', { data }));
  dispatch({ type: 'settingsLoaded', soundEnabled: false });
  dispatch({
    type: 'existingAgents',
    agents: [],
    agentMeta: {},
    directoryNames: {},
    externalAgents: {},
  });
  dispatch({ type: 'officeReady' });
  console.log('[BrowserMock] Messages dispatched');
}
