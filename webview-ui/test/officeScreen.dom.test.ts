// @vitest-environment jsdom
/**
 * The office screen (stage 4 of the redesign, 2026-12-08), rendered whole:
 * Jarvis's chat and the threads panel by state. As Núcleo did since #42 and
 * 2026-11-20, it lists only the agents that run in the office; the sessions
 * outside that still work or wait there peek in folded, as «Otras sesiones»,
 * and never say «te necesita» (2026-11-28). Narrow (a phone), the panel opens
 * with «Hilos · N» and the permissions move into the chat.
 */
import './browserTicks.ts';

import assert from 'node:assert/strict';

import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, it, vi } from 'vitest';

import { OfficeScreen } from '../src/screen/OfficeScreen.tsx';
import type { AgentView } from '../src/views/agentViews.ts';
import { outsideNeverNeeds } from '../src/views/outsideWaits.ts';

const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
env.IS_REACT_ACT_ENVIRONMENT = true;

function agent(id: number, name: string, extra: Partial<AgentView> = {}): AgentView {
  return {
    id,
    name,
    key: name,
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
    ...extra,
  } as AgentView;
}

const permission = (id: number, requestId: string) => ({
  type: 'permissionPending' as const,
  requestId,
  id,
  toolName: 'Bash',
  toolInput: { command: 'npm run build' },
  createdAt: 0,
});

const jarvis = agent(1, 'Jarvis', { supervision: { kind: 'all' } } as Partial<AgentView>);
/** Runs in an office terminal, at work. */
const penta = agent(2, 'penta', { kind: 'work', statusText: 'Editando app.ts' });
/** An office agent holding a permission. */
const cobros = agent(7, 'cobros', {
  kind: 'needs',
  statusText: 'Espera permiso',
  permission: permission(7, 'r7'),
});
/** Finished today, and one with nothing to do. */
const docs = agent(8, 'docs', { kind: 'done', statusText: 'Terminó', lastRecordAt: Date.now() });
const quieto = agent(9, 'quieto', { kind: 'idle', statusText: 'Sin tarea' });
/** The desktop app's conversation: it finished. */
const desktop = agent(3, '¿Qué me estás queriendo decir?', {
  kind: 'done',
  statusText: 'Terminó',
  canSetRun: false,
  hasTerminal: false,
});
/** A VS Code session at work. */
const vscode = agent(4, 'webapp-vscode', {
  kind: 'work',
  statusText: 'Leyendo',
  canSetRun: false,
  hasTerminal: false,
});
/** A desktop-app session that waits on Jarvis: stopped, not shown. */
const attended = agent(6, 'Programas para ver fotos Nikon', {
  kind: 'work',
  statusText: 'Lo atiende Jarvis',
  canSetRun: false,
  hasTerminal: false,
  askingSupervisor: { id: 1, name: 'Jarvis' },
});
/** A VS Code session holding a permission: answered in VS Code, not here. */
const asking = outsideNeverNeeds(
  agent(5, 'permiso-vscode', {
    kind: 'needs',
    statusText: 'Espera permiso',
    canSetRun: false,
    hasTerminal: false,
    permission: permission(5, 'r5'),
  }),
);

let root: Root;
let host: HTMLElement;
const selected: number[] = [];
let width = 1280;

function render() {
  act(() => {
    root.render(
      createElement(OfficeScreen, {
        // What App hands it: the office without Jarvis, outsiders included.
        views: [penta, cobros, docs, quieto, desktop, vscode, asking, attended],
        actions: {
          onSelect: (id: number) => selected.push(id),
          onAllow: () => {},
          onDeny: () => {},
        },
        jarvis,
        tab: 'hilos',
        onTab: () => {},
        history: null,
        artifacts: null,
      }),
    );
  });
}

beforeEach(() => {
  // No WebGL nor ResizeObserver in jsdom: the sphere falls back, the rest renders.
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => width);
  selected.length = 0;
  width = 1280;
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  render();
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const section = (label: string): HTMLElement => {
  const el = document.querySelector<HTMLElement>(`section[aria-label="${label}"]`);
  assert.ok(el, `«${label}» is on screen`);
  return el;
};
const rows = (label: string) =>
  [...section(label).querySelectorAll(':scope > ul > li')].map((li) => li.textContent ?? '');

describe('the threads panel', () => {
  it('groups the office agents by state', () => {
    assert.equal(rows('Te necesita').length, 1);
    assert.match(rows('Te necesita')[0], /cobros pide permiso/);
    assert.match(rows('Te necesita')[0], /npm run build/);
    assert.equal(rows('En marcha').length, 1);
    assert.match(rows('En marcha')[0], /penta/);
    assert.match(rows('En pausa').join(' '), /quieto/);
    const done = [...document.querySelectorAll('details')].find((d) =>
      d.querySelector('summary')?.textContent?.startsWith('Terminados hoy'),
    );
    assert.ok(done, '«Terminados hoy» is there');
    assert.equal(done.open, false);
    assert.match(done.textContent ?? '', /docs/);
  });

  it('lists none of the outside sessions among the office ones', () => {
    const text = section('En marcha').textContent ?? '';
    assert.doesNotMatch(text, /webapp-vscode|Qué me estás queriendo decir|fotos Nikon/);
    assert.doesNotMatch(section('Te necesita').textContent ?? '', /permiso-vscode/);
  });

  it('folds the outside ones that work or need him, closed at first', () => {
    const others = [...document.querySelectorAll('details')].find((d) =>
      d.querySelector('summary')?.textContent?.startsWith('Otras sesiones'),
    );
    assert.ok(others, '«Otras sesiones» is there');
    assert.equal(others.open, false);
    assert.match(others.querySelector('summary')?.textContent ?? '', /· 2 · 1 te espera ahí/);
    const inside = [...others.querySelectorAll('li')].map((li) => li.textContent ?? '');
    assert.equal(inside.length, 2);
    assert.match(inside.join(' '), /webapp-vscode/);
    assert.match(inside.join(' '), /permiso-vscode/);
  });

  it('the header counts only the office agents at work', () => {
    assert.match(
      document.querySelector('header')?.textContent ?? '',
      /Coordinando a 1 agente(?!s)/,
    );
  });

  it('a row opens its agent', () => {
    const row = section('En marcha').querySelector('button');
    assert.ok(row);
    act(() => row.click());
    assert.deepEqual(selected, [penta.id]);
  });

  it('wide, the panel is beside the chat and there is no «Hilos» button', () => {
    assert.ok(document.querySelector('aside[aria-label="Hilos"]'));
    const hilos = [...document.querySelectorAll('button')].find((b) =>
      b.textContent?.startsWith('Hilos ·'),
    );
    assert.equal(hilos, undefined);
  });
});

describe('narrow (a phone)', () => {
  beforeEach(() => {
    width = 390;
    act(() => root.unmount());
    root = createRoot(host);
    render();
  });

  it('one column: the panel opens with «Hilos · N»', () => {
    assert.equal(document.querySelector('aside[aria-label="Hilos"]'), null);
    const hilos = [...document.querySelectorAll('button')].find((b) =>
      b.textContent?.startsWith('Hilos ·'),
    );
    assert.ok(hilos);
    assert.equal(hilos.textContent, 'Hilos · 1');
    act(() => hilos.click());
    assert.ok(document.querySelector('aside[aria-label="Hilos"]'));
  });

  it('the permission moves into the chat, above the box', () => {
    assert.match(section('Jarvis').textContent ?? '', /cobros pide permiso/);
  });
});
