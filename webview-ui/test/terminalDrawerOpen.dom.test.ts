// @vitest-environment jsdom
/**
 * A new agent's terminal does not open by itself (2026-12-09): an agent
 * launched by Jarvis (lanzar_agente), from the launch dialog or re-announced
 * after a reload only adds its tab; the panel opens when asked for.
 */
import './browserTicks.ts';

import assert from 'node:assert/strict';

import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, it } from 'vitest';

import type { AgentRegistry } from '../src/agents/agentRegistry.ts';
import {
  type TerminalDrawerController,
  useTerminalDrawer,
} from '../src/hooks/useTerminalDrawer.ts';

const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
env.IS_REACT_ACT_ENVIRONMENT = true;

const registry = { selectAndFollow: () => {} } as unknown as AgentRegistry;

let host: HTMLDivElement;
let root: Root;
let drawer: TerminalDrawerController;

function Probe({ ids, seen }: { ids: number[]; seen: (d: TerminalDrawerController) => void }) {
  seen(
    useTerminalDrawer({
      terminalAgentIds: ids,
      getRegistry: () => registry,
      kindOf: () => undefined,
      dock: 'right',
    }),
  );
  return null;
}

const keep = (d: TerminalDrawerController) => {
  drawer = d;
};
const render = (ids: number[]) => act(() => root.render(createElement(Probe, { ids, seen: keep })));

beforeEach(() => {
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe('the terminal panel', () => {
  it('stays closed when terminals are there at load (a reload)', () => {
    render([1, 2]);
    assert.equal(drawer.isOpen, false);
  });

  it('stays closed when a new agent starts', () => {
    render([1]);
    render([1, 2]);
    assert.equal(drawer.isOpen, false);
  });

  it('opens on the agent asked for', () => {
    render([1, 2]);
    act(() => drawer.reveal(2));
    assert.equal(drawer.isOpen, true);
    assert.equal(drawer.shownAgentId, 2);
    // Another agent starting meanwhile does not take its place.
    render([1, 2, 3]);
    assert.equal(drawer.shownAgentId, 2);
  });
});
