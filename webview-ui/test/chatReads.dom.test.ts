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
const sent: unknown[] = [];
vi.mock('../src/transport/index.ts', () => ({
  transport: { send: (msg: unknown) => sent.push(msg) },
}));

const { Markdown } = await import('../src/chat/Markdown.tsx');
const { UserText } = await import('../src/chat/UserText.tsx');

const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
env.IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  statuses.clear();
  sent.length = 0;
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

/** An element's words, without its icons' ligatures. */
const label = (chip: Element) => {
  const copy = chip.cloneNode(true) as Element;
  copy.querySelectorAll('.material-symbols-sharp').forEach((icon) => icon.remove());
  return copy.textContent;
};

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
        ['web #12Login con correoabierto', 'open'],
        ['web #13el de estilosborrador', 'draft'],
        ['web #9mergeado', 'merged'],
        ['web #7cerrado', 'closed'],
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
    assert.equal(label(chip), 'web #40');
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

const PDF = 'F:\\proyectos\\Wiselink\\development\\reports\\manuales\\tienda-nube\\tienda-nube.pdf';
const buttons = () => [...host.querySelectorAll('button')];
const button = (words: string) => buttons().find((b) => label(b) === words);

describe('files and code in an answer', () => {
  it('a path alone on its line is a card: name, folder cut in the middle, Abrir, Copiar ruta', () => {
    render(`El instructivo quedó acá:\n${PDF}`);
    assert.ok(host.textContent?.includes('tienda-nube.pdf'));
    assert.ok(host.textContent?.includes('F:\\proyectos\\Wiselink\\…\\manuales\\tienda-nube'));
    assert.ok([...host.querySelectorAll('[title]')].some((e) => e.getAttribute('title') === PDF));
    assert.ok(button('Copiar ruta'));
    act(() => button('Abrir')!.click());
    assert.deepEqual(sent, [{ type: 'openPath', path: PDF, id: undefined }]);
  });

  it('a path inside a sentence is a chip with its name, the whole path on hover', () => {
    render(`Está en ${PDF}, mirala.`);
    const chip = buttons().find((b) => b.title === PDF);
    assert.ok(chip);
    assert.equal(label(chip), 'tienda-nube.pdf');
    assert.equal(button('Copiar ruta'), undefined);
    render('Mirá file:///F:/out/a%20b.mp4.');
    assert.equal(label(buttons().find((b) => b.title === 'F:\\out\\a b.mp4')!), 'a b.mp4');
  });

  it('a code block has its own «Copiar»', () => {
    render('```\ngh pr merge 41 --merge\n```');
    assert.equal(host.querySelector('pre')?.textContent, 'gh pr merge 41 --merge');
    assert.ok(button('Copiar'));
  });
});

describe('your own message', () => {
  it('keeps its text and turns a pasted file URL into a chip that opens it', () => {
    const url =
      'file:///F:/proyectos/Wiselink/development/reports/manuales/tienda-nube/tienda-nube.pdf';
    act(() => root.render(createElement(UserText, { text: `${url} es largo\nacortalo` })));
    const chip = buttons().find((b) => b.title === PDF);
    assert.ok(chip);
    assert.equal(label(chip), 'tienda-nube.pdf');
    assert.ok(host.textContent?.endsWith(' es largo\nacortalo'));
    act(() => chip.click());
    assert.deepEqual(sent, [{ type: 'openPath', path: PDF, id: undefined }]);
  });
});
