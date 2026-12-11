# Oficina virtual — reference

A local web app to manage Claude Code agents: one screen with a thin header
(Jarvis's small sphere, the actions), Jarvis's chat wide on the left and the
threads panel on the right (Hilos by state, Historial, Artifacts), and each
agent's terminal or chat docked beside them. Fork of Pixel
Agents (MIT): the pixel-art office, the layout editor, the VS Code extension,
and since 2026-12-08 the board, the graph, the Asistente and the workspaces
are gone; the standalone server and its agent tracking remain.

The UI copy is Rioplatense Spanish (voseo: "Elegí", "Te toca"). Code, comments,
commit messages and this file are English.

## Layout

```
core/            Protocol only, no runtime side effects
  asyncapi.yaml  The wire contract — single source of truth
  src/messages.ts  GENERATED from asyncapi.yaml (npm run asyncapi:generate); never edit
server/src/      Fastify + WebSocket server, agent tracking (Node)
webview-ui/src/  React + Tailwind v4 SPA served by the server
instalar/        Windows launcher (hidden server + Edge/Chrome app window)
instalar.ps1     One-shot installer for a coworker's machine
desktop/         Electron main process (the .exe): window, tray, updates, hook relay
electron-builder.yml, build/installer.nsh   NSIS installer config
```

`core` depends on nothing; `server` and `webview-ui` depend only on `core`.

## Commands

```bash
npm install            # root + both workspaces
npm run build          # asyncapi:generate, check-types, lint, esbuild, vite
npm run build:app      # esbuild + vite only (what the installer runs)
npm test               # webview + server vitest
npm run lint
npm run asyncapi:generate   # after editing core/asyncapi.yaml
node dist/cli.js --port 3100
npm run dist:win       # desktop app + NSIS installer -> release/
npm run pack:win       # unpacked app only: release/win-unpacked/
```

## Desktop app (desktop/)

- `main.ts` starts `dist/cli.js` as a child with the app's own Node
  (`ELECTRON_RUN_AS_NODE=1`, IPC channel), or attaches to an office already
  answering `/api/health` on the port (`OFICINA_PORT`, default 3100) using the
  user's `~/.pixel-agents/standalone-token`. Closing the window hides it to
  the tray; "Apagar la oficina" sends `oficina:shutdown` over IPC (on Windows
  a signal from the parent is a hard kill that would skip the teardown).
- Hooks: whenever a usable `node` (18+) is on PATH the installer writes
  `node "<script>"`, as every office version does (`hookCommand.ts`): the exe
  starts Electron twice per event (3-18 s with several agents, measured, past
  the 5 s timeout). Only a PC without Node gets the exec form: the server the
  app starts has `OFICINA_HOOK_EXE`, and the hooks are `command` = the exe,
  `args` = `["--oficina-hook", <script>]`, no shell. `hookRelay.ts` runs the
  script with `ELECTRON_RUN_AS_NODE` and `stdio: 'inherit'` (Electron's main
  process itself reads an EMPTY stdin — measured — so it must not read it) and
  passes its own start time (`OFICINA_HOOK_SPAWNED_AT`).
- Jarvis's compact chat (`compactChat.ts`, 2026-12-11): his chat alone in a
  small frameless window above the other apps (the pin in its bar turns that
  off), opened by the icon in Jarvis's bar (the office hides), the tray's
  «Chat con Jarvis» or Ctrl+Alt+J (`globalShortcut`, toggles). It is the same
  office page with `?vista=compacta` (`webview-ui/src/compact/`): its own
  socket, the same conversation; it mounts Jarvis's terminal hidden (writing
  goes through it; a hidden pane never resizes the PTY). It never sounds nor
  notifies (`compactView` in `notificationSound.ts`/`windowsNotify.ts`): the
  big window does, hidden or not, and plays his voice. «–» folds it into a
  round button: a separate transparent window with a data: page
  (`bubblePage.ts`, dragged by hand through IPC: a drag region would eat its
  click) on the chat's top right corner; the chat opens again from where the
  button is. `estado.json` → `compact` keeps open/folded, bounds, on top. The
  two pages share localStorage (theme, chat filter and letter, Jarvis muted:
  `storageSync.ts` listens to `storage`) and two BroadcastChannels:
  `oficina.jarvis.voz` («callar», what he is saying) and `oficina.ventanas`
  (the compact one asks the office to open an agent or Jarvis's terminal).
  `OFICINA_VENTANAS_QUIETAS=1` shows every window without the focus (test
  runs on someone's PC).
- The uninstaller runs the exe with `--oficina-uninstall-hooks`
  (`dist/cli.js --uninstall-hooks`).
- Updates (`updates.ts`): checked at start and every 20 min, downloaded on
  their own, shown INSIDE the page (`webview-ui/src/updates/`, over the
  preload's `oficinaDesktop.updates`) with the Release notes
  (`fullChangelog`). What's new after an update stays in `estado.json` until
  the page closes it. A page that never asks for the update state (an older
  office the app attached to) gets the native dialog instead (`updateDialogs.ts`).
- electron-builder's dependency walk drops `@lydell/node-pty`: it is copied by
  an explicit file set in `electron-builder.yml`. Test runs set
  USERPROFILE/HOME/APPDATA/LOCALAPPDATA to a fake home (the app, its data
  folder and even a silent NSIS install follow them; the Desktop shortcut does
  not — it lands on the real desktop); `--remote-debugging-port` + CDP drives
  the UI.
- In dev, `electron.exe --oficina-hook x` loads `x` as the APP; use
  `electron . --oficina-hook x`. The packaged exe always runs its own main.

The server serves the built SPA from `dist/webview`: a webview-only change
needs `npm run build` (or `cd webview-ui && npm run build`) and a page reload,
not a server restart. Server changes need a restart, which cuts the turns of
running agents — never restart someone's office while their agents work.

The pre-push hook only checks that `messages.ts` matches `asyncapi.yaml`.

## Server (server/src)

- `cli.ts` — entry: config, token, runtime, HTTP/WS server, DayLog. It prints its
  tokened URL only to a terminal or the desktop app (`startupUrl`); a redirected
  stdout gets `?token=[redacted]`, and the launcher reads the token from its file.
- `agentRuntime.ts` / `agentStateStore.ts` — lifecycle core and the single
  source of truth (typed mutations; `broadcast` fans out to every socket).
- `transcriptParser.ts`, `fileWatcher.ts`, `subagentWatch.ts` — read the
  Claude Code JSONL transcripts (`~/.claude/projects/<dir>/<session>.jsonl`).
- `workflowWatch.ts` — workflow runs (`<session>/subagents/workflows/<run>/journal.jsonl`)
  announced as sub-agents, so juntas show as sub-agents.
- `agentIdentity.ts` — name, branch, ticket, tasks, "te toca" (an explicit
  `Te toca:` line, else PR links), background work (its end is a
  `<task-notification>`, also when it only arrives queued mid-turn as a
  `queue-operation`, or a TaskStop that stops it or finds it gone).
- `transcriptMove.ts` — a session that moved folder (a worktree) writes its
  conversation elsewhere: a hook's `transcript_path` that is newer than (or
  instead of) the followed file makes the office follow it
  (`agentRuntime.followTranscript`); the dedupe hands the found file over
  before dropping a duplicate.
- `teTocaRule.ts` — the rule that makes agents write that line: office agents
  get it by `--append-system-prompt-file` unless the global CLAUDE.md has it
  (one such flag per launch: a supervisor's role file wins); the welcome and
  Ajustes can append/take back the exact block in the global CLAUDE.md.
- `supervisors/` — supervisor agents: `supervision.ts` (who watches whom,
  launch files), `supervisorRelay.ts` (what reaches them as `[Oficina]`
  messages; `hearsFrom`: Jarvis hears nothing — no permission, question nor
  end of turn — from sessions outside the office), `supervisorMcp.ts` + `supervisorTools.ts` (their tools at
  `POST /mcp`, one token each), `supervisorGuard.ts` (what they may approve;
  an `askable` refusal — external tool not on production nor deleting, a
  write outside the folder, an unknown tool — Jarvis may approve on Valentín's
  word: `valentinConsent.ts`. The office shows him that permission above
  Jarvis's box (`JarvisAsk`) first, then only his latest line in Jarvis's chat after it counts, if
  it is a plain yes and an Enter from the office window vouches for it
  (`terminal/windowInput.ts`); risky ones stay his, with the button).
  The supervisor of everyone is Jarvis (`jarvis.ts`: role + notebook in
  `~/.pixel-agents/jarvis/bitacora.md`; `jarvisTools.ts`: open, close and hand
  over agents, folders, notebook). Its launches go through `launchAgent`, its
  closes through `terminal/closeAgent.ts` (the same as the office's ✕). One
  per office (`liveJarvis`; a second is refused at launch and in Editar).
  In the webview it has no avatar (`webview-ui/src/jarvis/`): App takes it out
  of every view (`withoutJarvis`) and of the terminal tabs (`isHidden` in
  useTerminalDrawer), and shows it as `JarvisBubble` (a round button in the
  office's bottom-right corner that opens its chat in a floating panel). What
  it asks of you (its «Te toca:», another agent's permission) is `JarvisAsk`:
  a strip above its box in the chat, or a small card beside the bubble while
  the chat is closed — never over the middle (the visor that did was removed
  2026-11-11: it covered what he was writing). «Responder» on a pending ask
  quotes it above Jarvis's box (`replyTo.ts`); the message goes with
  «[p12] …» so the office marks it answered. In a
  chat, `[Oficina] …` and `[Supervisor «X»] …` lines are notes, not yours
  (`agentChat.userItem`), and `[Voz] …` is yours, said aloud.
  Images in any chat (pasted, dropped or chosen) are saved by the server as
  temp files (`chatImages.ts`, `saveChatImage`) and each path is pasted ALONE
  into the terminal before the text: Claude Code turns a lone image path into
  `[Image #1]`; a path inside text is only read with Read (measured).
  Always there: `jarvisKeeper.ts` (+ `jarvisWiring.ts`) starts it with the
  office, opens a clean conversation every morning and relaunches it when its
  role changed (the registry keeps each supervisor's `roleHash` in
  `supervisores/roles.json`); its memory is `~/.pixel-agents/jarvis/estado.json`.
- `voice/` — Jarvis's voice: settings and keys stay server-side
  (`~/.pixel-agents/jarvis/voz.json`, never sent to the page), `speech.ts`
  (what is said aloud, Fish Audio `s2.1-pro-free` or ElevenLabs Flash over
  HTTP; `OFICINA_FISH_URL`/`OFICINA_ELEVEN_URL` point them at a mock),
  messages `jarvisSay` → `jarvisVoice` (base64 mp3, to the asking office).
  The page says its answers in line (`jarvis/speechQueue.ts`): a new one
  waits for the one it is saying; Esc, «Callar» or talking to it empties the
  line; at most 2 wait, and one that waited 60 s without starting is dropped.
  Only answers to Valentín are said: a turn is his when he started it or
  wrote in it, typed or «[Voz]» (`voice/turnAuthor.ts`); an answer to an
  «[Oficina]» notice (the morning wake-up is one too) is only shown, and only
  its «Te toca:» line is said (`spokenReply`, `saysAloud` in `agentIdentity`).
  Its speed is the player's (`playbackRate`, same pitch; 1,2× by default,
  Ajustes → Jarvis → Velocidad), so it works for any engine.
  Its ears are in the webview: `jarvis/jarvisEars.ts` records until silence,
  `jarvis/whisperWorker.ts` runs Whisper with Transformers.js (WebGPU, else
  WASM; the ONNX runtime files ship with the office, the model downloads from
  Hugging Face once). Test with Edge headless and
  `--use-file-for-fake-audio-capture=<wav>%noloop`, always with `--mute-audio`
  (headless Edge plays through the PC's speakers).
- `serverBoot.ts` — this run's id. Agent ids restart at 1 on every start, so
  `/ws` greets with `serverHello` (the page reloads on a new run) and the
  terminal socket refuses a `?boot=` from another run.
- `agentChat.ts` — a transcript as chat items (`requestAgentChat`).
- `dayLog.ts` — today's history, persisted to `~/.pixel-agents/historial-AAAA-MM-DD.jsonl`.
  What already exists at first sight (a restart) is never logged as news.
- `sessionDedupe.ts` — one agent per Claude session.
- `clientMessageHandler.ts` — every client message; the `webviewReady`
  handshake sends the whole state. Unprivileged (untokened) clients are read-only.
- `claudeCheck.ts` (is `claude` installed), `folderPicker.ts` (Windows folder
  dialog) — for the first-run welcome.
- `providers/hook/` — Claude Code hooks: install into `~/.claude/settings.json`
  only after consent (`consentGate.ts` decides, `consentExecutor.ts` performs;
  rationale was upstream's ADR 0001). Never rewrite a settings shape we did not
  author; hook identity is the `/.pixel-agents/hooks/claude-hook.js` suffix of
  the command's first token, case-insensitive. The listen-only events run
  `async` (Claude Code does not wait for them, so they can arrive out of
  order); Stop, PermissionRequest and SessionStart/End stay synchronous.
  `hookEventOrder.ts` drops what newer events contradict, by `tool_use_id` /
  `agent_id` and by the script's `oficina_hook_at` stamp.
- `hookHealth.ts` — counts the office's own hooks that Claude Code cut or saw
  fail (`attachment` records `hook_cancelled` / `hook_non_blocking_error` in
  the transcripts, via `transcriptTaps.ts`); from 5 in 10 min the page says so.
- `permissionBroker.ts` / `terminalAsks.ts` — a hold that expires (570 s) or a
  shutdown is not an answer: the request stays "asked in the terminal" until
  PostToolUse/Stop/SessionEnd settle it, and is saved
  (`~/.pixel-agents/permisos-en-terminal.json`) for sessions that outlive the
  office (background or external), taken back when the agent returns unless
  its transcript moved on.
- `usageLimits/` — the plan's usage limits (5-hour session, week). The only
  documented source is the status line's JSON (`rate_limits`,
  https://code.claude.com/docs/en/statusline), so on request (`setUsageLimits`)
  the office sets `statusLine` in `~/.claude/settings.json` to
  `~/.pixel-agents/hooks/statusline.cmd` (never over the user's own). The
  wrapper runs `statusline.js` with `node` from the PATH when there is one
  (like the hooks), else the exe with `ELECTRON_RUN_AS_NODE`; it keeps the newest numbers in
  `~/.pixel-agents/limites.json` (later window wins; within a window, higher
  use wins, so an idle session re-running cannot roll them back) and prints
  them under the prompt. `UsageLimitsWatch` polls that file and sends
  `usageLimits`. Never read the OAuth credentials for this. An update's Setup
  runs the OLD uninstaller, which took the status line out: the office keeps
  the user's wish in `~/.pixel-agents/barra-de-limites.json`
  (`statusLineIntent.ts`) and puts it back on start, never over theirs; the
  uninstaller skips its clean-up on `--updated` (`build/installer.nsh`).
- `calendar/` — the next meetings, from the claude.ai Google Calendar connector
  (`upcomingMeetings`, tokened clients only). That connector lives inside Claude
  Code and an `mcp_tool` hook can call it with no model turn, so
  `calendarQuery.ts` runs `claude -p` with two `UserPromptSubmit` hooks:
  `list_events`, and a guard that blocks the prompt once the first answered
  (a block cancels the hooks still running; measured with 2.1.318:
  `total_cost_usd` 0, 0 turns, no credential of ours). `calendarWatch.ts` polls
  every 5 min while a tokened page is open and stops for good if a read ever
  reports a model turn. Only in memory, never logged; read only. Without the
  connector `connected` stays false and the page shows nothing. It takes
  `MCP_CONNECTION_NONBLOCKING=0` (else the hook runs before the connector is up)
  and one fixed cwd (Claude Code leaves a folder per cwd in `~/.claude/projects`,
  even with no session saved). Test offices: a fake `claude.cmd` first on PATH.
- `artifacts/` — the claude.ai artifacts your agents published (`artifactsList`,
  tokened clients only). No API lists them outside a Claude Code session: the
  Artifact tool's `list` only exists inside one, so `artifactWatch.ts` reads the
  transcripts instead (every `.jsonl` under the session roots, sub-agents' too,
  every 15 s while a tokened page is open, only the bytes added since last time).
  A publish's `toolUseResult` gives link and title (its text is the fallback);
  an agent's `list` adds what no transcript publishes, with no agent (`scope`
  all/shared are skipped: they name what others made); a listing that reached the
  end, or a `delete`, takes out what is gone. Those shapes are not a documented
  contract: if they move, detection stops but the index stays. Only `user` and
  `assistant` records count (`api-request-blob` repeats old messages). Kept in
  `~/.pixel-agents/artifacts.json`. It never contacts claude.ai, and claude.ai
  refuses to be framed (`frame-ancestors`), so links open in the browser.
  Publishes and listings with the claude-artifacts MCP server
  (`mcp__claude-artifacts__*`) count too: their answer is JSON in a text block
  after a notice; only `rel: 'mine'` rows of a listing are kept. A change in
  what is read bumps `READER` in `artifactWatch.ts`: every transcript is read
  again once.
- `openPrs/` — your open PRs and the reviews asked of you (`openPrs`, tokened
  clients only): one `gh api graphql` search with your own gh login (the office
  keeps no token), with the last commit's CI, every 2 min while a tokened page
  is open (`pagePoller.ts`). No gh or logged out: the sidebar has no section.
- `pases/` — the last production release (`lastPase`, tokened clients only):
  `resultados/ULTIMO.md` of the release tool's folder chosen in Ajustes
  (`setPasesFolder`, kept in `~/.pixel-agents/pases.json`, not config.json:
  `writeConfig` drops keys it does not know). `openLastPase` shows the file in
  the Explorer. No folder: no card.
- `pendingAsks/` — what is pending of the user (`pendingAsks`, tokened clients
  only), in `~/.pixel-agents/pendientes.json`. `PendingAsksWatch` feeds it:
  what Jarvis asks as it comes (what brings it to the middle of the screen stays
  here), and another agent's only when it closes with one left (until then it is
  on its card). With Jarvis in the office it is held out of sight for 5 min
  (`heldUntil`) so Jarvis can pass it on (`dejar_pendiente` with `reemplaza`) or
  drop it; `cerrar_agente` tells Jarvis the id. Only a workspace supervisor's
  closing stays out, and its tool tells it to pass the ask on.
  Going down is not closing: the watch stops before the terminals do, and only
  the ✕, `cerrar_agente` and an external session ending count. Only agents that
  ran in the office (`officeTerminal`) leave an ask: a VS Code or desktop-app
  session leaves nothing (2026-11-16).
  The same thing asked again is one ask (`refs.ts`: same `clave`, same text, or
  the same PR, migration «M2», ticket or artifact; numbers ≥ 100 spelled in
  words become digits first): the newer wording wins (Jarvis's over an agent's),
  the older goes to `history`, the command and PR links stay (p225 lost its
  «Mergear» when it was replaced instead, 2026-11-11). His message to Jarvis
  answers asks (`answeredBy`): by id («[p12] listo», the cards' buttons send it)
  or a short «listo»/«sí» to what Jarvis asked since his previous message;
  answered, an ask is shown apart and closes by itself in 2 h. An ask closes by
  hand («Hecho» tells Jarvis), with `cerrar_pendiente`, when its PRs merge and
  merging was all it asked (`onlyMerge`; otherwise it only looks done), or when
  its permission is decided. A day untouched: «¿Sigue?». Closed ones can be
  reopened. The file stays `version: 1` with optional fields, so an older office
  still reads it. `dejar_pendiente` adds one without bringing Jarvis to the middle.
  When an ask is for: `core/src/askTime.ts`, shared by the office and the page.
  It reads the words («mañana» with no hour is 9:00, «el lunes», «13/11», «apenas
  termine la demo» is the end of that meeting in the calendar) and Jarvis's
  `cuando` (`readWhen`; «después de: <reunión>» stores `after`, the meeting's
  title, so it moves with the meeting; «cuando se mergee #12» stores `afterPr`
  and keeps it out of sight until it merges). «Posponer» offers
  `snoozeChoices` (webview `now/snoozeRules.ts`) and a day-and-time picker;
  `snoozePendingAsk` takes `until` (ms, up to 30 days) besides `minutes`.
- `terminal/` — PTYs (`@lydell/node-pty`, prebuilt) streamed to the browser.

Nothing is drawn: the server sends no sprites, layout or seats. Each agent
keeps a palette and hue (`agentMeta` in `existingAgents`), shown as a colour
swatch (`views/agentColor.ts`). The handshake ends with `officeReady`, after
the agents, so loading never shows an empty office. On its first start a new
office prunes the drawn office's keys from `config.json`
(`pruneDeadConfig`), keeping a copy in `config.json.antes-de-limpiar`; the
page drops the gone screens' `localStorage` keys (`storageCleanup.ts`).

## Webview (webview-ui/src)

- `App.tsx` — composition root.
- `views/` — `agentViews.ts` turns state into `AgentView`s (kind: needs /
  work / meet / research / think / done / idle). `agents/agentRegistry.ts`
  keeps ids, palettes and sub-agents. The screen shows only agents
  that run in the office (`views/inOffice.ts`: `inOfficeOnly` by
  `canSetRun`); Jarvis's `equipo` lists the others apart («No corren en la
  oficina»). One of them that waits on Valentín
  (permission, question, «Te toca:») never goes to «Te necesita»
  (`views/outsideWaits.ts`): «Terminó», «Te espera en la app de Claude».
- `screen/` — the office screen (2026-12-08, stage 4 of the redesign).
  `OfficeScreen`: header (`nucleo/JarvisPresence` `inline`, then
  `components/OfficeActions`: usage, Ctrl K, Ajustes, «+ Agente» whose
  folders open DOWNWARD), `JarvisChat` `bare` and `ThreadsPanel` (tabs
  Hilos | Historial | Artifacts). Hilos (`threadGroups.ts`): the next meeting,
  «Te necesita» (permission cards with Aprobar, the «Te toca» asks), «En
  marcha», «En pausa», «Terminados hoy» folded, «Otras sesiones» folded.
  Under 900 px of office (a phone, or a wide docked terminal) it is one
  column: «Hilos · N» opens the panel over the chat and the permissions move
  above Jarvis's box, with «Lo tomé así» (`ResolutionsTray`). The open
  agent's row stands out (`openThread.ts`).
- `sidebar/` — «A mano» (2026-12-09, design «Escritorio»), left of the chat:
  today's and the next meetings, the newest artifacts, open PRs and the last
  pase. Docked from 1100 px of office, else over the chat; Ctrl B or the
  header's first button shows or hides it (`oficina.sidebar`). Docked, the
  next meeting leaves Hilos (the sidebar shows it).
- `components/TerminalDrawer.tsx` and friends — the docked panel: per-pane
  header (Chat | Terminal, search, pin, «Cerrar este agente»), split with a
  pinned agent. No column of agent tabs since 2026-12-09: agents are opened
  from the threads, launched with «+ Agente» and closed from their header.
- `chat/` — chat view of a transcript; sending pastes into the agent's PTY.
- Writing to an agent: `terminal/agentInput.ts` `sendToAgent` resolves whether
  it reached the PTY (only `true` may count as done). A whole message sent
  while its terminal reconnects waits up to 30 s (`terminal/heldInput.ts`) and
  goes as paste + Enter; keys typed by hand are never held — sent late they
  could answer a permission — they are dropped and the terminal says so. The
  control socket holds messages only briefly and never one that changes an
  agent by id (`transport/sendQueue.ts`).
- Sounds: `notificationSound.ts` (Ajustes: Todo / Sólo cuando te necesitan /
  Nada), drawn by `effects/soundSynth.ts` (Web Audio on any context, so an
  OfflineAudioContext can render them to a file) from the values in
  `constants.ts`. `effects/turnSounds.ts` picks one, 1.5 s after a turn ends:
  the door (two low wood knocks) for what blocks an agent — a permission or
  a question —, the "te toca" (two soft rising notes, same wood, quieter),
  or a spaced soft plin for a turn with nothing for you. No plin for an agent
  whose terminal or chat is on screen; while you type (a key in the last
  4 s) the plin and the "te toca" wait and one sounds when you stop; the
  door never waits. A Windows notice goes out `silent` whenever the office
  sounds itself. The sparkle ("Hecho", a merge) is decoration: off in calm mode.
- `onboarding/` — first-run welcome (checks, hooks consent, folder, first
  agent) and the guided tour (`data-tour` marks on its targets).
- `meetings/` — the next meeting above «Te necesita» (`screen/ThreadRows`
  `NextMeeting`, painted from 15 min before, «Unirse» with a link). A silent
  Windows toast at 5 min and at the start, only with the office out of view
  (`meetingToasts.ts`).
- `artifacts/` — a tab of the threads panel, shown once the office sent the
  list. Not read-only.
- Several asks answered in one sentence: Jarvis calls `resolver_pendientes`;
  `server/src/pendingAsks/resolutions.ts` applies them after `UNDO_MS`
  (`askResolutions` / `undoAskResolution` on the wire); a merge is never
  applied by voice.
- `history/`, `permissions/`, `handoff/`, `effects/`, `identity/`.
- `components/ui/` — Button, Modal, Switch, TextInput, Dropdown.

Styling: tokens in `index.css` (`:root`), Tailwind v4 with a 1px spacing unit
(`p-8` = 8px). Font: Geist, bundled (`@fontsource/geist`, 400/500/600 only:
no bold). Greys with Jarvis's blue as the one action colour; amber only for
what needs you. The `no-inline-colors` lint rule
allows colour literals only in `constants.ts` (canvas colours) and CSS.

## Testing

- `vitest` in both workspaces. Server tests write config under the home
  directory: run them with a fresh fake home
  (`USERPROFILE=<new dir> HOME=<new dir> npx vitest run`), never the real one.
- Manual checks: run a second server on another port with a fake home and a
  self-made token file (`<fake home>/.pixel-agents/standalone-token`), and open
  `http://127.0.0.1:<port>/?token=<that token>`. Never read the real token.

## Lessons

- `fs.watch` is unreliable on Windows — always pair it with polling.
- Buffer partial lines when tailing append-only files.
- A user record's `content` is a string or an array (tool results).
- Since 2026-10-28 (2.1.312) Claude Code records a paste of 4+ lines wrapped
  in `<pasted_content id="…">…</pasted_content id="…">`; the chat pastes
  every message, so `userText` unwraps it (or the line is dropped as harness
  text and its "sent" bubble never settles).
- `/clear` starts a NEW JSONL file; the old one just stops.
- Idle detection: `system`/`turn_duration` for tool turns, a 5 s text-idle
  timer for text-only turns. `idle_prompt` notifications mean idle, not a question.
- Context usage is a snapshot against the model's window (1M for current
  models): sum `input_tokens` with both cache counters.
- PowerShell 5.1 reads BOM-less `.ps1` files as ANSI: keep scripts ASCII.
