// @vitest-environment jsdom
/**
 * Jarvis's bar and his «Te toca» (design «Lectura», 2026-12-09): the filter
 * «Todo / Sólo mensajes», «N te toca» that opens «Hilos» on them, «Más» with
 * Editar and Cerrar, and the newest «Te toca» right above the box.
 */
import './browserTicks.ts';

import assert from 'node:assert/strict';

import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, it, vi } from 'vitest';

type Listener = (msg: Record<string, unknown>) => void;
const listeners: Listener[] = [];
vi.mock('../src/transport/index.js', () => ({
  transport: {
    onMessage: (l: Listener) => {
      listeners.push(l);
      return () => {};
    },
    send: () => {},
    onStateChange: () => () => {},
    state: 'open',
  },
}));

const { OfficeScreen } = await import('../src/screen/OfficeScreen.tsx');
const { setChatFilter } = await import('../src/chat/chatFilter.ts');

const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
env.IS_REACT_ACT_ENVIRONMENT = true;

const emit = (msg: Record<string, unknown>) => act(() => listeners.forEach((l) => l(msg)));

const jarvis = {
  id: 1,
  name: 'Jarvis',
  key: 'Jarvis',
  palette: 0,
  hueShift: 0,
  kind: 'idle',
  statusText: '',
  canSetRun: true,
  supervisedBy: [],
  supervisorNames: [],
  teamSize: 0,
  subagents: [],
  hasTerminal: true,
  tasks: [],
  supervision: { kind: 'all' },
};

let root: Root;
let host: HTMLElement;
const edited: number[] = [];

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => 1280);
  edited.length = 0;
  setChatFilter('todo');
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  act(() =>
    root.render(
      createElement(OfficeScreen, {
        views: [],
        actions: {
          onSelect: () => {},
          onEdit: (id: number) => edited.push(id),
          onClose: () => {},
          onOpenTerminal: () => {},
        },
        jarvis: jarvis as never,
        tab: 'hilos',
        onTab: () => {},
        history: null,
        artifacts: null,
      }),
    ),
  );
});

afterEach(() => {
  emit({ type: 'pendingAsks', open: [], closed: [] });
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const button = (text: string | RegExp) =>
  [...host.querySelectorAll('button')].find((b) =>
    typeof text === 'string' ? b.textContent === text : text.test(b.textContent ?? ''),
  );

function twoAsks() {
  const now = Date.now();
  emit({
    type: 'pendingAsks',
    open: [
      { id: 'P-1', from: 'Jarvis', text: 'Crear la credencial en Amazon', at: now - 60_000 * 30 },
      { id: 'P-2', from: 'Jarvis', text: 'Aprobar el pase de SES', at: now - 60_000 * 2 },
    ],
    closed: [],
  });
}

describe('the bar', () => {
  it('switches between everything and only the messages', () => {
    const todo = button('Todo');
    const mensajes = button('Sólo mensajes');
    assert.ok(todo && mensajes);
    assert.equal(todo.getAttribute('aria-pressed'), 'true');
    act(() => mensajes.click());
    assert.equal(mensajes.getAttribute('aria-pressed'), 'true');
    assert.equal(todo.getAttribute('aria-pressed'), 'false');
  });

  it('says nothing waits when nothing does', () => {
    assert.equal(button(/te toca/), undefined);
  });

  it('«Más» opens Editar and Cerrar a Jarvis, and Escape closes it', () => {
    const more = host.querySelector<HTMLButtonElement>('button[aria-label^="Más"]');
    assert.ok(more);
    act(() => more.click());
    assert.equal(more.getAttribute('aria-expanded'), 'true');
    assert.ok(button('Cerrar a Jarvis'));
    act(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })));
    assert.equal(button('Cerrar a Jarvis'), undefined);
    assert.equal(document.activeElement, more);
    act(() => more.click());
    act(() => button('Editar')?.click());
    assert.deepEqual(edited, [1]);
    assert.equal(button('Editar'), undefined);
  });
});

describe('«Te toca»', () => {
  it('counts what waits and shows the newest above the box', () => {
    twoAsks();
    assert.ok(button(/[^0-9]2 te tocan$/));
    const row = host.querySelector('section[aria-label="Jarvis"] section[aria-label="Te toca"]');
    assert.ok(row, 'the row is in the chat');
    assert.match(row.textContent ?? '', /Aprobar el pase de SES/);
    assert.doesNotMatch(row.textContent ?? '', /Amazon/);
    assert.match(row.textContent ?? '', /y 1 más/);
    assert.match(row.textContent ?? '', /Hecho/);
  });

  it('«N te tocan» takes the focus to the first in «Hilos»', () => {
    twoAsks();
    act(() => button(/te tocan/)?.click());
    const list = host.querySelector('aside[aria-label="Hilos"] [data-te-toca]');
    assert.ok(list);
    assert.equal(document.activeElement, list.querySelector('li'));
  });
});
