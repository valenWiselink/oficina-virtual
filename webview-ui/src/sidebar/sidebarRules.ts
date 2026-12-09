import type {
  LastPase,
  LastPaseOutcome,
  Meeting,
  OpenPr,
  OpenPrsList,
} from '../../../core/src/messages.js';
import { meetingDays, meetingState } from '../meetings/meetingsView.js';

/** Below this office width the sidebar is not docked (it opens over the chat). */
export const SIDEBAR_DOCK_PX = 1100;
/** Rows each section shows; the rest is one line («y 2 más»). */
export const MEETING_ROWS = 5;
export const ARTIFACT_ROWS = 4;
export const PR_ROWS = 4;

const OUTCOMES: readonly LastPaseOutcome[] = ['ok', 'failed', 'dry-ok', 'dry-problems', 'unknown'];
const CHECKS: readonly OpenPr['checks'][] = ['ok', 'failing', 'pending', 'none'];

const isRecord = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v);

function readPr(v: unknown): OpenPr | null {
  if (!isRecord(v)) return null;
  const { url, number, repo, title, draft, checks, reviewRequested, updatedAt } = v;
  if (typeof url !== 'string' || !url.startsWith('https://github.com/')) return null;
  if (typeof number !== 'number' || typeof repo !== 'string' || typeof title !== 'string') {
    return null;
  }
  return {
    url,
    number,
    repo,
    title,
    draft: draft === true,
    checks: CHECKS.includes(checks as OpenPr['checks']) ? (checks as OpenPr['checks']) : 'none',
    reviewRequested: reviewRequested === true,
    updatedAt: typeof updatedAt === 'number' ? updatedAt : 0,
  };
}

export function readOpenPrsMessage(msg: Record<string, unknown>): OpenPrsList | null {
  if (msg.type !== 'openPrs') return null;
  const prs = Array.isArray(msg.prs)
    ? msg.prs.map(readPr).filter((p): p is OpenPr => p !== null)
    : [];
  return { type: 'openPrs', available: msg.available === true, prs };
}

export function readLastPaseMessage(msg: Record<string, unknown>): LastPase | null {
  if (msg.type !== 'lastPase') return null;
  const out: LastPase = { type: 'lastPase' };
  if (typeof msg.folder === 'string' && msg.folder) out.folder = msg.folder;
  const p = msg.pase;
  if (isRecord(p) && typeof p.title === 'string' && typeof p.at === 'number') {
    out.pase = {
      title: p.title,
      outcome: OUTCOMES.includes(p.outcome as LastPaseOutcome)
        ? (p.outcome as LastPaseOutcome)
        : 'unknown',
      outcomeText: typeof p.outcomeText === 'string' ? p.outcomeText : '',
      at: p.at,
      ...(typeof p.date === 'string' ? { date: p.date } : {}),
      ...(typeof p.scope === 'string' ? { scope: p.scope } : {}),
      pending: Array.isArray(p.pending)
        ? p.pending.filter((s): s is string => typeof s === 'string')
        : [],
      problems: typeof p.problems === 'number' ? p.problems : 0,
    };
  }
  return out;
}

/** «Hoy, miércoles 9»: today's heading names the day, the others stay short. */
export function dayHeading(label: string, now: number): string {
  if (label !== 'Hoy') return label;
  const d = new Date(now);
  const weekday = d.toLocaleDateString('es-AR', { weekday: 'long' });
  return `Hoy, ${weekday} ${d.getDate()}`;
}

export interface SidebarMeetingDay {
  heading: string;
  meetings: Array<{ meeting: Meeting; next: boolean; live: boolean }>;
}

/**
 * Today and the next days, at most MEETING_ROWS rows in all; the next one to
 * be at (not a quiet one) is marked. `hidden` is what did not fit.
 */
export function sidebarMeetings(
  meetings: Meeting[],
  now: number,
): { days: SidebarMeetingDay[]; hidden: number } {
  const days = meetingDays(meetings, now);
  const next = days.flatMap((d) => d.meetings).find((m) => !m.quiet);
  let left = MEETING_ROWS;
  let hidden = 0;
  const out: SidebarMeetingDay[] = [];
  for (const day of days) {
    const shown = day.meetings.slice(0, Math.max(0, left));
    hidden += day.meetings.length - shown.length;
    left -= shown.length;
    if (shown.length === 0) continue;
    out.push({
      heading: dayHeading(day.label, now),
      meetings: shown.map((meeting) => ({
        meeting,
        next: meeting === next,
        live: meetingState(meeting, now) === 'live',
      })),
    });
  }
  return { days: out, hidden };
}

/** What a PR's second line says: where it is and what it waits on. */
export function prMeta(pr: OpenPr): string {
  const parts = [`${pr.repo.split('/').pop() ?? pr.repo} #${pr.number}`];
  if (pr.reviewRequested) parts.push('te piden revisión');
  else if (pr.draft) parts.push('borrador');
  if (pr.checks === 'failing') parts.push('CI en rojo');
  else if (pr.checks === 'pending') parts.push('CI corriendo');
  else if (pr.checks === 'ok' && !pr.draft) parts.push('CI en verde');
  return parts.join(' · ');
}

/** Reviews asked of you first, then yours with red CI, then the rest; drafts last. */
export function sortPrs(prs: OpenPr[]): OpenPr[] {
  const rank = (p: OpenPr) =>
    p.reviewRequested ? 0 : p.draft ? 3 : p.checks === 'failing' ? 1 : 2;
  return [...prs].sort((a, b) => rank(a) - rank(b) || b.updatedAt - a.updatedAt);
}

export type PaseTone = 'ok' | 'bad' | 'calm';

export function paseTone(outcome: LastPaseOutcome): PaseTone {
  if (outcome === 'ok' || outcome === 'dry-ok') return 'ok';
  if (outcome === 'failed' || outcome === 'dry-problems') return 'bad';
  return 'calm';
}

/** «1 cosa queda para vos», «3 cosas quedan para vos». */
export function pendingLine(pending: readonly string[]): string | null {
  if (pending.length === 0) return null;
  return pending.length === 1 ? '1 cosa queda para vos' : `${pending.length} cosas quedan para vos`;
}
