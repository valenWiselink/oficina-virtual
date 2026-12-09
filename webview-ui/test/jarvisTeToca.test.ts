import { describe, expect, it } from 'vitest';

import type { PendingAskEntry } from '../../core/src/messages.js';
import { latestAsk, moreText, tocaCountText, waitingNow } from '../src/jarvis/teTocaRules.js';

const NOW = new Date(2026, 11, 9, 14, 0).getTime();
const MIN = 60_000;

const ask = (id: string, minutesAgo: number, over: Partial<PendingAskEntry> = {}) =>
  ({
    id,
    from: 'Jarvis',
    text: `Pedido ${id}`,
    at: NOW - minutesAgo * MIN,
    ...over,
  }) as PendingAskEntry;

describe('the «Te toca» above Jarvis’s box', () => {
  it('is the newest of what waits on him', () => {
    const asks = [ask('P-1', 90), ask('P-2', 5), ask('P-3', 30)];
    expect(latestAsk(asks)?.id).toBe('P-2');
  });

  it('is nothing when nothing waits', () => {
    expect(latestAsk([])).toBeUndefined();
  });

  it('counts only what waits on him now, as «Hilos» lists it', () => {
    const open = [
      ask('P-1', 10),
      ask('P-2', 8, { seemsDone: 'El PR ya está mergeado' }),
      ask('P-3', 6, { delegatedTo: { agent: 'Pase', at: NOW - MIN } }),
      // Put off until tomorrow: for later, not now.
      ask('P-4', 4, { notBefore: NOW + 20 * 60 * MIN }),
      ask('P-5', 2),
    ];
    const ids = waitingNow(open, NOW).map((a) => a.id);
    expect(ids.sort()).toEqual(['P-1', 'P-5']);
    expect(latestAsk(waitingNow(open, NOW))?.id).toBe('P-5');
  });
});

describe('«N te toca» in the bar', () => {
  it('one is singular', () => {
    expect(tocaCountText(1)).toBe('1 te toca');
  });

  it('more are plural', () => {
    expect(tocaCountText(2)).toBe('2 te tocan');
    expect(tocaCountText(3)).toBe('3 te tocan');
  });

  it('the rest, beside the one shown', () => {
    expect(moreText(1)).toBe('y 1 más');
    expect(moreText(2)).toBe('y 2 más');
  });
});
