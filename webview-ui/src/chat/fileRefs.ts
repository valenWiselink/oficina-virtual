import { findWindowsPaths, isRelativePath } from '../terminal/pathLinks.js';
import { windowsPathOf } from '../terminal/terminalLinks.js';
import { findWebUrls } from './webLinks.js';

/**
 * Local files named in the chat: what a path looks like as a card or a chip
 * (its name, its folder cut in the middle), the line that is only a path,
 * and your own message split into text and paths. Pure, so it is tested
 * without a DOM; FileRef.tsx draws them.
 */

/** A whole Windows drive path (spaces allowed: it came fenced). */
const WINDOWS_PATH = /^[A-Za-z]:[\\/][^"<>|*?]*$/;
/** A local file URL; trailing sentence punctuation is not part of it. */
const FILE_URL = /file:\/\/\/[^\s"'`<>]+/g;
const TRAILING = /[.,;:!?)\]}»]+$/;

/** `file:///F:/a%20b/c.pdf` → `F:\a b\c.pdf`; a Windows path stays as is;
 *  null for anything else (a share, a host, a web address). */
export function localPathOf(raw: string): string | null {
  const text = raw.trim();
  if (/^file:/i.test(text)) {
    try {
      return windowsPathOf(new URL(text));
    } catch {
      return null;
    }
  }
  return WINDOWS_PATH.test(text) ? text : null;
}

export interface PathParts {
  /** The file (or the last folder). */
  name: string;
  /** Where it is, without the separator at the end ('' when there is none). */
  folder: string;
  isFolder: boolean;
}

/** A path split into its name and its folder. A trailing separator, or a
 *  last part with no extension, reads as a folder. */
export function splitPath(path: string): PathParts {
  const trailing = /[\\/]$/.test(path);
  const trimmed = path.replace(/[\\/]+$/, '');
  const cut = Math.max(trimmed.lastIndexOf('\\'), trimmed.lastIndexOf('/'));
  const name = cut < 0 ? trimmed : trimmed.slice(cut + 1);
  const folder = cut < 0 ? '' : trimmed.slice(0, cut);
  return { name: name || path, folder, isFolder: trailing || !/\.[^.]+$/.test(name) };
}

/** Head and tail parts kept, widest first, until the folder fits. */
const KEEP: [number, number][] = [
  [3, 2],
  [2, 2],
  [2, 1],
  [1, 1],
];

/** A long folder cut in the MIDDLE, by whole parts: the drive and its first
 *  folders, «…», the last folders ("F:\proyectos\Wiselink\…\manuales\x"). */
export function shortenFolder(folder: string, max = 44): string {
  if (folder.length <= max) return folder;
  const sep = folder.includes('\\') ? '\\' : '/';
  const parts = folder.split(/[\\/]/);
  let best = folder;
  for (const [head, tail] of KEEP) {
    if (parts.length <= head + tail) continue;
    best = [...parts.slice(0, head), '…', ...parts.slice(-tail)].join(sep);
    if (best.length <= max) return best;
  }
  if (best.length <= max) return best;
  // One part too long on its own: cut its characters in the middle.
  const half = Math.floor((max - 1) / 2);
  return `${best.slice(0, half)}…${best.slice(best.length - (max - 1 - half))}`;
}

/** A line that is ONLY a path (bare, a file URL, or in backticks), as it
 *  opens: a Windows path, or a relative one (only in backticks). Null when
 *  the line says anything else. */
export function soloPath(line: string): string | null {
  const text = line.trim();
  const fenced = text.match(/^`([^`]+)`$/);
  if (fenced) {
    const body = fenced[1].trim();
    return localPathOf(body) ?? (isRelativePath(body) ? body : null);
  }
  const bare = text.replace(TRAILING, '');
  if (/^file:\/\/\/\S+$/i.test(bare)) return localPathOf(bare);
  const [only] = findWindowsPaths(bare);
  return only && only.start === 0 && only.end === bare.length ? only.text : null;
}

export type UserTextPart =
  | { kind: 'text'; text: string }
  | { kind: 'path'; path: string }
  | { kind: 'url'; text: string; href: string };

interface Found {
  start: number;
  end: number;
  part: UserTextPart;
}

function fileUrls(text: string): Found[] {
  const found: Found[] = [];
  for (const m of text.matchAll(FILE_URL)) {
    const raw = m[0].replace(TRAILING, '');
    const path = localPathOf(raw);
    if (path)
      found.push({ start: m.index, end: m.index + raw.length, part: { kind: 'path', path } });
  }
  return found;
}

/** Your message as text, paths (file URLs and Windows paths) and web
 *  addresses (http/https), in order; the text around them is kept exactly,
 *  line breaks and the punctuation after a link included. */
export function userTextParts(text: string): UserTextPart[] {
  const found: Found[] = [
    ...findWebUrls(text).map(({ start, end, text, href }) => ({
      start,
      end,
      part: { kind: 'url' as const, text, href },
    })),
    ...fileUrls(text),
    ...findWindowsPaths(text).map(({ start, end, text: path }) => ({
      start,
      end,
      part: { kind: 'path' as const, path },
    })),
  ].sort((a, b) => a.start - b.start);
  const parts: UserTextPart[] = [];
  let at = 0;
  for (const f of found) {
    if (f.start < at) continue;
    if (f.start > at) parts.push({ kind: 'text', text: text.slice(at, f.start) });
    parts.push(f.part);
    at = f.end;
  }
  if (at < text.length) parts.push({ kind: 'text', text: text.slice(at) });
  return parts;
}
