import type { ChatItem } from '../../../core/src/messages.js';
import type { AgentView } from '../views/agentViews.js';

/**
 * A conversation as rows: a run of tool notes collapses into one line; an
 * agent Jarvis opened is a thread line of its own; and «Nuevo» marks where
 * what came after you last looked starts.
 */
export type Row =
  | { kind: 'msg'; item: ChatItem }
  | { kind: 'tools'; key: string; items: ChatItem[] }
  | { kind: 'thread'; key: string; nick: string; at?: number }
  | { kind: 'new'; key: string };

/** «Abrió a «penta»» (agentChat.ts officeToolLine): the nickname. */
const LAUNCH = /^Abrió a «(.+)»$/;

export function launchedNick(text: string): string | undefined {
  return text.match(LAUNCH)?.[1];
}

/** Where «Nuevo» goes: the first answer or note after `seen`, and only
 *  when something you had seen stays above it. */
export function firstNewIndex(items: readonly ChatItem[], seen: number | undefined): number {
  if (seen === undefined) return -1;
  const i = items.findIndex(
    (it) => it.role !== 'user' && it.role !== 'tool' && it.at !== undefined && it.at > seen,
  );
  const older = items.slice(0, Math.max(i, 0)).some((it) => it.at !== undefined && it.at <= seen);
  return i > 0 && older ? i : -1;
}

export function rowsOf(items: readonly ChatItem[], seen?: number): Row[] {
  const rows: Row[] = [];
  const newAt = firstNewIndex(items, seen);
  items.forEach((item, i) => {
    if (i === newAt) rows.push({ kind: 'new', key: `new:${item.id}` });
    const last = rows[rows.length - 1];
    const nick = item.role === 'tool' ? launchedNick(item.text) : undefined;
    if (nick !== undefined) rows.push({ kind: 'thread', key: item.id, nick, at: item.at });
    else if (item.role === 'tool' && last?.kind === 'tools') last.items.push(item);
    else if (item.role === 'tool') rows.push({ kind: 'tools', key: item.id, items: [item] });
    else rows.push({ kind: 'msg', item });
  });
  return rows;
}

/** What an agent is on, for the label above its answers: its task in
 *  progress, else its ticket. */
export function taskOf(view: Pick<AgentView, 'tasks' | 'ticket'>): string | undefined {
  return view.tasks.find((t) => t.status === 'in_progress')?.subject ?? view.ticket;
}

/** The label above an answer: Jarvis as itself; any other, «apodo · tarea». */
export function authorOf(
  view: Pick<AgentView, 'name' | 'tasks' | 'ticket' | 'supervision'>,
): string {
  if (view.supervision?.kind === 'all') return view.name;
  const task = taskOf(view);
  return task ? `${view.name} · ${task}` : view.name;
}
