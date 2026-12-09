import { describe, expect, it } from 'vitest';

import type { ChatItem } from '../../core/src/messages.js';
import {
  agentEvent,
  authorOf,
  endsWithYours,
  firstNewIndex,
  isEventRow,
  type LaidRow,
  launchedNick,
  layoutRows,
  rowsOf,
  shownRows,
} from '../src/chat/chatRows.js';
import { prLook, prRef } from '../src/chat/prRef.js';

const at = (min: number) => Date.UTC(2026, 11, 8, 20, min);

/** A Jarvis morning, as agentChat.ts turns its transcript into items. */
const jarvisMorning: ChatItem[] = [
  { id: 'u1', role: 'user', text: 'Abrí uno para el login', at: at(0) },
  { id: 't1', role: 'tool', text: 'Miró las carpetas', at: at(1) },
  { id: 't2', role: 'tool', text: 'Abrió a «penta»', at: at(1) },
  { id: 'a1', role: 'assistant', text: 'Listo, penta arranca con el login.', at: at(2) },
  { id: 'n1', role: 'note', from: 'Oficina', text: '«penta» terminó su turno', at: at(30) },
  { id: 't3', role: 'tool', text: 'Leyó lo último de «penta»', at: at(31) },
  { id: 't4', role: 'tool', text: 'Corrió gh pr view', at: at(31) },
  {
    id: 'a2',
    role: 'assistant',
    text: 'penta abrió el PR https://github.com/acme/web/pull/12\n\nTe toca: mergearlo.',
    at: at(32),
  },
];

describe('rowsOf', () => {
  it('folds tool runs, gives an opened agent its own thread line', () => {
    const kinds = rowsOf(jarvisMorning).map((r) => r.kind);
    expect(kinds).toEqual(['msg', 'tools', 'thread', 'msg', 'msg', 'agent', 'tools', 'msg']);
    const thread = rowsOf(jarvisMorning).find((r) => r.kind === 'thread');
    expect(thread).toMatchObject({ nick: 'penta' });
  });

  it('marks «Nuevo» before the first answer or note after the last look', () => {
    const rows = rowsOf(jarvisMorning, at(10));
    const i = rows.findIndex((r) => r.kind === 'new');
    expect(rows[i + 1]).toMatchObject({ kind: 'msg', item: { id: 'n1' } });
    expect(rows.filter((r) => r.kind === 'new')).toHaveLength(1);
  });

  it('no «Nuevo» when everything is new, all seen or never looked at', () => {
    expect(firstNewIndex(jarvisMorning, at(-5))).toBe(-1);
    expect(firstNewIndex(jarvisMorning, at(59))).toBe(-1);
    expect(firstNewIndex(jarvisMorning, undefined)).toBe(-1);
  });

  it('reads the nickname of a launch line only', () => {
    expect(launchedNick('Abrió a «docs 2»')).toBe('docs 2');
    expect(launchedNick('Le escribió a «penta»')).toBeUndefined();
  });
});

describe('agent lines', () => {
  it('reads what Jarvis did with an agent, exactly as agentChat.ts writes it', () => {
    expect(agentEvent('Le escribió a «Pase»')).toEqual({ verb: 'Le escribió a', nick: 'Pase' });
    expect(agentEvent('Cerró a «docs 2»')).toEqual({ verb: 'Cerró a', nick: 'docs 2' });
    expect(agentEvent('Leyó lo último de «penta»')).toEqual({
      verb: 'Leyó lo último de',
      nick: 'penta',
    });
    expect(agentEvent('Le pasó a «Vidriera» lo de «Pase»')).toEqual({
      verb: 'Le pasó a',
      nick: 'Vidriera',
      then: { verb: 'lo de', nick: 'Pase' },
    });
    expect(agentEvent('Abrió a «penta»')).toBeUndefined();
    expect(agentEvent('Miró las carpetas')).toBeUndefined();
  });

  it('gives each its own row between folded tools', () => {
    const rows = rowsOf(jarvisMorning);
    expect(rows.map((r) => r.kind)).toEqual([
      'msg',
      'tools',
      'thread',
      'msg',
      'msg',
      'agent',
      'tools',
      'msg',
    ]);
    expect(rows[5]).toMatchObject({ kind: 'agent', key: 't3', nick: 'penta', at: at(31) });
  });
});

