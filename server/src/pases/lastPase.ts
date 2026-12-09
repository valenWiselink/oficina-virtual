/**
 * The last run of the production-release tool (wiselink-pases), read from the
 * summary it writes after every run: `<folder>/resultados/ULTIMO.md`. The
 * folder is the user's choice in Ajustes (none by default: a coworker without
 * that tool sees nothing). Read only; the page gets a few lines, not the file.
 */

import type { LastPaseInfo, LastPaseOutcome } from '../../../core/src/messages.js';

const PENDING_MAX = 5;
const LINE_MAX = 240;

/** «SALIÓ BIEN» → «Salió bien». */
function sentenceCase(text: string): string {
  const lower = text.toLocaleLowerCase('es');
  return lower.charAt(0).toLocaleUpperCase('es') + lower.slice(1);
}

/** Markdown out of a line: bold, code and links read as plain text. */
function plain(line: string): string {
  return line
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .trim()
    .slice(0, LINE_MAX);
}

export function outcomeOf(said: string): LastPaseOutcome {
  const text = said.toLocaleLowerCase('es');
  if (text.includes('en seco')) return text.includes('problema') ? 'dry-problems' : 'dry-ok';
  if (text.includes('falló') || text.includes('fallo') || text.includes('atrás')) return 'failed';
  if (text.includes('bien')) return 'ok';
  return 'unknown';
}

/** The bullets of one `## <heading>` section (the heading matched by its start). */
function bullets(lines: string[], heading: string): string[] {
  const start = lines.findIndex((l) => l.startsWith(`## ${heading}`));
  if (start < 0) return [];
  const out: string[] = [];
  for (const line of lines.slice(start + 1)) {
    if (line.startsWith('## ')) break;
    const item = /^\s*[-*]\s+(.*)$/.exec(line);
    if (item) out.push(plain(item[1]));
  }
  return out;
}

/** What the sidebar shows of ULTIMO.md; undefined when it is not one. */
export function parseLastPase(markdown: string, at: number): LastPaseInfo | undefined {
  const lines = markdown.split(/\r?\n/);
  const head = /^#\s+(.+)$/.exec(lines.find((l) => l.startsWith('# ')) ?? '');
  if (!head) return undefined;
  const split = head[1].lastIndexOf(' · ');
  const title = split > 0 ? head[1].slice(0, split) : head[1];
  const said = split > 0 ? head[1].slice(split + 3) : '';
  const scope = /\(([^)]*)\)/.exec(title)?.[1];
  const date = /(\d{1,2}\/\d{1,2})/.exec(title)?.[1];
  const pending = bullets(lines, 'Queda para');
  const problems = bullets(lines, 'Problemas');
  return {
    title: plain(title),
    outcome: outcomeOf(said),
    outcomeText: said ? sentenceCase(plain(said)) : '',
    at,
    ...(date ? { date } : {}),
    ...(scope ? { scope: plain(scope) } : {}),
    pending: pending.slice(0, PENDING_MAX),
    problems: problems.length,
  };
}
