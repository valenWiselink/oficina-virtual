import { afterEach, describe, expect, it, vi } from 'vitest';

import { chatPrUrls, forgetChatPrUrls, notePrUrls, onNewChatPr } from '../src/chatPrUrls.js';

afterEach(() => forgetChatPrUrls());

describe('chatPrUrls', () => {
  it('keeps the PRs named in answers and notes, not in what you wrote', () => {
    notePrUrls([
      { id: '1', role: 'user', text: 'mirá https://github.com/a/b/pull/1' },
      { id: '2', role: 'assistant', text: 'Abrí https://github.com/a/b/pull/2, y listo.' },
      { id: '3', role: 'note', text: 'mergeado https://github.com/a/b/pull/3/files' },
    ]);
    expect([...chatPrUrls()]).toEqual([
      'https://github.com/a/b/pull/2',
      'https://github.com/a/b/pull/3',
    ]);
  });

  it('tells the watch only about a PR it did not know', () => {
    const nudge = vi.fn();
    onNewChatPr(nudge);
    const said = { id: '1', role: 'assistant' as const, text: 'https://github.com/a/b/pull/9' };
    notePrUrls([said]);
    notePrUrls([said]);
    expect(nudge).toHaveBeenCalledTimes(1);
  });

  it('forgets the oldest past 200', () => {
    for (let n = 0; n < 205; n++) {
      notePrUrls([{ id: String(n), role: 'assistant', text: `https://github.com/a/b/pull/${n}` }]);
    }
    const kept = [...chatPrUrls()];
    expect(kept).toHaveLength(200);
    expect(kept[0]).toBe('https://github.com/a/b/pull/5');
  });
});
