import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { LastPase, OpenPrsList } from '../../core/src/messages.js';
import { PRIVILEGED_ONLY_BROADCASTS } from '../src/httpServer.js';
import { checksOf, parseOpenPrs } from '../src/openPrs/openPrsQuery.js';
import { OPEN_PRS_POLL_MS, OpenPrsWatch } from '../src/openPrs/openPrsWatch.js';
import { outcomeOf, parseLastPase } from '../src/pases/lastPase.js';
import { PaseWatch } from '../src/pases/paseWatch.js';

const node = (number: number, extra: Record<string, unknown> = {}) => ({
  number,
  title: `PR ${number}`,
  url: `https://github.com/Wiselink/repo/pull/${number}`,
  isDraft: false,
  updatedAt: '2026-12-09T12:00:00Z',
  repository: { nameWithOwner: 'Wiselink/repo' },
  commits: { nodes: [{ commit: { statusCheckRollup: { state: 'SUCCESS' } } }] },
  ...extra,
});
const gh = (mine: unknown[], review: unknown[] = []) =>
  JSON.stringify({ data: { mine: { nodes: mine }, review: { nodes: review } } });

describe('open PRs from gh', () => {
  it('reads each PR with its repo, draft and checks', () => {
    const answer = parseOpenPrs(
      gh([node(80), node(279, { isDraft: true, commits: { nodes: [] } })]),
    );
    expect(answer).toEqual({
      kind: 'prs',
      prs: [
        {
          url: 'https://github.com/Wiselink/repo/pull/80',
          number: 80,
          repo: 'Wiselink/repo',
          title: 'PR 80',
          draft: false,
          checks: 'ok',
          reviewRequested: false,
          updatedAt: Date.parse('2026-12-09T12:00:00Z'),
        },
        expect.objectContaining({ number: 279, draft: true, checks: 'none' }),
      ],
    });
  });

  it('adds the reviews asked of you after yours, each PR once', () => {
    const answer = parseOpenPrs(gh([node(1)], [node(1), node(2)]));
    expect(answer.kind === 'prs' && answer.prs.map((p) => [p.number, p.reviewRequested])).toEqual([
      [1, false],
      [2, true],
    ]);
  });

  it('drops what is not a GitHub PR', () => {
    const answer = parseOpenPrs(gh([node(3, { url: 'https://evil.example/pull/3' }), {}]));
    expect(answer).toEqual({ kind: 'prs', prs: [] });
  });

  it.each([
    ['SUCCESS', 'ok'],
    ['FAILURE', 'failing'],
    ['ERROR', 'failing'],
    ['PENDING', 'pending'],
    [undefined, 'none'],
  ])('checks %s read as %s', (state, checks) => {
    expect(checksOf(state)).toBe(checks);
  });

  it('unreadable output is worth another try, not an empty list', () => {
    expect(parseOpenPrs('nope').kind).toBe('retry');
    expect(parseOpenPrs('{"errors":[]}').kind).toBe('retry');
  });
});

describe('the open PRs watch', () => {
  beforeEach(() => vi.spyOn(console, 'warn').mockImplementation(() => {}));
  afterEach(() => vi.restoreAllMocks());

  it('shows nothing until a search worked, then broadcasts only changes', async () => {
    const sent: OpenPrsList[] = [];
    const answers = [
      { kind: 'prs' as const, prs: [] },
      { kind: 'prs' as const, prs: [] },
    ];
    const w = new OpenPrsWatch({
      broadcast: (m) => sent.push(m),
      query: async () => answers.shift()!,
    });
    expect(w.message()).toEqual({ type: 'openPrs', available: false, prs: [] });
    await w.poll();
    await w.poll();
    expect(sent).toEqual([{ type: 'openPrs', available: true, prs: [] }]);
    w.stop();
  });

  it('a failed search keeps what is on screen; no gh hides it', async () => {
    const sent: OpenPrsList[] = [];
    const answers = [
      parseOpenPrs(gh([node(5)])),
      { kind: 'retry' as const, reason: 'timeout' },
      { kind: 'off' as const, reason: 'gh is not logged in' },
    ];
    const w = new OpenPrsWatch({
      broadcast: (m) => sent.push(m),
      query: async () => answers.shift()!,
    });
    await w.poll();
    await w.poll();
    expect(w.message().prs).toHaveLength(1);
    await w.poll();
    expect(w.message()).toEqual({ type: 'openPrs', available: false, prs: [] });
    expect(sent).toHaveLength(2);
    w.stop();
  });

  it('asks again every couple of minutes while a page is open, and not after', async () => {
    vi.useFakeTimers();
    let asked = 0;
    const w = new OpenPrsWatch({
      broadcast: () => {},
      query: async () => {
        asked += 1;
        return { kind: 'prs', prs: [] };
      },
    });
    w.clientJoined();
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(OPEN_PRS_POLL_MS);
    expect(asked).toBe(2);
    w.clientLeft();
    await vi.advanceTimersByTimeAsync(OPEN_PRS_POLL_MS * 3);
    expect(asked).toBe(2);
    w.stop();
    vi.useRealTimers();
  });

  it('never reaches a read-only page', () => {
    expect(PRIVILEGED_ONLY_BROADCASTS.has('openPrs')).toBe(true);
    expect(PRIVILEGED_ONLY_BROADCASTS.has('lastPase')).toBe(true);
  });
});

