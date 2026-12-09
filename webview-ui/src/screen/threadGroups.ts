import { isWorking } from '../nucleo/nucleoRules.js';
import type { AgentView } from '../views/agentViews.js';
import { callsForYou } from '../views/controlRules.js';
import { byLatest } from '../views/unread.js';

/**
 * The threads panel (stage 4 of the redesign, 2026-12-08): every office
 * agent in one group by what it needs. «Te necesita» holds who waits on you
 * (a permission, a question); «En marcha», who works; «En pausa», who waits
 * for nothing; «Terminados hoy», who finished today (folded).
 */
export interface ThreadGroups {
  needs: AgentView[];
  working: AgentView[];
  paused: AgentView[];
  doneToday: AgentView[];
}

const startOfDay = (now: number) => {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

export function groupThreads(views: readonly AgentView[], now: number): ThreadGroups {
  const groups: ThreadGroups = { needs: [], working: [], paused: [], doneToday: [] };
  const today = startOfDay(now);
  for (const v of views) {
    if (callsForYou(v)) groups.needs.push(v);
    else if (isWorking(v) || v.askingSupervisor) groups.working.push(v);
    else if (v.kind === 'done' && (v.lastRecordAt === undefined || v.lastRecordAt >= today)) {
      groups.doneToday.push(v);
    } else groups.paused.push(v);
  }
  groups.working.sort(byLatest);
  groups.paused.sort(byLatest);
  groups.doneToday.sort(byLatest);
  return groups;
}

/** «Hilos · N»: what waits on you, agents and asks together. */
export function needsCount(groups: Pick<ThreadGroups, 'needs'>, asks: number): number {
  return groups.needs.length + asks;
}

/** «2 min», «1 h», «ayer», «13/11»: how long since it last wrote. */
export function sinceText(at: number | undefined, now: number): string {
  if (at === undefined) return '';
  const min = Math.floor((now - at) / 60_000);
  if (min < 1) return 'recién';
  if (min < 60) return `${min} min`;
  if (at >= startOfDay(now)) return `${Math.floor(min / 60)} h`;
  if (at >= startOfDay(now) - 86_400_000) return 'ayer';
  const d = new Date(at);
  return `${d.getDate()}/${d.getMonth() + 1}`;
}
