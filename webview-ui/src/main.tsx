import './index.css';
// Bundled by Vite into the SPA's own CSS — the standalone server must serve
// every asset itself (no CDN).
import '@xterm/xterm/css/xterm.css';
// The UI font, bundled too (it works offline): only the weights the design uses.
import '@fontsource/geist/400.css';
import '@fontsource/geist/500.css';
import '@fontsource/geist/600.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import App from './App.tsx';
import { CompactApp } from './compact/CompactApp.js';
import { compactView } from './compact/compactBridge.js';
import { initAppTheme } from './effects/appTheme.js';
import { isBrowserRuntime } from './runtime';
import { forgetGoneKeys } from './storageCleanup.js';

async function main() {
  initAppTheme();
  forgetGoneKeys();
  // browserMock is for Vite dev mode only (UI prototyping without a server).
  if (isBrowserRuntime && import.meta.env.DEV) {
    const { initBrowserMock } = await import('./browserMock.js');
    await initBrowserMock();
  }
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      {/* The desktop app's compact chat with Jarvis, or the whole office. */}
      {compactView ? <CompactApp /> : <App />}
    </StrictMode>,
  );
}

main().catch(console.error);
