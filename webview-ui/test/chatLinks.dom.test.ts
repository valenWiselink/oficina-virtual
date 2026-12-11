// @vitest-environment jsdom
/**
 * Web addresses in the chat (2026-12-11): in your own bubble, in an answer,
 * in a note and in a «Te toca», an http/https address is a link that opens
 * in the browser (target _blank, which the desktop app hands to the system
 * browser); the punctuation after it stays text, and nothing but http/https
 * ever becomes a link.
 */
import './browserTicks.ts';

import assert from 'node:assert/strict';

import { act, createElement, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, it, vi } from 'vitest';

vi.mock('../src/prs/prStatusStore.ts', () => ({ usePrStatuses: () => new Map() }));

const { AgentMessage, NoteBubble, UserBubble } = await import('../src/chat/ChatRowViews.tsx');
const { LinkedText } = await import('../src/chat/UserText.tsx');

const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
env.IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const render = (node: ReactNode) => act(() => root.render(node));
const links = () => [...host.querySelectorAll('a')];
const PR = 'https://github.com/Wiselink/wiselink_frontend_webapp/pull/3445';

function assertOpensOutside(a: HTMLAnchorElement, href: string) {
  assert.equal(a.getAttribute('href'), href);
  assert.equal(a.getAttribute('target'), '_blank');
  assert.equal(a.getAttribute('rel'), 'noopener noreferrer');
}

function answer(text: string) {
  render(
    createElement(AgentMessage, {
      item: { id: 'a1', role: 'assistant' as const, text, at: 0 },
      speaker: { jarvis: true, color: 'currentColor' },
      agentId: 1,
      author: 'Jarvis',
      gap: 'none',
    }),
  );
}

describe('web links in the chat', () => {
  it('your message of the screenshot: the PR address is a link, the rest stays', () => {
    const item = {
      id: 'u1',
      role: 'user' as const,
      text: `${PR}\nQue esta PR entre al pase`,
      at: Date.now(),
    };
    render(createElement(UserBubble, { item, meta: true, gap: 'none' }));
    const [a, ...more] = links();
    assert.equal(more.length, 0);
    assertOpensOutside(a, PR);
    assert.equal(a.title, PR);
    assert.ok(a.textContent?.includes('github.com/Wiselink/wiselink_frontend_webapp/pull/3445'));
    assert.ok(host.textContent?.includes('Que esta PR entre al pase'));
  });

  it('your message keeps the period and the bracket after a link as text', () => {
    const item = { id: 'u2', role: 'user' as const, text: 'mirá (https://x.com/a).', at: 0 };
    render(createElement(UserBubble, { item, meta: false, gap: 'none' }));
    const [a] = links();
    assertOpensOutside(a, 'https://x.com/a');
    assert.ok(host.textContent?.endsWith('x.com/a).'), host.textContent ?? '');
  });

  it('your message never links javascript: or a file on a host', () => {
    const item = {
      id: 'u3',
      role: 'user' as const,
      text: 'javascript:alert(1) file://host/x data:text/html,hola',
      at: 0,
    };
    render(createElement(UserBubble, { item, meta: false, gap: 'none' }));
    assert.equal(links().length, 0);
    assert.equal(host.querySelectorAll('button').length, 0);
  });

  it('an answer links a bare address without its sentence punctuation', () => {
    answer('Mirá https://x.com/docs/a, y también https://y.com/b.');
    const [a, b] = links();
    assertOpensOutside(a, 'https://x.com/docs/a');
    assertOpensOutside(b, 'https://y.com/b');
    assert.equal(a.textContent, 'https://x.com/docs/a');
    assert.ok(host.textContent?.includes('https://y.com/b.'));
  });

  it('an answer links an address in bold, and a Markdown link only when it is http/https', () => {
    answer('**https://x.com/a** y [esto](https://y.com/b) pero [no](javascript:alert(1))');
    const hrefs = links().map((a) => a.getAttribute('href'));
    assert.deepEqual(hrefs, ['https://x.com/a', 'https://y.com/b']);
  });

  it('an answer shows a PR address as its chip, which also opens outside', () => {
    answer(`Abrí ${PR}.`);
    const [a] = links();
    assertOpensOutside(a, PR);
    assert.ok(a.classList.contains('pr-chip'));
  });

  it('a note from the office links its addresses', () => {
    const item = { id: 'n1', role: 'note' as const, text: `Mergeado: ${PR}`, at: 0 };
    render(createElement(NoteBubble, { item, gap: 'none' }));
    const [a] = links();
    assertOpensOutside(a, PR);
    assert.equal(a.textContent, PR);
  });

  it('a «Te toca» text links its addresses (LinkedText)', () => {
    render(createElement(LinkedText, { text: `Mergeá ${PR} y avisame.` }));
    const [a] = links();
    assertOpensOutside(a, PR);
    assert.equal(host.textContent, `Mergeá ${PR} y avisame.`);
  });
});
