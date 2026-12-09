import type { ChatItem } from '../../../core/src/messages.js';
import type { AgentView } from '../views/agentViews.js';

/**
 * A conversation as rows: a run of tool notes collapses into one line; an
 * agent Jarvis opened is a thread line of its own, and what he did with
 * another agent (wrote to it, closed it, read it, passed it something) is a
 * quiet line naming it; and «Nuevo» marks where what came after you last
 * looked starts.
 */
export type Row =
  | { kind: 'msg'; item: ChatItem }
  | { kind: 'tools'; key: string; items: ChatItem[] }
  | { kind: 'thread'; key: string; nick: string; at?: number }
  | ({ kind: 'agent'; key: string; at?: number } & AgentEvent)
  | { kind: 'new'; key: string };

/** What Jarvis did with an agent: «verb «nick»», and for a hand-over the
 *  second agent («Le pasó a «X» lo de «Y»»). */
export interface AgentEvent {
  verb: string;
  nick: string;
  then?: { verb: string; nick: string };
}

/** «Abrió a «penta»» (agentChat.ts officeToolLine): the nickname. */
const LAUNCH = /^Abrió a «(.+)»$/;

export function launchedNick(text: string): string | undefined {
  return text.match(LAUNCH)?.[1];
}

/** The other lines of agentChat.ts officeToolLine that name an agent. */
const ONE_AGENT = /^(Le escribió a|Cerró a|Leyó lo último de) «(.+)»$/;
const HAND_OVER = /^(Le pasó a) «(.+?)» (lo de) «(.+)»$/;

export function agentEvent(text: string): AgentEvent | undefined {
  const pass = text.match(HAND_OVER);
  if (pass) return { verb: pass[1], nick: pass[2], then: { verb: pass[3], nick: pass[4] } };
  const one = text.match(ONE_AGENT);
  return one ? { verb: one[1], nick: one[2] } : undefined;
}

/** A tool line as its own row, if it is one (an opened agent, or what
 *  Jarvis did with one); undefined folds it with the other tools. */
function eventRow(item: ChatItem): Row | undefined {
  if (item.role !== 'tool') return undefined;
  const nick = launchedNick(item.text);
  if (nick !== undefined) return { kind: 'thread', key: item.id, nick, at: item.at };
  const event = agentEvent(item.text);
  return event && { kind: 'agent', key: item.id, at: item.at, ...event };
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
    const event = eventRow(item);
    if (event) rows.push(event);
    else if (item.role === 'tool' && last?.kind === 'tools') last.items.push(item);
    else if (item.role === 'tool') rows.push({ kind: 'tools', key: item.id, items: [item] });
    else rows.push({ kind: 'msg', item });
  });
  return rows;
}

/** What Jarvis did rather than said: thread, agent and tool lines. */
export function isEventRow(row: Row): boolean {
  return row.kind === 'thread' || row.kind === 'agent' || row.kind === 'tools';
}

/** «Sólo mensajes» hides what Jarvis did; messages and «Nuevo» stay. */
export function shownRows(rows: readonly Row[], onlyMessages: boolean): Row[] {
  return onlyMessages ? rows.filter((r) => !isEventRow(r)) : [...rows];
}

const isYours = (row: Row | undefined) => row?.kind === 'msg' && row.item.role === 'user';

/** Whether the last row that is not an event is one of your messages. */
export function endsWithYours(rows: readonly Row[]): boolean {
  for (let i = rows.length - 1; i >= 0; i--) {
    if (!isEventRow(rows[i])) return isYours(rows[i]);
  }
  return false;
}

/** Space above a row: a new turn (an answer, a note, «Nuevo», your first
 *  message after one of those) gets air; the rest of a run stays close. */
export type RowGap = 'none' | 'turn' | 'group';

/** A row as drawn: its space above, and for one of yours whether it carries
 *  the hour and ✓ (only the last of a run: what Jarvis did with agents in
 *  between does not break the run). */
export interface LaidRow {
  row: Row;
  gap: RowGap;
  meta: boolean;
}

/**
 * Lays out the rows; `continues` says more of yours follow right after them
 * (messages still going out), so the run's last one is not among them.
 */
export function layoutRows(rows: readonly Row[], continues = false): LaidRow[] {
  // For each row, whether the next non-event row after it is yours.
  const nextYours: boolean[] = [];
  let ahead = continues;
  for (let i = rows.length - 1; i >= 0; i--) {
    nextYours[i] = ahead;
    if (!isEventRow(rows[i])) ahead = isYours(rows[i]);
  }
  let behind = false;
  return rows.map((row, i) => {
    const yours = isYours(row);
    const gap: RowGap = i === 0 ? 'none' : isEventRow(row) || (yours && behind) ? 'group' : 'turn';
    if (!isEventRow(row)) behind = yours;
    return { row, gap, meta: yours && !nextYours[i] };
  });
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
