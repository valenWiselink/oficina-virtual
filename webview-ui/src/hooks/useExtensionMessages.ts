import { useCallback, useEffect, useRef, useState } from 'react';

import type { ClaudeStatus, HooksConsentRequest } from '../../../core/src/messages.js';
import type { AgentRegistry, ToolActivity } from '../agents/agentRegistry.js';
import {
  extractToolName,
  isSubagentToolName,
  setProviderCapabilities,
} from '../agents/toolUtils.js';
import { isSupervised } from '../identity/identityStore.js';
import { applySavedSound, officeSounds, playPermissionSound } from '../notificationSound.js';
import { isBrowserRuntime } from '../runtime.js';
import { setClaudeLook } from '../terminal/terminalLook.js';
import { transport } from '../transport/index.js';

/**
 * A Headless agent is one the office adopted from outside (`claude -p`, a session
 * picked up by Watch All Sessions) and therefore has no terminal to focus. Its
 * character renders translucent so it reads as untouchable at a glance.
 *
 * Standalone is exempt: that adapter has no terminals at all, so every agent
 * would qualify and the cue would distinguish nothing.
 */
const isHeadlessAgent = (isExternal: boolean | undefined): boolean =>
  isExternal === true && !isBrowserRuntime;

export interface SubagentCharacter {
  id: number;
  parentAgentId: number;
  parentToolId: string;
  label: string;
}

export interface Directory {
  name: string;
  path: string;
  /** Where the entry came from. Host-contributed entries (VS Code's workspace
   *  folders, standalone's start directory) are read-only in the office. */
  source: 'user' | 'host';
}

/** A refused saveDirectory, shown inline in the Directory modal. `seq` rises
 *  with every rejection so a repeat of the same one still reads as new. */
export interface DirectoryRejection {
  path: string;
  reason: string;
  seq: number;
}

/** An accepted saveDirectory, acked to this office alone: the entry as the host
 *  stored it (its name may not be anything this office typed). `seq` rises with
 *  every ack, like DirectoryRejection's. */
export interface DirectorySaved {
  directory: Directory;
  seq: number;
}

interface ExtensionMessageState {
  agents: number[];
  selectedAgent: number | null;
  agentTools: Record<number, ToolActivity[]>;
  agentStatuses: Record<number, string>;
  /** Agents whose last turn ended awaiting user input (vs a plain done). */
  agentAwaitingInput: Record<number, boolean>;
  /** Latch: true once an agent has had any activity (first tool or status). */
  agentSeenActivity: Record<number, boolean>;
  subagentTools: Record<number, Record<string, ToolActivity[]>>;
  subagentCharacters: SubagentCharacter[];
  /** The server sent the agents it has (officeReady): the page can show. */
  layoutReady: boolean;
  directories: Directory[];
  /** Last refused saveDirectory/removeDirectory. The Directory modal shows it
   *  inline. */
  directoryRejection: DirectoryRejection | null;
  /** Last accepted saveDirectory from this office: what closes the modal and
   *  keys its Area mapping. */
  directorySaved: DirectorySaved | null;
  /** Paths the host recovered from past sessions, offered as taps in the
   *  Directory modal. Refreshed every time the modal asks. */
  directorySuggestions: string[];
  watchAllSessions: boolean;
  setWatchAllSessions: (v: boolean) => void;
  hooksEnabled: boolean;
  setHooksEnabled: (v: boolean) => void;
  /** Actual install state per provider (hooksStatus messages) — absent/false
   *  while first-run consent is pending, unlike hooksEnabled which defaults
   *  true. Keyed by providerId; today's Settings checkbox reads 'claude'. */
  hooksInstalled: Record<string, boolean>;
  /** Bumped per provider on every hooksStatus message. `hooksInstalled` alone cannot say "the server answered": a
   *  failed install re-reports the `false` already held, so no effect runs. The Intro needs the ARRIVAL to tell a
   *  pending install from a failed one, per provider — A's status is never a verdict on B's install. */
  hooksStatusSeq: Record<string, number>;
  hooksInfoShown: boolean;
  /** First-run consent ask (hooksConsentRequest). Non-null while the server waits on an answer; carries the provider
   *  and the server's exact disclosure copy, so the consent step renders the terms being approved with no client
   *  duplicate to drift. Cleared on answer/dismissal, and by a matching provider's hooksStatus installed=true. */
  consentRequest: HooksConsentRequest | null;
  dismissConsentRequest: (providerId: string | null) => void;
  /** Whether claude answers on the host (null until the server says). */
  claudeStatus: ClaudeStatus | null;
  /** Persisted permission posture for this host; the host applies it at launch. */
  bypassPermissions: boolean;
  setBypassPermissions: (v: boolean) => void;
  /** Whether the host lists its own Directories (workspace folders / start directory). */
  showHostDirectories: boolean;
  setShowHostDirectories: (v: boolean) => void;
  /** A read-only office (standalone without the server token): every change it
   *  sends is refused, so the UI hides the controls that would send one. */
  officeReadOnly: boolean;
  // Terminal (standalone only; always false/empty under VS Code, which owns its
  // own terminals and never sends these messages)
  terminalAvailable: boolean;
  terminalUnavailableReason: string | null;
  /** Agent ids with a live server-side PTY, in the order they opened. */
  terminalAgentIds: number[];
}

