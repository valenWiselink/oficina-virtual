import { pickDiversePalette } from '../../../core/src/paletteUtils.js';
import { PALETTE_COUNT } from '../constants.js';

/** What a tool did, as the agent's activity rows show it. */
export interface ToolActivity {
  toolId: string;
  status: string;
  done: boolean;
  permissionWait?: boolean;
}

/** One agent (or sub-agent) as the office knows it: no seat, no sprite. */
export interface AgentRecord {
  id: number;
  /** Its colour (one of PALETTE_COUNT) and a hue shift for repeats. */
  palette: number;
  hueShift: number;
  /** Working right now. */
  isActive: boolean;
  /** The tool it runs, or null. */
  currentTool: string | null;
  /** It asks permission, or finished its turn (waiting). */
  bubbleType: 'permission' | 'waiting' | null;
  /** Only with bubbleType 'waiting': it waits on you, not just done. */
  waitingAwaitingInput?: boolean;
  isSubagent: boolean;
  parentAgentId: number | null;
  /** The directory it works in (multi-root offices). */
  directoryName?: string;
  /** Adopted from outside: no terminal of its own here. */
  isHeadless?: boolean;
  teamName?: string;
  agentName?: string;
  isTeamLead?: boolean;
  leadAgentId?: number;
  teamUsesTmux?: boolean;
  /** Tokens in its context as of its newest turn; 0 until reported. */
  contextTokens: number;
  maxContextTokens: number;
  model?: string;
  spend?: { input: number; cacheRead: number; cacheWrite: number; output: number };
}

function record(id: number, palette: number, hueShift: number): AgentRecord {
  return {
    id,
    palette,
    hueShift,
    isActive: false,
    currentTool: null,
    bubbleType: null,
    isSubagent: false,
    parentAgentId: null,
    contextTokens: 0,
    maxContextTokens: 0,
  };
}

/**
 * Every agent in the office and its sub-agents, by id — what the views,
 * the terminal tabs and the permission cards read. It replaced the pixel
 * office's OfficeState (2026-12-08): the same calls, without seats, paths,
 * pets or a layout. A removed agent goes at once (nothing animates it out).
 */
export class AgentRegistry {
  readonly characters = new Map<number, AgentRecord>();
  /** "parentId:toolId" → sub-agent id (negative). */
  private readonly subagentIdMap = new Map<string, number>();
  /** Sub-agent id → who launched it. */
  readonly subagentMeta = new Map<number, { parentAgentId: number; parentToolId: string }>();
  private nextSubagentId = -1;

  private _selectedAgentId: number | null = null;
  private readonly selectionListeners = new Set<(id: number | null) => void>();
  get selectedAgentId(): number | null {
    return this._selectedAgentId;
  }
  set selectedAgentId(id: number | null) {
    if (this._selectedAgentId === id) return;
    this._selectedAgentId = id;
    for (const listener of this.selectionListeners) listener(id);
  }
  /** Observe the selected agent (the card bar highlights it). */
  subscribeSelection(listener: (id: number | null) => void): () => void {
    this.selectionListeners.add(listener);
    return () => this.selectionListeners.delete(listener);
  }

  /** A colour the fewest agents wear. */
  private pickPalette(): { palette: number; hueShift: number } {
    const counts = new Array<number>(PALETTE_COUNT).fill(0);
    for (const a of this.characters.values()) {
      if (!a.isSubagent && a.palette < PALETTE_COUNT) counts[a.palette]++;
    }
    return pickDiversePalette(PALETTE_COUNT, counts);
  }

  addAgent(id: number, palette?: number, hueShift?: number, directoryName?: string): void {
    if (this.characters.has(id)) return;
    const look = palette !== undefined ? { palette, hueShift: hueShift ?? 0 } : this.pickPalette();
    const a = record(id, look.palette, look.hueShift);
    if (directoryName) a.directoryName = directoryName;
    this.characters.set(id, a);
  }

  removeAgent(id: number): void {
    if (!this.characters.delete(id)) return;
    if (this.selectedAgentId === id) this.selectedAgentId = null;
  }

  /** Select an agent (a card tap). No-op for an unknown one. */
  selectAndFollow(id: number): void {
    if (this.characters.has(id)) this.selectedAgentId = id;
  }