const ULTIMO = `# Pase a prod 4/12 (EXPOSITIONS_ONLINE) · SALIÓ BIEN

- Modo: **de verdad** · entorno prod
- Empezó 4/12, 16:50:00 ART y terminó 4/12, 16:53:12 ART · PC SEBA-PC

## Pasos

| Paso | Resultado |
|---|---|
| EXPOSITIONS_ONLINE | ok |

## Queda para Valentín

- Jira: WISE-6672 : agregar \`probar-en-prod\` (en «En validación»).
`;

describe('the last pase summary', () => {
  it('reads heading, outcome, day, scope and what is left', () => {
    expect(parseLastPase(ULTIMO, 42)).toEqual({
      title: 'Pase a prod 4/12 (EXPOSITIONS_ONLINE)',
      outcome: 'ok',
      outcomeText: 'Salió bien',
      at: 42,
      date: '4/12',
      scope: 'EXPOSITIONS_ONLINE',
      pending: ['Jira: WISE-6672 : agregar probar-en-prod (en «En validación»).'],
      problems: 0,
    });
  });

  it.each([
    ['SALIÓ BIEN', 'ok'],
    ['FALLÓ Y SE VOLVIÓ ATRÁS', 'failed'],
    ['ensayo en seco: todo en orden', 'dry-ok'],
    ['ensayo en seco: hay problemas', 'dry-problems'],
    ['quién sabe', 'unknown'],
  ])('«%s» is %s', (said, outcome) => {
    expect(outcomeOf(said)).toBe(outcome);
  });

  it('counts the problems of a dry run', () => {
    const dry =
      '# Pase a prod 4/12 (WEB) · ensayo en seco: hay problemas\n\n## Problemas\n\n- uno\n- dos\n';
    expect(parseLastPase(dry, 1)).toMatchObject({
      outcome: 'dry-problems',
      problems: 2,
      pending: [],
    });
  });

  it('a file with no heading is no summary', () => {
    expect(parseLastPase('hola', 1)).toBeUndefined();
  });
});

describe('the pase watch', () => {
  let dir: string;
  let settings: string;
  let sent: LastPase[];
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pxl-pases-'));
    settings = path.join(dir, 'home', 'pases.json');
    sent = [];
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  const tool = () => {
    const folder = path.join(dir, 'pases-auto');
    fs.mkdirSync(path.join(folder, 'resultados'), { recursive: true });
    fs.writeFileSync(path.join(folder, 'resultados', 'ULTIMO.md'), ULTIMO);
    return folder;
  };

  it('with no folder it shows nothing', async () => {
    const w = new PaseWatch({ broadcast: (m) => sent.push(m), file: settings });
    await w.poll();
    expect(w.message()).toEqual({ type: 'lastPase' });
    w.stop();
  });

  it('a chosen folder is kept, read, and survives a restart', async () => {
    const folder = tool();
    const w = new PaseWatch({ broadcast: (m) => sent.push(m), file: settings });
    expect(w.setFolder(folder)).toBe(true);
    await w.poll();
    expect(w.message()).toMatchObject({ folder, pase: { outcome: 'ok', date: '4/12' } });
    w.stop();
    const again = new PaseWatch({ broadcast: () => {}, file: settings });
    expect(again.message().folder).toBe(folder);
    again.stop();
  });

  it('refuses what is not a folder and keeps the one it had', () => {
    const folder = tool();
    const w = new PaseWatch({ broadcast: (m) => sent.push(m), file: settings });
    w.setFolder(folder);
    expect(w.setFolder(path.join(dir, 'no-existe'))).toBe(false);
    expect(w.setFolder('relativa')).toBe(false);
    expect(w.message().folder).toBe(folder);
    expect(w.setFolder('')).toBe(true);
    expect(w.message()).toEqual({ type: 'lastPase' });
    w.stop();
  });
});
