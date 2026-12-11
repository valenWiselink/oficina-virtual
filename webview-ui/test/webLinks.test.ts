import { describe, expect, it } from 'vitest';

import { findWebUrls, safeWebUrl, trimUrlEnd, urlLabel } from '../src/chat/webLinks.js';

const PR = 'https://github.com/Wiselink/wiselink_frontend_webapp/pull/3445';
const texts = (text: string) => findWebUrls(text).map((m) => m.text);

describe('findWebUrls', () => {
  it('finds http and https addresses with their place in the text', () => {
    expect(findWebUrls(`mirá ${PR} y http://localhost:3100/x?a=1#b`)).toEqual([
      { start: 5, end: 5 + PR.length, text: PR, href: PR },
      {
        start: 5 + PR.length + 3,
        end: 5 + PR.length + 3 + 'http://localhost:3100/x?a=1#b'.length,
        text: 'http://localhost:3100/x?a=1#b',
        href: 'http://localhost:3100/x?a=1#b',
      },
    ]);
  });

  it('leaves the sentence punctuation after a link out of it', () => {
    expect(texts(`Listo: ${PR}.`)).toEqual([PR]);
    expect(texts(`(ver ${PR})`)).toEqual([PR]);
    expect(texts(`¿Viste ${PR}?`)).toEqual([PR]);
    expect(texts(`«${PR}», dijo`)).toEqual([PR]);
    expect(texts(`"${PR}"; y '${PR}', y <${PR}>`)).toEqual([PR, PR, PR]);
    expect(texts(`${PR}...`)).toEqual([PR]);
    expect(texts(`ver ${PR}).`)).toEqual([PR]);
  });

  it('keeps a bracket the address itself opened', () => {
    expect(texts('https://es.wikipedia.org/wiki/Mate_(infusión).')).toEqual([
      'https://es.wikipedia.org/wiki/Mate_(infusión)',
    ]);
    expect(texts('(https://es.wikipedia.org/wiki/Mate_(infusión))')).toEqual([
      'https://es.wikipedia.org/wiki/Mate_(infusión)',
    ]);
  });

  it('never takes javascript:, file:, data: or other schemes', () => {
    expect(texts('javascript:alert(1) file:///C:/x.txt file://host/x data:text/html,hi')).toEqual(
      [],
    );
    expect(texts('ftp://x.com/a mailto:a@b.c vscode://file/x')).toEqual([]);
  });

  it('skips an address with no host', () => {
    expect(texts('https:// y http://')).toEqual([]);
  });

  it('normalizes the scheme it opens with, keeping what was written', () => {
    expect(findWebUrls('HTTPS://GitHub.com/a')).toEqual([
      { start: 0, end: 20, text: 'HTTPS://GitHub.com/a', href: 'https://github.com/a' },
    ]);
  });
});

describe('safeWebUrl', () => {
  it('lets only http and https through', () => {
    expect(safeWebUrl(PR)).toBe(PR);
    expect(safeWebUrl('http://x.com')).toBe('http://x.com/');
    expect(safeWebUrl('javascript:alert(1)')).toBeNull();
    expect(safeWebUrl('JaVaScRiPt:alert(1)')).toBeNull();
    expect(safeWebUrl('file:///C:/Windows/system32/calc.exe')).toBeNull();
    expect(safeWebUrl('data:text/html,<b>x</b>')).toBeNull();
    expect(safeWebUrl('no es una dirección')).toBeNull();
  });
});

describe('trimUrlEnd', () => {
  it('drops closing punctuation, again and again', () => {
    expect(trimUrlEnd('https://x.com/a).')).toBe('https://x.com/a');
    expect(trimUrlEnd('https://x.com/a]!')).toBe('https://x.com/a');
    expect(trimUrlEnd('https://x.com/a')).toBe('https://x.com/a');
  });
});

describe('urlLabel', () => {
  it('shows the address without its scheme or a lone slash at the end', () => {
    expect(urlLabel(PR)).toBe('github.com/Wiselink/wiselink_frontend_webapp/pull/3445');
    expect(urlLabel('http://x.com/')).toBe('x.com');
  });
});
