import { createContext, useContext } from 'react';

import type { AgentView } from './agentViews.js';

/** Every agent's view, for what deep inside a chat names another agent (the
 *  thread line of one Jarvis opened). App provides it. */
export const AgentsContext = createContext<readonly AgentView[]>([]);

export function useAgentNamed(name: string): AgentView | undefined {
  const views = useContext(AgentsContext);
  const lower = name.toLocaleLowerCase();
  return views.find((v) => v.name.toLocaleLowerCase() === lower);
}