/** You write twice with Jarvis writing to Pase in between, he answers,
 *  you write once more. */
const yourRun: ChatItem[] = [
  { id: 'a0', role: 'assistant', text: 'Decidido.', at: at(0) },
  { id: 'u1', role: 'user', text: 'hacelo vos', at: at(1) },
  { id: 't1', role: 'tool', text: 'Le escribió a «Pase»', at: at(1) },
  { id: 't2', role: 'tool', text: 'Miró las carpetas', at: at(1) },
  { id: 'u2', role: 'user', text: '¿y el instructivo?', at: at(2) },
  { id: 'a1', role: 'assistant', text: 'Acá está.', at: at(3) },
  { id: 'u3', role: 'user', text: 'gracias', at: at(4) },
];

const metaOf = (laid: LaidRow[]) =>
  laid.filter((l) => l.meta).map((l) => (l.row.kind === 'msg' ? l.row.item.id : l.row.kind));

describe('layoutRows', () => {
  it('puts the hour and ✓ on the last of your run only; agent lines do not break it', () => {
    expect(metaOf(layoutRows(rowsOf(yourRun)))).toEqual(['u2', 'u3']);
  });

  it('leaves the last one to the messages still going out', () => {
    expect(metaOf(layoutRows(rowsOf(yourRun), true))).toEqual(['u2']);
    expect(endsWithYours(rowsOf(yourRun))).toBe(true);
    expect(endsWithYours(rowsOf(yourRun.slice(0, 6)))).toBe(false);
  });

  it('gives a new turn air and keeps a run close', () => {
    const gaps = layoutRows(rowsOf(yourRun)).map((l) => l.gap);
    // a0, u1, agent, tools, u2, a1, u3
    expect(gaps).toEqual(['none', 'turn', 'group', 'group', 'group', 'turn', 'turn']);
  });
});

describe('shownRows', () => {
  it('«Sólo mensajes» drops thread, agent and tool lines, keeps «Nuevo»', () => {
    const rows = rowsOf(jarvisMorning, at(10));
    expect(shownRows(rows, true).map((r) => r.kind)).toEqual(['msg', 'msg', 'new', 'msg', 'msg']);
    expect(shownRows(rows, false)).toEqual(rows);
    expect(rows.filter(isEventRow).map((r) => r.kind)).toEqual([
      'tools',
      'thread',
      'agent',
      'tools',
    ]);
  });
});

describe('authorOf', () => {
  const base = { name: 'penta', tasks: [], ticket: undefined, supervision: undefined };
  it('names an agent with what it is on', () => {
    expect(
      authorOf({
        ...base,
        tasks: [
          { subject: 'Revisar el login', status: 'in_progress' },
          { subject: 'Después', status: 'pending' },
        ],
      }),
    ).toBe('penta · Revisar el login');
    expect(authorOf({ ...base, ticket: 'WISE-12' })).toBe('penta · WISE-12');
    expect(authorOf(base)).toBe('penta');
  });
  it('Jarvis speaks as itself', () => {
    expect(
      authorOf({ ...base, name: 'Jarvis', ticket: 'WISE-1', supervision: { kind: 'all' } }),
    ).toBe('Jarvis');
  });
});

describe('prRef / prLook', () => {
  it('knows a GitHub PR address, with or without a tail', () => {
    expect(prRef('https://github.com/acme/web/pull/12/files')).toMatchObject({
      owner: 'acme',
      repo: 'web',
      number: 12,
      url: 'https://github.com/acme/web/pull/12',
    });
    expect(prRef('https://github.com/acme/web/issues/12')).toBeUndefined();
  });
  it('paints a draft apart from an open one', () => {
    expect(prLook({ url: 'u', state: 'open', draft: true })).toBe('draft');
    expect(prLook({ url: 'u', state: 'open' })).toBe('open');
    expect(prLook({ url: 'u', state: 'merged' })).toBe('merged');
    expect(prLook(undefined)).toBe('unknown');
  });
});
