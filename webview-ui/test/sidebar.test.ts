import { describe, expect, it } from 'vitest';

import type { Meeting, OpenPr } from '../../core/src/messages.ts';
import {
  dayHeading,
  MEETING_ROWS,
  paseTone,
  pendingLine,
  prMeta,
  readLastPaseMessage,
  readOpenPrsMessage,
  sidebarMeetings,
  sortPrs,
} from '../src/sidebar/sidebarRules.ts';

// Wednesday 9 December 2026, 10:00 local.
const NOW = new Date(2026, 11, 9, 10, 0).getTime();
const at = (day: number, h: number, m = 0) => new Date(2026, 11, day, h, m).getTime();
const meeting = (id: string, day: number, h: number, extra: Partial<Meeting> = {}): Meeting => ({
  id,
  title: id,
  start: at(day, h),
  end: at(day, h, 45),
  ...extra,
});
const pr = (n: number, extra: Partial<OpenPr> = {}): OpenPr => ({
  url: `https://github.com/o/repo/pull/${n}`,
  number: n,
  repo: 'o/repo',
  title: `PR ${n}`,
  draft: false,
  checks: 'ok',
  reviewRequested: false,
  updatedAt: n,
  ...extra,
});

describe('the sidebar meetings', () => {
  it('names today and groups the rest by day', () => {
    expect(dayHeading('Hoy', NOW)).toBe('Hoy, miércoles 9');
    expect(dayHeading('Mañana', NOW)).toBe('Mañana');
    const { days } = sidebarMeetings(
      [meeting('daily', 9, 9), meeting('cobros', 9, 16), meeting('grooming', 10, 16)],
      NOW,
    );
    expect(days.map((d) => [d.heading, d.meetings.map((m) => m.meeting.id)])).toEqual([
      ['Hoy, miércoles 9', ['cobros']],
      ['Mañana', ['grooming']],
    ]);
  });

  it('marks the next one to be at, never a quiet one', () => {
    const { days } = sidebarMeetings(
      [meeting('feria', 9, 11, { quiet: true }), meeting('cobros', 9, 16)],
      NOW,
    );
    expect(days[0].meetings.map((m) => [m.meeting.id, m.next])).toEqual([
      ['feria', false],
      ['cobros', true],
    ]);
  });

  it('a meeting under way is live and still the next', () => {
    const { days } = sidebarMeetings([meeting('daily', 9, 9, { end: at(9, 10, 30) })], NOW);
    expect(days[0].meetings[0]).toMatchObject({ next: true, live: true });
  });

  it(`shows at most ${MEETING_ROWS} and counts the rest`, () => {
    const many = Array.from({ length: 8 }, (_, i) => meeting(`m${i}`, 10 + i, 9));
    const { days, hidden } = sidebarMeetings(many, NOW);
    expect(days.flatMap((d) => d.meetings)).toHaveLength(MEETING_ROWS);
    expect(hidden).toBe(3);
  });
});

describe('the sidebar PRs', () => {
  it('says where each one is and what it waits on', () => {
    expect(prMeta(pr(80))).toBe('repo #80 · CI en verde');
    expect(prMeta(pr(81, { checks: 'failing' }))).toBe('repo #81 · CI en rojo');
    expect(prMeta(pr(82, { draft: true, checks: 'pending' }))).toBe(
      'repo #82 · borrador · CI corriendo',
    );
    expect(prMeta(pr(83, { reviewRequested: true, checks: 'none' }))).toBe(
      'repo #83 · te piden revisión',
    );
  });

  it('puts reviews asked of you first, red CI next, drafts last', () => {
    const order = sortPrs([
      pr(1, { draft: true }),
      pr(2),
      pr(3, { checks: 'failing' }),
      pr(4, { reviewRequested: true }),
      pr(5),
    ]).map((p) => p.number);
    expect(order).toEqual([4, 3, 5, 2, 1]);
  });

  it('reads only GitHub links from the office', () => {
    const msg = readOpenPrsMessage({
      type: 'openPrs',
      available: true,
      prs: [pr(1), { ...pr(2), url: 'javascript:alert(1)' }, 'x'],
    });
    expect(msg?.prs.map((p) => p.number)).toEqual([1]);
    expect(readOpenPrsMessage({ type: 'otra' })).toBeNull();
  });
});

describe('the last pase card', () => {
  it('reads the summary the office sent', () => {
    const msg = readLastPaseMessage({
      type: 'lastPase',
      folder: 'F:\\pases',
      pase: {
        title: 'Pase a prod 4/12 (WEB)',
        outcome: 'ok',
        outcomeText: 'Salió bien',
        at: 1,
        date: '4/12',
        scope: 'WEB',
        pending: ['probar en prod', 3],
        problems: 0,
      },
    });
    expect(msg).toEqual({
      type: 'lastPase',
      folder: 'F:\\pases',
      pase: {
        title: 'Pase a prod 4/12 (WEB)',
        outcome: 'ok',
        outcomeText: 'Salió bien',
        at: 1,
        date: '4/12',
        scope: 'WEB',
        pending: ['probar en prod'],
        problems: 0,
      },
    });
    expect(readLastPaseMessage({ type: 'lastPase' })).toEqual({ type: 'lastPase' });
  });

  it('gives each outcome its tone and counts what is left', () => {
    expect(paseTone('ok')).toBe('ok');
    expect(paseTone('dry-ok')).toBe('ok');
    expect(paseTone('failed')).toBe('bad');
    expect(paseTone('dry-problems')).toBe('bad');
    expect(paseTone('unknown')).toBe('calm');
    expect(pendingLine([])).toBeNull();
    expect(pendingLine(['a'])).toBe('1 cosa queda para vos');
    expect(pendingLine(['a', 'b'])).toBe('2 cosas quedan para vos');
  });
});