  /** The agent that owns `id`'s terminal: a sub-agent's parent, else itself. */
  terminalOwnerOf(id: number): number {
    return this.subagentMeta.get(id)?.parentAgentId ?? id;
  }

  addSubagent(parentAgentId: number, parentToolId: string): number {
    const key = `${parentAgentId}:${parentToolId}`;
    const known = this.subagentIdMap.get(key);
    if (known !== undefined) return known;
    const id = this.nextSubagentId--;
    const parent = this.characters.get(parentAgentId);
    const a = record(id, parent?.palette ?? 0, parent?.hueShift ?? 0);
    a.isSubagent = true;
    a.parentAgentId = parentAgentId;
    this.characters.set(id, a);
    this.subagentIdMap.set(key, id);
    this.subagentMeta.set(id, { parentAgentId, parentToolId });
    return id;
  }

  private dropSubagent(key: string, id: number): void {
    this.characters.delete(id);
    this.subagentIdMap.delete(key);
    this.subagentMeta.delete(id);
    if (this.selectedAgentId === id) this.selectedAgentId = null;
  }

  removeSubagent(parentAgentId: number, parentToolId: string): void {
    const key = `${parentAgentId}:${parentToolId}`;
    const id = this.subagentIdMap.get(key);
    if (id !== undefined) this.dropSubagent(key, id);
  }

  removeAllSubagents(parentAgentId: number): void {
    for (const [key, id] of [...this.subagentIdMap]) {
      if (this.subagentMeta.get(id)?.parentAgentId === parentAgentId) this.dropSubagent(key, id);
    }
  }

  getSubagentId(parentAgentId: number, parentToolId: string): number | null {
    return this.subagentIdMap.get(`${parentAgentId}:${parentToolId}`) ?? null;
  }

  setAgentActive(id: number, active: boolean): void {
    const a = this.characters.get(id);
    if (a) a.isActive = active;
  }

  setAgentTool(id: number, tool: string | null): void {
    const a = this.characters.get(id);
    if (a) a.currentTool = tool;
  }

  showPermissionBubble(id: number): void {
    const a = this.characters.get(id);
    if (a) a.bubbleType = 'permission';
  }

  clearPermissionBubble(id: number): void {
    const a = this.characters.get(id);
    if (a?.bubbleType === 'permission') a.bubbleType = null;
  }

  showWaitingBubble(id: number, awaitingInput = false): void {
    const a = this.characters.get(id);
    if (!a) return;
    a.bubbleType = 'waiting';
    a.waitingAwaitingInput = awaitingInput;
  }

  setTeamInfo(
    id: number,
    teamName?: string,
    agentName?: string,
    isTeamLead?: boolean,
    leadAgentId?: number,
    teamUsesTmux?: boolean,
  ): void {
    const a = this.characters.get(id);
    if (!a) return;
    a.teamName = teamName;
    a.agentName = agentName;
    a.isTeamLead = isTeamLead;
    a.leadAgentId = leadAgentId;
    if (teamUsesTmux !== undefined) a.teamUsesTmux = teamUsesTmux;
    // A teammate is not headless: its lead's terminal is its own.
    if (leadAgentId !== undefined) a.isHeadless = false;
  }

  setHeadless(id: number, headless: boolean): void {
    const a = this.characters.get(id);
    if (a) a.isHeadless = headless;
  }

  setAgentContext(
    id: number,
    contextTokens: number,
    maxContextTokens: number,
    usage: Pick<AgentRecord, 'model' | 'spend'> = {},
  ): void {
    const a = this.characters.get(id);
    if (!a) return;
    a.contextTokens = contextTokens;
    a.maxContextTokens = maxContextTokens;
    if (usage.model) a.model = usage.model;
    if (usage.spend) a.spend = usage.spend;
  }

  /** A new colour for an agent ("Editar"); its sub-agents take it too. */
  setAgentAppearance(id: number, palette: number, hueShift: number): void {
    const a = this.characters.get(id);
    if (!a) return;
    a.palette = palette;
    a.hueShift = hueShift;
    for (const [subId, meta] of this.subagentMeta) {
      const sub = meta.parentAgentId === id ? this.characters.get(subId) : undefined;
      if (sub) {
        sub.palette = palette;
        sub.hueShift = hueShift;
      }
    }
  }
}
