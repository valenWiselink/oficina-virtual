import { describe, expect, it } from 'vitest';

import {
  isSupervisor,
  JARVIS_NAME,
  nicknameForScope,
  teamCandidates,
} from '../src/agents/supervisionRules.js';

const sid = (n: number) => `0000000${n}-0000-4000-8000-000000000000`;
const agents = [
  { id: 1, key: sid(1), dir: 'development', supervision: { kind: 'agents' } },
  { id: 2, key: sid(2), dir: 'development' },
  { id: 3, key: sid(3), dir: 'webapp' },
  { id: 4, key: sid(4), dir: 'personal' },
  { id: 5, key: 'sin-sesion', dir: 'development' },
  { id: 6, key: sid(6), dir: 'development', supervision: { kind: 'all' } },
];
describe('supervision teams', () => {
  it('offers to pick anyone but itself, other supervisors or agents without a session', () => {
    expect(teamCandidates(agents, 1).map((a) => a.id)).toEqual([2, 3, 4]);
  });

  it('tells a supervisor', () => {
    expect(isSupervisor(agents[0])).toBe(true);
    expect(isSupervisor({ supervision: { kind: 'none' } })).toBe(false);
  });
});

describe('Jarvis', () => {
  it('names an unnamed supervisor of everyone, and only that one', () => {
    expect(nicknameForScope('', { kind: 'all' })).toBe(JARVIS_NAME);
    expect(nicknameForScope('  ', { kind: 'all' })).toBe(JARVIS_NAME);
    expect(nicknameForScope('Viernes', { kind: 'all' })).toBe('Viernes');
    expect(nicknameForScope(JARVIS_NAME, { kind: 'none' })).toBe('');
    expect(nicknameForScope('Pagos', { kind: 'agents' })).toBe('Pagos');
  });
});
