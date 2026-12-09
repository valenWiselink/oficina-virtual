// @vitest-environment jsdom
/**
 * The chat reads like the Project (stage 3 of the redesign, 2026-12-08): an
 * answer's PRs are chips painted by state, and its «Te toca:» is a plain
 * paragraph, not an amber box. Rendered from sample answers.
 */
import './browserTicks.ts';

import assert from 'node:assert/strict';

import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, it, vi } from 'vitest';

import type { PrStatus } from '../../core/src/messages.ts';

const statuses = new Map<string, PrStatus>();
vi.mock('../src/prs/prStatusStore.ts', () => ({ usePrStatuses: () => statuses }));

const { Markdown } = await import('../src/chat/Markdown.tsx');

const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
env.IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  statuses.clear();
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

/** The chip's words, without its icon's ligature. */
const label = (chip: Element) =>
  [...chip.querySelectorAll('span:not(.material-symbols-sharp)')]
    .map((s) => s.textContent)
    .join('');

const render = (text: string) => act(() => root.render(createElement(Markdown, { text })));

/** What Jarvis wrote after penta's turn, as the transcript keeps it. */
const answer = [
  'penta terminó el login. Abrió https://github.com/acme/web/pull/12 y',
  'dejó en borrador [el de estilos](https://github.com/acme/web/pull/13).',
  'El viejo, https://github.com/acme/web/pull/9, ya está mergeado y',
  'https://github.com/acme/web/pull/7 quedó cerrado.',
  '',
  'Te toca: mergear el #12 cuando quieras.',
].join('\n');

describe('a chat answer', () => {
  it('shows each PR as a chip by state, with repo and title on hover', () => {
    statuses.set('https://github.com/acme/web/pull/12', {
      url: 'https://github.com/acme/web/pull/12',
      state: 'open',
      title: 'Login con correo',
    });
    statuses.set('https://github.com/acme/web/pull/13', {
      url: 'https://github.com/acme/web/pull/13',
      state: 'open',
      draft: true,
    });
    statuses.set('https://github.com/acme/web/pull/9', {
      url: 'https://github.com/acme/web/pull/9',
      state: 'merged',
    });
    statuses.set('https://github.com/acme/web/pull/7', {
      url: 'https://github.com/acme/web/pull/7',
      state: 'closed',
    });
    render(answer);
    const chips = [...host.querySelectorAll<HTMLAnchorElement>('a.pr-chip')];
    assert.deepEqual(
      chips.map((c) => [label(c), c.dataset.pr]),
      [
        ['#12abierto', 'open'],
        ['#13borrador', 'draft'],
        ['#9mergeado', 'merged'],
        ['#7cerrado', 'closed'],
      ],
    );
    assert.equal(chips[0].title, 'acme/web #12 · Login con correo');
    assert.equal(chips[1].title, 'acme/web #13 · el de estilos');
    assert.equal(chips[0].target, '_blank');
  });

  it('a PR the office has not asked about yet is a neutral chip', () => {
    render('Mirá https://github.com/acme/web/pull/40');
    const chip = host.querySelector<HTMLAnchorElement>('a.pr-chip');
    assert.ok(chip);
    assert.equal(chip.dataset.pr, 'unknown');
    assert.equal(label(chip), '#40');
  });

  it('«Te toca:» is a plain paragraph at 500, with no box', () => {
    render(answer);
    const turn = [...host.querySelectorAll('p')].find((p) => p.textContent?.startsWith('Te toca:'));
    assert.ok(turn);
    assert.ok(turn.className.includes('font-medium'));
    assert.ok(!turn.className.includes('status-permission'));
    assert.ok(!turn.className.includes('border'));
    assert.equal(host.querySelector('[class*="status-permission"]'), null);
  });

  it('other links stay plain links', () => {
    render('La guía: https://code.claude.com/docs/en/statusline');
    assert.equal(host.querySelector('a.pr-chip'), null);
    assert.equal(host.querySelectorAll('a').length, 1);
  });
});
