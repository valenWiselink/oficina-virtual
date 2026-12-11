import { describe, expect, it } from 'vitest';

import {
  localPathOf,
  shortenFolder,
  soloPath,
  splitPath,
  userTextParts,
} from '../src/chat/fileRefs.js';
import { parseMarkdown } from '../src/chat/markdownBlocks.js';

const PDF = 'F:\\proyectos\\Wiselink\\development\\reports\\manuales\\tienda-nube\\tienda-nube.pdf';
const PDF_URL =
  'file:///F:/proyectos/Wiselink/development/reports/manuales/tienda-nube/tienda-nube.pdf';

describe('splitPath', () => {
  it('splits a file into its name and its folder', () => {
    expect(splitPath(PDF)).toEqual({
      name: 'tienda-nube.pdf',
      folder: 'F:\\proyectos\\Wiselink\\development\\reports\\manuales\\tienda-nube',
      isFolder: false,
    });
    expect(splitPath('C:/Users/vos/notas.md')).toMatchObject({
      name: 'notas.md',
      folder: 'C:/Users/vos',
    });
  });

  it('reads a trailing separator or a name with no extension as a folder', () => {
    expect(splitPath('F:\\proyectos\\videos\\ronda-pt-br\\')).toEqual({
      name: 'ronda-pt-br',
      folder: 'F:\\proyectos\\videos',
      isFolder: true,
    });
    expect(splitPath('F:\\proyectos\\videos').isFolder).toBe(true);
    expect(splitPath('README.md')).toEqual({ name: 'README.md', folder: '', isFolder: false });
  });
});

describe('shortenFolder', () => {
  it('leaves a short folder alone', () => {
    expect(shortenFolder('C:\\Users\\vos')).toBe('C:\\Users\\vos');
  });

  it('cuts a long folder in the middle, by whole parts', () => {
    expect(shortenFolder(splitPath(PDF).folder)).toBe(
      'F:\\proyectos\\Wiselink\\…\\manuales\\tienda-nube',
    );
    expect(shortenFolder('F:/proyectos/Wiselink/development/reports/manuales/tienda-nube')).toBe(
      'F:/proyectos/Wiselink/…/manuales/tienda-nube',
    );
  });

  it('keeps fewer parts when the widest cut still does not fit', () => {
    const folder = 'F:\\proyectos\\Wiselink\\development\\reports\\un-nombre-de-carpeta-largo\\x';
    const short = shortenFolder(folder);
    expect(short.length).toBeLessThanOrEqual(44);
    expect(short.startsWith('F:\\proyectos')).toBe(true);
    expect(short).toContain('…');
    expect(short.endsWith('\\x')).toBe(true);
  });

  it('cuts characters when one part alone is too long', () => {
    const short = shortenFolder(`C:\\${'a'.repeat(80)}`);
    expect(short.length).toBe(44);
    expect(short.startsWith('C:\\aaa')).toBe(true);
    expect(short).toContain('…');
  });
});

describe('localPathOf', () => {
  it('turns a file URL into a Windows path and keeps a Windows path', () => {
    expect(localPathOf(PDF_URL)).toBe(PDF);
    expect(localPathOf('file:///C:/a%20b/c.sql')).toBe('C:\\a b\\c.sql');
    expect(localPathOf(PDF)).toBe(PDF);
  });

  it('refuses web addresses, shares and plain words', () => {
    expect(localPathOf('https://github.com/a/b')).toBeNull();
    expect(localPathOf('file://server/share/x.pdf')).toBeNull();
    expect(localPathOf('notas.md')).toBeNull();
  });
});

describe('soloPath', () => {
  it('finds a line that is only a path: bare, as a file URL or in backticks', () => {
    expect(soloPath(PDF)).toBe(PDF);
    expect(soloPath(`  ${PDF}.`)).toBe(PDF);
    expect(soloPath(PDF_URL)).toBe(PDF);
    expect(soloPath('`C:\\Mis documentos\\plan final.docx`')).toBe(
      'C:\\Mis documentos\\plan final.docx',
    );
    expect(soloPath('`src/chat/Markdown.tsx`')).toBe('src/chat/Markdown.tsx');
  });

  it('refuses a line that says anything else', () => {
    expect(soloPath(`Quedó en ${PDF}`)).toBeNull();
    expect(soloPath(`${PDF} y algo más`)).toBeNull();
    expect(soloPath('src/chat/Markdown.tsx')).toBeNull();
    expect(soloPath('`npm run test`')).toBeNull();
    expect(soloPath('https://github.com/a/b/pull/1')).toBeNull();
  });
});

describe('parseMarkdown: a line that is only a path', () => {
  it('takes it out of its paragraph as a file block', () => {
    expect(parseMarkdown(`El instructivo quedó acá:\n${PDF}\nAvisame.`)).toEqual([
      { kind: 'para', lines: ['El instructivo quedó acá:'] },
      { kind: 'file', path: PDF },
      { kind: 'para', lines: ['Avisame.'] },
    ]);
    expect(parseMarkdown(`\`${PDF}\``)).toEqual([{ kind: 'file', path: PDF }]);
  });

  it('leaves a path inside a sentence in its paragraph', () => {
    expect(parseMarkdown(`Está en ${PDF}, mirala.`)).toEqual([
      { kind: 'para', lines: [`Está en ${PDF}, mirala.`] },
    ]);
  });
});

describe('userTextParts', () => {
  it('keeps a message without paths as one piece, line breaks included', () => {
    expect(userTextParts('hola\nchau')).toEqual([{ kind: 'text', text: 'hola\nchau' }]);
    expect(userTextParts('')).toEqual([]);
  });

  it('splits out file URLs and Windows paths, in order', () => {
    expect(userTextParts(`${PDF_URL} no esta mal, y D:\\out\\video.mp4.\nfin`)).toEqual([
      { kind: 'path', path: PDF },
      { kind: 'text', text: ' no esta mal, y ' },
      { kind: 'path', path: 'D:\\out\\video.mp4' },
      { kind: 'text', text: '.\nfin' },
    ]);
  });

  it('splits out web addresses whole (a drive letter inside one is not a path)', () => {
    expect(userTextParts('mirá https://x.com/C:/no y file://host/x')).toEqual([
      { kind: 'text', text: 'mirá ' },
      { kind: 'url', text: 'https://x.com/C:/no', href: 'https://x.com/C:/no' },
      { kind: 'text', text: ' y file://host/x' },
    ]);
  });

  it('reads the message of the 2026-12-11 screenshot: the PR address is a link', () => {
    const pr = 'https://github.com/Wiselink/wiselink_frontend_webapp/pull/3445';
    expect(userTextParts(`${pr}\nQue esta PR entre al pase`)).toEqual([
      { kind: 'url', text: pr, href: pr },
      { kind: 'text', text: '\nQue esta PR entre al pase' },
    ]);
  });

  it('mixes paths and web addresses in order', () => {
    expect(userTextParts(`${PDF} (ver https://x.com/a).`)).toEqual([
      { kind: 'path', path: PDF },
      { kind: 'text', text: ' (ver ' },
      { kind: 'url', text: 'https://x.com/a', href: 'https://x.com/a' },
      { kind: 'text', text: ').' },
    ]);
  });
});
