// @vitest-environment jsdom
/**
 * The chat's rows in the reading column (design «Lectura», 2026-12-09):
 * your message carries «le llegó» only at the end of a run, an answer has no
 * bubble, and an agent line's name opens that agent's chat.
 */
import './browserTicks.ts';

import assert from 'node:assert/strict';

import { act, createElement, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, it, vi } from 'vitest';

vi.mock('../src/prs/prStatusStore.ts', () => ({ usePrStatuses: () => new Map() }));

const { AgentLine, AgentMessage, ThreadLine, UserBubble } =
  await import('../src/chat/ChatRowViews.tsx');
const { AgentsContext } = await import('../src/views/agentsContext.ts');

import type { AgentActions } from '../src/views/agentActions.ts';
import type { AgentView } from '../src/views/agentViews.ts';

const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
env.IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const pase = {
  id: 7,
  name: 'Pase',
  kind: 'work',
  statusText: 'En junta',
  palette: 0,
  hueShift: 0,
  tasks: [],
} as unknown as AgentView;

const selected: number[] = [];
const actions = { onSelect: (id: number) => selected.push(id) } as AgentActions;

const render = (node: ReactNode) =>
  act(() => root.render(createElement(AgentsContext.Provider, { value: [pase] }, node)));

describe('chat rows', () => {
  it('your message shows «le llegó» only when it ends the run', () => {
    const item = { id: 'u1', role: 'user' as const, text: 'hacelo vos', at: Date.now() };
    render(createElement(UserBubble, { item, meta: false, gap: 'none' }));
    assert.ok(!host.textContent?.includes('le llegó'));
    render(createElement(UserBubble, { item, meta: true, gap: 'none' }));
    assert.ok(host.textContent?.includes('le llegó'));
    assert.ok(host.textContent?.includes('hacelo vos'));
  });

  it('an answer is plain text under the name, without a bubble', () => {
    const item = { id: 'a1', role: 'assistant' as const, text: 'Hecho, señor.', at: 0 };
    render(
      createElement(AgentMessage, {
        item,
        speaker: { jarvis: true, color: 'currentColor' },
        agentId: 1,
        author: 'Jarvis',
        gap: 'none',
      }),
    );
    const article = host.querySelector('article');
    assert.ok(article);
    assert.ok(article.textContent?.startsWith('Jarvis'));
    assert.equal(host.querySelector('[class*="border"]'), null);
    assert.ok(host.querySelector('span[style*="radial-gradient"]'), 'Jarvis sphere');
  });

  it('an agent line names the agent as a link to its chat', () => {
    render(
      createElement(AgentLine, {
        event: { verb: 'Le pasó a', nick: 'pase', then: { verb: 'lo de', nick: 'Vidriera' } },
        actions,
        gap: 'none',
      }),
    );
    const buttons = [...host.querySelectorAll('button')];
    assert.deepEqual(
      buttons.map((b) => b.textContent),
      ['Pase'],
    );
    assert.ok(host.textContent?.includes('Vidriera'));
    act(() => buttons[0].click());
    assert.deepEqual(selected, [7]);
  });

  it('an opened agent is a pill with its state and «Ver su chat»', () => {
    render(createElement(ThreadLine, { nick: 'Pase', actions, gap: 'none' }));
    assert.ok(host.textContent?.includes('Abrió a Pase'));
    assert.ok(host.textContent?.includes('En junta'));
    const button = [...host.querySelectorAll('button')].find(
      (b) => b.textContent === 'Ver su chat',
    );
    assert.ok(button);
  });
});