/** Drop one key from a keyed-by-agent record without touching identity when
 *  the key is absent (so React skips the re-render). */
function omitKey<T>(record: Record<number, T>, id: number): Record<number, T> {
  if (!(id in record)) return record;
  const next = { ...record };
  delete next[id];
  return next;
}

/** Each agent's last status, so the "done" sound plays once per turn. */
const lastStatus = new Map<number, string>();

export function useExtensionMessages(getRegistry: () => AgentRegistry): ExtensionMessageState {
  const [agents, setAgents] = useState<number[]>([]);
  const [selectedAgent, setSelectedAgent] = useState<number | null>(null);
  const [agentTools, setAgentTools] = useState<Record<number, ToolActivity[]>>({});
  const [agentStatuses, setAgentStatuses] = useState<Record<number, string>>({});
  const [agentAwaitingInput, setAgentAwaitingInput] = useState<Record<number, boolean>>({});
  const [agentSeenActivity, setAgentSeenActivity] = useState<Record<number, boolean>>({});
  const markSeenActivity = (id: number) =>
    setAgentSeenActivity((prev) => (prev[id] ? prev : { ...prev, [id]: true }));
  const [subagentTools, setSubagentTools] = useState<
    Record<number, Record<string, ToolActivity[]>>
  >({});
  const [subagentCharacters, setSubagentCharacters] = useState<SubagentCharacter[]>([]);
  const [layoutReady, setLayoutReady] = useState(false);
  const [directories, setDirectories] = useState<Directory[]>([]);
  const [directoryRejection, setDirectoryRejection] = useState<DirectoryRejection | null>(null);
  const [directorySaved, setDirectorySaved] = useState<DirectorySaved | null>(null);
  const [directorySuggestions, setDirectorySuggestions] = useState<string[]>([]);
  const [watchAllSessions, setWatchAllSessions] = useState(false);
  const [hooksEnabled, setHooksEnabled] = useState(true);
  const [hooksInstalled, setHooksInstalled] = useState<Record<string, boolean>>({});
  const [hooksStatusSeq, setHooksStatusSeq] = useState<Record<string, number>>({});
  const [hooksInfoShown, setHooksInfoShown] = useState(true);
  // FIFO of pending consent asks, at most one per provider (a re-ask replaces that provider's entry in place). The
  // HEAD is what the Intro renders; answering, dismissing, or mooting it advances to the next provider's ask rather
  // than dropping it — the server sends one request per provider on the same handshake.
  const [consentQueue, setConsentQueue] = useState<HooksConsentRequest[]>([]);
  const consentRequest = consentQueue[0] ?? null;
  const [claudeStatus, setClaudeStatus] = useState<ClaudeStatus | null>(null);
  const [bypassPermissions, setBypassPermissions] = useState(false);
  const [showHostDirectories, setShowHostDirectories] = useState(false);
  // Never sent under VS Code, so it stays false there.
  const [officeReadOnly, setOfficeReadOnly] = useState(false);
  // Terminal control plane (standalone only; the server never sends these in
  // VS Code mode, so terminalAvailable stays false and no terminal UI renders).
  const [terminalAvailable, setTerminalAvailable] = useState(false);
  const [terminalUnavailableReason, setTerminalUnavailableReason] = useState<string | null>(null);
  /** Agent ids with a live PTY, in the order their terminals opened. */
  const [terminalAgentIds, setTerminalAgentIds] = useState<number[]>([]);

  // Live background spawn tools per agent (runInBackground agentToolStart, or a
  // lazily-created watched sub). Their sub-characters outlive the parent's turn:
  // agentToolsClear must NOT remove them — despawning and re-creating moved the
  // character to a new tile every turn. Cleared by subagentClear/agentClosed.
  const backgroundParentToolIdsRef = useRef<Record<number, Set<string>>>({});

  useEffect(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const handler = (msg: any) => {
      const os = getRegistry();

      if (msg.type === 'providerCapabilities') {
        setProviderCapabilities({
          readingTools: msg.readingTools,
          subagentToolNames: msg.subagentToolNames,
        });
        return;
      }

      if (msg.type === 'officeAccess') {
        setOfficeReadOnly(msg.readOnly === true);
        return;
      }

      if (msg.type === 'terminalAvailability') {
        setTerminalAvailable(msg.available as boolean);
        setTerminalUnavailableReason((msg.reason as string | undefined) ?? null);
        return;
      }

      if (msg.type === 'terminalSessionOpened') {
        // Deduped: webviewReady re-announces every live session so a reloaded
        // client rebuilds its tabs, and that can race a live agentCreated.
        const agentId = msg.agentId as number;
        setTerminalAgentIds((prev) => (prev.includes(agentId) ? prev : [...prev, agentId]));
        return;
      }

      if (msg.type === 'terminalSessionClosed') {
        const agentId = msg.agentId as number;
        setTerminalAgentIds((prev) => prev.filter((id) => id !== agentId));
        return;
      }

      if (msg.type === 'officeReady') {
        // Sent right after existingAgents: every agent the server has is in.
        setLayoutReady(true);
      } else if (msg.type === 'agentCreated') {
        const id = msg.id as number;
        const directoryName = msg.directoryName as string | undefined;
        const isTeammate = msg.isTeammate as boolean | undefined;
        const teammateName = msg.teammateName as string | undefined;
        const teammateParentId = msg.parentAgentId as number | undefined;
        const teamName = msg.teamName as string | undefined;
        setAgents((prev) => (prev.includes(id) ? prev : [...prev, id]));
        // Don't auto-select teammates (keep focus on lead)
        if (!isTeammate) {
          setSelectedAgent(id);
        }
        if (isTeammate && teammateParentId !== undefined) {
          // Teammate: the lead's colour and directory (it runs in the lead's
          // workspace). Its name shows via agentName (teamRoleLabel).
          const parentCh = os.characters.get(teammateParentId);
          os.addAgent(id, parentCh?.palette, parentCh?.hueShift, parentCh?.directoryName);
          // Set team metadata on the character
          const ch = os.characters.get(id);
          if (ch) {
            ch.leadAgentId = teammateParentId;
            ch.teamName = teamName ?? parentCh?.teamName;
            ch.agentName = teammateName;
          }
        } else {
          const palette = msg.palette as number | undefined;
          const hueShift = msg.hueShift as number | undefined;
          os.addAgent(id, palette, hueShift, directoryName);
          if (isHeadlessAgent(msg.isExternal as boolean | undefined)) {
            os.setHeadless(id, true);
          }
        }
      } else if (msg.type === 'agentClosed') {
        const id = msg.id as number;
        setAgents((prev) => prev.filter((a) => a !== id));
        setSelectedAgent((prev) => (prev === id ? null : prev));
        // Drop the drawer tab too. terminalSessionClosed normally does this, but
        // an agent can be removed without its PTY ever reporting an exit (e.g.
        // stale cleanup), and a tab for a gone agent would attach to nothing.
        setTerminalAgentIds((prev) => prev.filter((a) => a !== id));
        setAgentTools((prev) => omitKey(prev, id));
        setAgentStatuses((prev) => omitKey(prev, id));
        setAgentAwaitingInput((prev) => omitKey(prev, id));
        setAgentSeenActivity((prev) => omitKey(prev, id));
        setSubagentTools((prev) => omitKey(prev, id));
        // Remove all sub-agent characters belonging to this agent
        delete backgroundParentToolIdsRef.current[id];
        os.removeAllSubagents(id);
        setSubagentCharacters((prev) => prev.filter((s) => s.parentAgentId !== id));
        os.removeAgent(id);
      } else if (msg.type === 'existingAgents') {
        const incoming = msg.agents as number[];
        const meta = (msg.agentMeta || {}) as Record<
          number,
          { palette?: number; hueShift?: number }
        >;
        const directoryNames = (msg.directoryNames || {}) as Record<number, string>;
        const externalAgents = (msg.externalAgents || {}) as Record<number, boolean>;
        for (const id of incoming) {
          if (os.characters.has(id)) continue;
          os.addAgent(id, meta[id]?.palette, meta[id]?.hueShift, directoryNames[id]);
          if (isHeadlessAgent(externalAgents[id])) os.setHeadless(id, true);
        }
        setAgents((prev) => {
          const ids = new Set(prev);
          const merged = [...prev];
          for (const id of incoming) {
            if (!ids.has(id)) {
              merged.push(id);
            }
          }
          return merged.sort((a, b) => a - b);
        });
      } else if (msg.type === 'agentToolStart') {
        const id = msg.id as number;
        const toolId = msg.toolId as string;
        const status = msg.status as string;
        const permissionActive = msg.permissionActive as boolean | undefined;
        markSeenActivity(id);
        setAgentTools((prev) => {
          const list = prev[id] || [];
          if (list.some((t) => t.toolId === toolId)) return prev;
          return {
            ...prev,
            [id]: [
              ...list,
              { toolId, status, done: false, permissionWait: permissionActive || false },
            ],
          };
        });
        const toolName = (msg.toolName as string | undefined) ?? extractToolName(status);
        os.setAgentTool(id, toolName);
        os.setAgentActive(id, true);
        // Don't clear the permission bubble if the hook already confirmed permission is needed
        if (!permissionActive) {
          os.clearPermissionBubble(id);
        }
        // Create sub-agent character for Task/Agent tool subtasks.
        // agentToolStart for Task/Agent is always emitted via JSONL (with the stable
        // toolu_* id), never from the hook path — handlePreToolUse skips these tools.
        // runInBackground routing:
        //   - parent HAS teamName: teammate path (onTeammateDetected) creates the
        //     teammate; we skip here so we don't spawn a ghost sub-agent alongside.
        //   - parent has NO teamName: no teammate path exists, so we must still
        //     create the Subtask sub-character or the background task is invisible.
        const runInBackground = msg.runInBackground as boolean | undefined;
        if (runInBackground) {
          const set = (backgroundParentToolIdsRef.current[id] ??= new Set());
          set.add(toolId);
        }
        // Named spawns are Teammates-to-be: a teammate character will represent
        // them, so never create the Subtask ghost the teammate would replace.
        const isTeammateSpawn = msg.isTeammateSpawn as boolean | undefined;
        const parentChar = os.characters.get(id);
        const parentHasTeam = !!parentChar?.teamName;
        if (
          isSubagentToolName(toolName) &&
          !isTeammateSpawn &&
          (!runInBackground || !parentHasTeam)
        ) {
          const label = status.startsWith('Subtask:') ? status.slice('Subtask:'.length).trim() : '';
          const subId = os.addSubagent(id, toolId);
          setSubagentCharacters((prev) => {
            if (prev.some((s) => s.id === subId)) return prev;
            return [...prev, { id: subId, parentAgentId: id, parentToolId: toolId, label }];
          });
        }
      } else if (msg.type === 'agentToolDone') {
        const id = msg.id as number;
        const toolId = msg.toolId as string;
        setAgentTools((prev) => {
          const list = prev[id];
          if (!list) return prev;
          return {
            ...prev,
            [id]: list.map((t) => (t.toolId === toolId ? { ...t, done: true } : t)),
          };
        });
      } else if (msg.type === 'agentToolsClear') {
        const id = msg.id as number;
        const bgSet = backgroundParentToolIdsRef.current[id];
        setAgentTools((prev) => omitKey(prev, id));
        // Keep sub-tool rows of live background spawns: their sub-characters
        // survive the parent's turn end and stay animated by their own activity.
        setSubagentTools((prev) => {
          const agentSubs = prev[id];
          if (!agentSubs) return prev;
          const kept: Record<string, ToolActivity[]> = {};
          for (const [parentToolId, rows] of Object.entries(agentSubs)) {
            if (bgSet?.has(parentToolId)) kept[parentToolId] = rows;
          }
          const next = { ...prev };
          if (Object.keys(kept).length === 0) {
            delete next[id];
          } else {
            next[id] = kept;
          }
          return next;
        });
        // Remove this agent's sub-agent characters, EXCEPT:
        // - team leads with inline teammates: their sub-agents represent real
        //   teammates, removed only by SubagentStop/subagentClear;
        // - live background spawns: removing + re-creating them on every turn
        //   end teleported the character (subagentClear removes them for real).
        const clearCh = os.characters.get(id);
        const hasInlineTeammates =
          clearCh?.teamName && clearCh?.isTeamLead && !clearCh?.teamUsesTmux;
        if (!hasInlineTeammates) {
          const doomed: string[] = [];
          for (const meta of os.subagentMeta.values()) {
            if (meta.parentAgentId === id && !bgSet?.has(meta.parentToolId)) {
              doomed.push(meta.parentToolId);
            }
          }
          for (const parentToolId of doomed) {
            os.removeSubagent(id, parentToolId);
          }
          setSubagentCharacters((prev) =>
            prev.filter((s) => s.parentAgentId !== id || bgSet?.has(s.parentToolId)),
          );
        }
        os.setAgentTool(id, null);
        os.clearPermissionBubble(id);
      } else if (msg.type === 'agentSelected') {
        const id = msg.id as number;
        setSelectedAgent(id);
      } else if (msg.type === 'agentStatus') {
        const id = msg.id as number;
        const status = msg.status as string;
        markSeenActivity(id);
        setAgentStatuses((prev) => {
          if (status === 'active') return omitKey(prev, id);
          return { ...prev, [id]: status };
        });
        setAgentAwaitingInput((prev) => {
          const awaiting = status === 'waiting' && msg.awaitingInput === true;
          if ((prev[id] ?? false) === awaiting) return prev;
          return { ...prev, [id]: awaiting };
        });
        os.setAgentActive(id, status === 'active');
        const wasWaiting = lastStatus.get(id) === 'waiting';
        lastStatus.set(id, status);
        if (status === 'waiting') {
          os.showWaitingBubble(id, msg.awaitingInput === true);
          // Once per finished turn (the office repeats "waiting"), and only
          // for agents whose news is yours: a supervised one's goes through
          // its supervisor, a meeting member's through its lead. Which sound
          // (or none) is chosen a moment later (turnSounds.ts).
          const teammate = os.characters.get(id)?.leadAgentId !== undefined;
          if (!wasWaiting && !teammate && !isSupervised(id)) officeSounds.turnEnded(id);
        }
      } else if (msg.type === 'agentToolPermission') {
        const id = msg.id as number;
        setAgentTools((prev) => {
          const list = prev[id];
          if (!list) return prev;
          return {
            ...prev,
            [id]: list.map((t) => (t.done ? t : { ...t, permissionWait: true })),
          };
        });
        os.showPermissionBubble(id);
        if (!isSupervised(id)) playPermissionSound();
      } else if (msg.type === 'subagentToolPermission') {
        const id = msg.id as number;
        const parentToolId = msg.parentToolId as string;
        // Show permission bubble on the sub-agent character
        const subId = os.getSubagentId(id, parentToolId);
        if (subId !== null) {
          os.showPermissionBubble(subId);
        }
      } else if (msg.type === 'agentToolPermissionClear') {
        const id = msg.id as number;
        setAgentTools((prev) => {
          const list = prev[id];
          if (!list) return prev;
          const hasPermission = list.some((t) => t.permissionWait);
          if (!hasPermission) return prev;
          return {
            ...prev,
            [id]: list.map((t) => (t.permissionWait ? { ...t, permissionWait: false } : t)),
          };
        });
        os.clearPermissionBubble(id);
        // Also clear permission bubbles on all sub-agent characters of this parent
        for (const [subId, meta] of os.subagentMeta) {
          if (meta.parentAgentId === id) {
            os.clearPermissionBubble(subId);
          }
        }
      } else if (msg.type === 'subagentToolStart') {
        const id = msg.id as number;
        const parentToolId = msg.parentToolId as string;
        const toolId = msg.toolId as string;
        const status = msg.status as string;
        setSubagentTools((prev) => {
          const agentSubs = prev[id] || {};
          const list = agentSubs[parentToolId] || [];
          if (list.some((t) => t.toolId === toolId)) return prev;
          return {
            ...prev,
            [id]: { ...agentSubs, [parentToolId]: [...list, { toolId, status, done: false }] },
          };
        });
        // Update sub-agent character's tool and active state. The sub-agent is
        // usually created by an earlier agentToolStart from JSONL using the same
        // (real) parentToolId. When it's missing — a teamed lead's background
        // spawn (the creation gate above suppressed the Subtask) or a reloaded
        // panel that lost it — create it lazily; addSubagent is idempotent.
        let subId = os.getSubagentId(id, parentToolId);
        if (subId === null) {
          subId = os.addSubagent(id, parentToolId);
          const newSubId = subId;
          setSubagentCharacters((prev) => {
            if (prev.some((s) => s.id === newSubId)) return prev;
            return [...prev, { id: newSubId, parentAgentId: id, parentToolId, label: '' }];
          });
          // Only watched background spawns are created lazily -- mark the
          // parent tool as background so agentToolsClear preserves the sub.
          const set = (backgroundParentToolIdsRef.current[id] ??= new Set());
          set.add(parentToolId);
        }
        const subToolName = extractToolName(status);
        os.setAgentTool(subId, subToolName);
        os.setAgentActive(subId, true);
      } else if (msg.type === 'subagentToolDone') {
        const id = msg.id as number;
        const parentToolId = msg.parentToolId as string;
        const toolId = msg.toolId as string;
        setSubagentTools((prev) => {
          const agentSubs = prev[id];
          if (!agentSubs) return prev;
          const list = agentSubs[parentToolId];
          if (!list) return prev;
          return {
            ...prev,
            [id]: {
              ...agentSubs,
              [parentToolId]: list.map((t) => (t.toolId === toolId ? { ...t, done: true } : t)),
            },
          };
        });
      } else if (msg.type === 'subagentClear') {
        const id = msg.id as number;
        const parentToolId = msg.parentToolId as string;
        backgroundParentToolIdsRef.current[id]?.delete(parentToolId);
        setSubagentTools((prev) => {
          const agentSubs = prev[id];
          if (!agentSubs || !(parentToolId in agentSubs)) return prev;
          const next = { ...agentSubs };
          delete next[parentToolId];
          if (Object.keys(next).length === 0) {
            const outer = { ...prev };
            delete outer[id];
            return outer;
          }
          return { ...prev, [id]: next };
        });
        // Remove sub-agent character
        os.removeSubagent(id, parentToolId);
        setSubagentCharacters((prev) =>
          prev.filter((s) => !(s.parentAgentId === id && s.parentToolId === parentToolId)),
        );
      } else if (msg.type === 'directoriesLoaded') {
        const directories = msg.directories as Directory[];
        setDirectories(directories);
      } else if (msg.type === 'claudeStatus') {
        const status = msg as unknown as ClaudeStatus;
        setClaudeStatus(status);
        if (status.theme) setClaudeLook(status.theme);
      } else if (msg.type === 'directorySuggestions') {
        setDirectorySuggestions((msg.paths ?? []) as string[]);
      } else if (msg.type === 'directorySaved') {
        const directory = msg.directory as Directory;
        setDirectorySaved((prev) => ({ directory, seq: (prev?.seq ?? 0) + 1 }));
      } else if (msg.type === 'directoryRejected') {
        setDirectoryRejection((prev) => ({
          path: msg.path as string,
          reason: msg.reason as string,
          seq: (prev?.seq ?? 0) + 1,
        }));
      } else if (msg.type === 'settingsLoaded') {
        const soundOn = msg.soundEnabled as boolean;
        applySavedSound(soundOn);
        if (typeof msg.watchAllSessions === 'boolean') {
          setWatchAllSessions(msg.watchAllSessions as boolean);
        }
        if (typeof msg.hooksEnabled === 'boolean') {
          setHooksEnabled(msg.hooksEnabled as boolean);
        }
        if (typeof msg.hooksInfoShown === 'boolean') {
          setHooksInfoShown(msg.hooksInfoShown as boolean);
        }
        if (typeof msg.bypassPermissions === 'boolean') {
          setBypassPermissions(msg.bypassPermissions as boolean);
        }
        if (typeof msg.showHostDirectories === 'boolean') {
          setShowHostDirectories(msg.showHostDirectories as boolean);
        }
      } else if (msg.type === 'bypassPermissionsUpdated') {
        // Another office (or this one) changed the host's posture: every launch
        // uses it, so the Settings toggle must show it.
        if (typeof msg.enabled === 'boolean') {
          setBypassPermissions(msg.enabled);
        }
      } else if (msg.type === 'hooksStatus') {
        if (typeof msg.installed === 'boolean' && typeof msg.providerId === 'string') {
          const providerId = msg.providerId as string;
          const installed = msg.installed as boolean;
          setHooksInstalled((m) => ({ ...m, [providerId]: installed }));
          setHooksStatusSeq((m) => ({ ...m, [providerId]: (m[providerId] ?? 0) + 1 }));
          if (installed) {
            // Moot once THIS provider's hooks are installed — the Settings toggle or another tab granted consent
            // while the dialog was open. Drop it from the queue (head or queued) rather than let a stale approval
            // re-install; another provider's status is not about this ask.
            setConsentQueue((q) => q.filter((r) => r.providerId !== providerId));
          }
        }
      } else if (msg.type === 'hooksConsentRequest') {
        if (
          typeof msg.providerId === 'string' &&
          typeof msg.headline === 'string' &&
          typeof msg.disclosure === 'string'
        ) {
          const request: HooksConsentRequest = {
            type: 'hooksConsentRequest',
            providerId: msg.providerId as string,
            headline: msg.headline as string,
            disclosure: msg.disclosure as string,
          };
          setConsentQueue((q) => {
            const i = q.findIndex((r) => r.providerId === request.providerId);
            if (i === -1) return [...q, request];
            const next = q.slice();
            next[i] = request; // a re-ask carries the freshest copy
            return next;
          });
        }
      } else if (msg.type === 'agentTeamInfo') {
        const id = msg.id as number;
        os.setTeamInfo(
          id,
          msg.teamName as string | undefined,
          msg.agentName as string | undefined,
          msg.isTeamLead as boolean | undefined,
          msg.leadAgentId as number | undefined,
          msg.teamUsesTmux as boolean | undefined,
        );
      } else if (msg.type === 'agentContextUsage') {
        const id = msg.id as number;
        const spent = msg.spentInput !== undefined;
        os.setAgentContext(id, msg.contextTokens as number, msg.maxContextTokens as number, {
          model: msg.model as string | undefined,
          spend: spent
            ? {
                input: msg.spentInput as number,
                cacheRead: (msg.spentCacheRead as number) ?? 0,
                cacheWrite: (msg.spentCacheWrite as number) ?? 0,
                output: (msg.spentOutput as number) ?? 0,
              }
            : undefined,
        });
      } else if (msg.type === 'agentAppearance') {
        // Recoloured from "Editar" (here or in another office).
        os.setAgentAppearance(msg.id as number, msg.palette as number, msg.hueShift as number);
      }
    };
    const unsubscribe = transport.onMessage(handler);
    transport.send({ type: 'webviewReady' });
    return unsubscribe;
  }, [getRegistry]);

  // Idle sub-agent characters between their turns: when every tracked tool row
  // for a sub is done, stop its typing animation (a later subagentToolStart
  // reactivates it). Watched background sub-agents get a synthesized done for
  // each live tool at their turn end, so they sit idle instead of typing forever.
  useEffect(() => {
    const os = getRegistry();
    for (const sub of subagentCharacters) {
      const rows = subagentTools[sub.parentAgentId]?.[sub.parentToolId];
      if (rows && rows.length > 0 && rows.every((t) => t.done)) {
        os.setAgentTool(sub.id, null);
        os.setAgentActive(sub.id, false);
      }
    }
  }, [subagentTools, subagentCharacters, getRegistry]);

  return {
    agents,
    selectedAgent,
    agentTools,
    agentStatuses,
    agentAwaitingInput,
    agentSeenActivity,
    subagentTools,
    subagentCharacters,
    layoutReady,
    directories,
    directoryRejection,
    directorySaved,
    directorySuggestions,
    watchAllSessions,
    setWatchAllSessions,
    hooksEnabled,
    hooksInstalled,
    hooksStatusSeq,
    setHooksEnabled,
    hooksInfoShown,
    consentRequest,
    claudeStatus,
    // Called when a tour ends (answer + Let's Go, the X, Escape) with the providerId that tour was ABOUT, removing
    // that entry so the next provider's ask becomes the head. Keyed by id, not a blind shift: an answered ask's own
    // installed:true moot may already have removed the head, and a shift would then drop the NEXT provider's ask
    // unanswered. An aborted ask returns on the next connect; the queue never re-adds it here.
    dismissConsentRequest: useCallback(
      (providerId: string | null) =>
        setConsentQueue((q) =>
          providerId === null ? q.slice(1) : q.filter((r) => r.providerId !== providerId),
        ),
      [],
    ),
    bypassPermissions,
    setBypassPermissions,
    showHostDirectories,
    setShowHostDirectories,
    officeReadOnly,
    terminalAvailable,
    terminalUnavailableReason,
    terminalAgentIds,
  };
}
