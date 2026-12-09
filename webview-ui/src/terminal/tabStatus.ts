import type { AgentKind } from '../views/agentViews.js';

/** An agent's terminal state: as the threads show it (same colour), or the
 *  drawer-owned "connection broken". */
export type TabStatus = AgentKind | 'disconnected';
