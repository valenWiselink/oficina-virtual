// @vitest-environment jsdom
/**
 * Jarvis's compact chat (2026-12-11): the page knows it is the compact one by
 * `?vista=compacta`; the office's button and the window's own bar talk to the
 * desktop app through `oficinaDesktop.compact`; and what one window saves
 * (theme, the chat's filter and letter, Jarvis muted) or says (he is speaking,
 * «callar») reaches the other.
 */
import './browserTicks.ts';

import assert from 'node:assert/strict';

import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, it, vi } from 'vitest';

vi.mock('../src/transport/index.js', () => ({
  transport: {
    onMessage: () => () => {},
    send: () => {},
    onStateChange: () => () => {},
    state: 'open',
  },
}));

type Calls = Record<string, unknown[][]>;
const calls: Calls = {};
let changed: ((s: { onTop: boolean; shortcut?: string }) => void) | undefined;
const record =
  (name: string) =>
  (...args: unknown[]) => {
    (calls[name] ??= []).push(args);
  };
(window as unknown as { oficinaDesktop: unknown }).oficinaDesktop = {
  compact: {
    open: record('open'),
    close: record('close'),
    collapse: record('collapse'),
    expand: record('expand'),
    showOffice: record('showOffice'),
    setOnTop: record('setOnTop'),
    state: () => Promise.resolve({ onTop: true, shortcut: 'Control+Alt+J' }),
    onChange: (l: typeof changed) => {
      changed = l;
      return () => {};
    },
    onFocus: () => () => {},
    report: record('report'),
  },
};

const { isCompactView } = await import('../src/compact/compactBridge.ts');
const { CompactButton } = await import('../src/compact/CompactButton.tsx');
const { CompactTitleBar } = await import('../src/compact/CompactTitleBar.tsx');
const { useChatFilter } = await import('../src/chat/chatFilter.ts');
const { useChatFontSize } = await import('../src/chat/chatFont.ts');
const { useAppTheme } = await import('../src/effects/appTheme.ts');
const { useJarvisVoice } = await import('../src/jarvis/jarvisVoice.ts');
const { useOfficeRequests } = await import('../src/compact/officeRequests.ts');

const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
env.IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  for (const k of Object.keys(calls)) delete calls[k];
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});
const render = async (el: ReturnType<typeof createElement>) => {
  await act(async () => root.render(el));
};
const button = (label: string) => {
  const b = host.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
  assert.ok(b, `no «${label}»`);
  return b;
};

/** What the other window saved, as this one hears it. */
const savedElsewhere = (key: string, value: string) =>
  act(() => {
    localStorage.setItem(key, value);
    window.dispatchEvent(new StorageEvent('storage', { key, newValue: value }));
  });

describe('the compact chat', () => {
  it('is the page opened with ?vista=compacta', () => {
    assert.equal(isCompactView('?token=abc&vista=compacta'), true);
    assert.equal(isCompactView('?token=abc'), false);
    assert.equal(isCompactView('?vista=otra'), false);
  });

  it("the office opens it from Jarvis's bar, with the shortcut in its help", async () => {
    await render(createElement(CompactButton));
    const b = host.querySelector<HTMLButtonElement>('button[aria-label^="Chat compacto"]');
    assert.ok(b);
    assert.match(b.title, /Ctrl\+Alt\+J/);
    act(() => b.click());
    assert.equal(calls.open?.length, 1);
  });

  it('its bar keeps it on top or not, folds it, brings the office and closes it', async () => {
    const bridge = (window as unknown as { oficinaDesktop: { compact: never } }).oficinaDesktop
      .compact;
    await render(createElement(CompactTitleBar, { bridge, mood: 'idle', line: 'Te escribe' }));
    const pin = button('Siempre encima de las otras ventanas');
    assert.equal(pin.getAttribute('aria-pressed'), 'true');
    act(() => pin.click());
    assert.deepEqual(calls.setOnTop, [[false]]);
    act(() => changed?.({ onTop: false, shortcut: 'Control+Alt+J' }));
    assert.equal(pin.getAttribute('aria-pressed'), 'false');
    act(() => button('Achicar a un botón').click());
    act(() => button('Abrir la oficina').click());
    act(() => button('Cerrar el chat').click());
    assert.equal(calls.collapse?.length, 1);
    assert.equal(calls.showOffice?.length, 1);
    assert.equal(calls.close?.length, 1);
    assert.match(button('Cerrar el chat').title, /Ctrl\+Alt\+J lo vuelve a abrir/);
    assert.match(host.textContent ?? '', /Jarvis.*Te escribe/);
  });

  it('what the other window saves shows here too', async () => {
    let seen: unknown[] = [];
    function Probe() {
      seen = [useChatFilter(), useChatFontSize(), useAppTheme(), useJarvisVoice().muted];
      return null;
    }
    await render(createElement(Probe));
    assert.deepEqual(seen, ['todo', 14, 'light', false]);
    savedElsewhere('oficina.chatFiltro', 'mensajes');
    savedElsewhere('oficina.chatLetra', '16');
    savedElsewhere('oficina.tema', 'dark');
    savedElsewhere('oficina.jarvis.mudo', 'si');
    assert.deepEqual(seen, ['mensajes', 16, 'dark', true]);
    assert.equal(document.documentElement.dataset.theme, 'dark');
  });

  it('while the other window says his answer, his ring turns here; «callar» ends it', async () => {
    let speaking: unknown;
    function Probe() {
      speaking = useJarvisVoice().speaking;
      return null;
    }
    await render(createElement(Probe));
    const other = new BroadcastChannel('oficina.jarvis.voz');
    other.postMessage({ type: 'hablando', speaking: { key: 'r1', text: 'Hecho, señor.' } });
    await act(() => new Promise((r) => setTimeout(r, 30)));
    assert.deepEqual(speaking, { key: 'r1', text: 'Hecho, señor.' });
    other.postMessage({ type: 'callar' });
    await act(() => new Promise((r) => setTimeout(r, 30)));
    assert.equal(speaking, undefined);
    other.close();
  });

  it('asks the office to open an agent or his terminal', async () => {
    const asked: string[] = [];
    function Office() {
      useOfficeRequests(
        (id) => asked.push(`abrir ${id}`),
        (id) => asked.push(`terminal ${id}`),
      );
      return null;
    }
    await render(createElement(Office));
    // The compact chat is another page: its own channel object.
    const compact = new BroadcastChannel('oficina.ventanas');
    compact.postMessage({ type: 'terminal', id: 1 });
    compact.postMessage({ type: 'abrir', id: 4 });
    compact.postMessage({ type: 'abrir' });
    await act(() => new Promise((r) => setTimeout(r, 30)));
    assert.deepEqual(asked, ['terminal 1', 'abrir 4']);
    compact.close();
  });
});
