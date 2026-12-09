import type { AgentView } from './agentViews.js';

/**
 * Only the agents that run in the office (in one of its own terminals).
 * Sessions from VS Code or the desktop app stay on the board and in Jarvis's
 * `equipo`, not on the screens built around the office: there were many,
 * and old (2026-11-16), and the office cannot bring them in.
 */
export function inOfficeOnly<T extends Pick<AgentView, 'canSetRun'>>(views: readonly T[]): T[] {
  return views.filter((v) => v.canSetRun);
}
