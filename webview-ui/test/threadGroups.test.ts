import { describe, expect, it } from 'vitest';

import { groupThreads, needsCount, sinceText } from '../src/screen/threadGroups.js';
import type { AgentView } from '../src/views/agentViews.js';

const NOW = new Date(2026, 11, 8, 15, 0).getTime();
const MIN = 60_000;

const agent = (id: number, extra: Partial<AgentView>): AgentView =>
  ({
    id,
    name: `a${id}`,
    key: `a${id}`,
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
  }) as AgentView;

describe('groupThreads', () => {
  const views = [
    agent(1, { kind: 'work', lastRecordAt: NOW - 5 * MIN }),
    agent(2, { kind: 'work', lastRecordAt: NOW - 1 * MIN }),
    agent(3, { kind: 'needs', permission: { requestId: 'r' } as AgentView['permission'] }),
    agent(4, { kind: 'idle' }),
    agent(5, { kind: 'done', lastRecordAt: NOW - 30 * MIN }),
    agent(6, { kind: 'done', lastRecordAt: NOW - 26 * 60 * MIN }),
    agent(7, { kind: 'work', askingSupervisor: { id: 9, name: 'Jarvis' } }),
  ];
  const groups = groupThreads(views, NOW);

  it('puts each agent in one group', () => {
    const ids = (list: AgentView[]) => list.map((v) => v.id);
    expect(ids(groups.needs)).toEqual([3]);
    expect(ids(groups.working)).toEqual([2, 1, 7]);
    expect(ids(groups.doneToday)).toEqual([5]);
    // Finished yesterday: in pause, not «Terminados hoy».
    expect(ids(groups.paused)).toEqual([6, 4]);
  });

  it('counts what waits on you, agents and asks', () => {
    expect(needsCount(groups, 2)).toBe(3);
  });
});

describe('sinceText', () => {
  it('says how long ago, short', () => {
    expect(sinceText(NOW - 20_000, NOW)).toBe('recién');
    expect(sinceText(NOW - 12 * MIN, NOW)).toBe('12 min');
    expect(sinceText(NOW - 3 * 60 * MIN, NOW)).toBe('3 h');
    expect(sinceText(NOW - 20 * 60 * MIN, NOW)).toBe('ayer');
    expect(sinceText(new Date(2026, 10, 13, 9).getTime(), NOW)).toBe('13/11');
    expect(sinceText(undefined, NOW)).toBe('');
  });
});
