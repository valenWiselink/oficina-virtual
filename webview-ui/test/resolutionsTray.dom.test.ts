// @vitest-environment jsdom
/**
 * «Lo tomé así» (restored with the new screen, 2026-12-08): how Jarvis took
 * several asks answered in one sentence, above his box, each with «Deshacer»
 * until it applies.
 */
import './browserTicks.ts';

import assert from 'node:assert/strict';

import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, it, vi } from 'vitest';

type Listener = (msg: Record<string, unknown>) => void;
const listeners: Listener[] = [];
const sent: unknown[] = [];
vi.mock('../src/transport/index.js', () => ({
  transport: {
    onMessage: (l: Listener) => listeners.push(l),
    send: (msg: unknown) => sent.push(msg),
    onStateChange: () => () => {},
    state: 'open',
  },
}));

const { ResolutionsTray } = await import('../src/screen/ResolutionsTray.tsx');

const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
env.IS_REACT_ACT_ENVIRONMENT = true;

const emit = (msg: Record<string, unknown>) => act(() => listeners.forEach((l) => l(msg)));

let root: Root;
let host: HTMLElement;
beforeEach(() => {
  sent.length = 0;
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  act(() => root.render(createElement(ResolutionsTray)));
});
afterEach(() => {
  emit({ type: 'askResolutions', items: [] });
  act(() => root.unmount());
  host.remove();
});

describe('ResolutionsTray', () => {
  it('shows nothing until Jarvis resolves something', () => {
    assert.equal(host.textContent, '');
  });

  it('lists each resolution with «Deshacer», which tells the office', () => {
    emit({
      type: 'askResolutions',
      items: [
        {
          key: 'k1',
          id: 'p12',
          text: 'revisar el login',
          label: 'Hecho',
          hold: false,
          applyAt: Date.now() + 8000,
        },
      ],
    });
    assert.match(host.textContent ?? '', /Lo tomé así/);
    assert.match(host.textContent ?? '', /p12.*revisar el login.*Hecho · en \d+ s/);
    const undo = [...host.querySelectorAll('button')].find((b) => b.textContent === 'Deshacer');
    assert.ok(undo);
    act(() => undo.click());
    assert.deepEqual(sent, [{ type: 'undoAskResolution', key: 'k1' }]);
  });
});
