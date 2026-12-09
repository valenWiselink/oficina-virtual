/** What a card (Núcleo, a terminal header, Jarvis's chat) lets you do with an
 *  agent. A read-only viewer only gets onSelect: the server refuses the rest. */
export interface AgentActions {
  onSelect: (id: number) => void;
  onAllow?: (requestId: string) => void;
  onDeny?: (requestId: string) => void;
  onAdopt?: (id: number) => void;
  onHandOff?: (id: number) => void;
  /** Pass its latest answer straight to another agent. */
  onHandOffTo?: (fromId: number, toId: number) => void;
  onClose?: (id: number) => void;
  /** Name, colour, model and effort (agents/useEditAgent.tsx). */
  onEdit?: (id: number) => void;
  /** You handled what its finished turn left you ("te toca"). */
  onYourTurnDone?: (turnId: string) => void;
  /** Show its terminal (not its chat): where a permission the office no
   *  longer holds is answered. */
  onOpenTerminal?: (id: number) => void;
}
