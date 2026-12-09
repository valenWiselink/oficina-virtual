import { describe, expect, it } from 'vitest';

import type { ChatItem } from '../../core/src/messages.js';
import { authorOf, firstNewIndex, launchedNick, rowsOf } from '../src/chat/chatRows.js';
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
    expect(kinds).toEqual(['msg', 'tools', 'thread', 'msg', 'msg', 'tools', 'msg']);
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
