import './index.css';
// Bundled by Vite into the SPA's own CSS — the standalone server must serve
// every asset itself (no CDN).
import '@xterm/xterm/css/xterm.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import App from './App.tsx';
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
      <App />
    </StrictMode>,
  );
}

main().catch(console.error);
