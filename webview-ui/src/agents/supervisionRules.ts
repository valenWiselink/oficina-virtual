/**
 * Supervisors: which agents a supervisor looks after. "Elegidos" is the list
 * picked in the dialog; "todos" the office works out. (A supervisor of a
 * workspace, from before workspaces went on 2026-12-08, keeps its team on the
 * server and shows here as "elegidos".) Pure, so it is tested without a DOM.
 */
export type SupervisionScope = { kind: 'none' } | { kind: 'agents' } | { kind: 'all' };

export interface TeamCandidate {
  id: number;
  /** The folder it works in (shown beside its name). */
  dir?: string;
  /** Its session id when known (what the office keys teams by). */
  key: string;
  supervision?: { kind: string };
}

/** The supervisor of everyone is Jarvis: it also opens, closes and connects
 *  agents (server/src/supervisors/jarvis.ts). The name it gets by default. */
export const JARVIS_NAME = 'Jarvis';

/** The name a launch takes when its supervision changes: an unnamed
 *  supervisor of everyone becomes Jarvis, and stops being so if it changes. */
export function nicknameForScope(nickname: string, scope: SupervisionScope): string {
  if (scope.kind === 'all') return nickname.trim() ? nickname : JARVIS_NAME;
  return nickname === JARVIS_NAME ? '' : nickname;
}

const SESSION_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** It supervises others (a supervisor is never on anyone's team). */
export const isSupervisor = (a: { supervision?: { kind: string } }): boolean =>
  !!a.supervision && a.supervision.kind !== 'none';

/** Who can be on a team: agents with a session, not supervisors, not itself. */
export function teamCandidates<T extends TeamCandidate>(
  agents: readonly T[],
  supervisorId: number,
): T[] {
  return agents.filter((a) => a.id !== supervisorId && !isSupervisor(a) && SESSION_ID.test(a.key));
}
