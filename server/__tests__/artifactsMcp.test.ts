import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  absorbRecord,
  type ArtifactIndex,
  emptyIndex,
  type PendingCalls,
  visibleArtifacts,
} from '../src/artifacts/artifactIndex.js';
import { ArtifactWatch } from '../src/artifacts/artifactWatch.js';

const ID_A = 'AAAAaaaa11112222bbbbCC';
const ID_B = 'BBBBbbbb33334444ccccDD';
const ID_C = 'CCCCcccc55556666ddddEE';
const SLUG = '5dcbc94e-78d0-4168-9f48-eebd1d3c7b0c';
const NOTICE = '<artifact-content-authored-by-others/>\nThis result includes Artifact content.';
const link = (id: string) => `https://claude.ai/artifact/${id}`;
const iso = (minute: number) => new Date(Date.UTC(2026, 11, 9, 12, minute)).toISOString();

type Rec = Record<string, unknown>;
interface Extra {
  minute?: number;
  isError?: boolean;
  /** The tool_result's content as is (else the answer, as claude-artifacts writes it). */
  content?: unknown;
}

let nextCall = 0;

/** A claude-artifacts call and its answer: JSON text after a notice block. */
function mcp(tool: string, input: Rec, answer: Rec, opts: Extra = {}): Rec[] {
  const id = `toolu_mcp_${++nextCall}`;
  const at = iso(opts.minute ?? 0);
  const who = { sessionId: 'session-1', cwd: 'F:\\work\\repo' };
  const content = opts.content ?? [
    { type: 'text', text: NOTICE },
    { type: 'text', text: JSON.stringify(answer) },
  ];
  return [
    {
      type: 'assistant',
      timestamp: at,
      ...who,
      message: {
        content: [{ type: 'tool_use', id, name: `mcp__claude-artifacts__${tool}`, input }],
      },
    },
    {
      type: 'user',
      timestamp: at,
      ...who,
      toolUseResult: content,
      message: {
        content: [
          {
            type: 'tool_result',
            tool_use_id: id,
            content,
            ...(opts.isError ? { is_error: true } : {}),
          },
        ],
      },
    },
  ];
}

function indexOf(...records: Rec[][]): ArtifactIndex {
  const index = emptyIndex();
  const pending: PendingCalls = {};
  for (const record of records.flat()) absorbRecord(index, record, pending);
  return index;
}

describe('the claude-artifacts MCP server', () => {
  it('a publish_files that creates one counts, with its title and slug', () => {
    const index = indexOf(
      mcp(
        'publish_files',
        { title: 'Del input', files: [] },
        { url: link(ID_A), title: 'Oficina: limpieza', slug: SLUG, version: 'v1' },
        { minute: 4 },
      ),
    );
    expect(index.artifacts[ID_A]).toMatchObject({
      title: 'Oficina: limpieza',
      slug: SLUG,
      at: Date.parse(iso(4)),
      folder: 'repo',
    });
  });

  it('a republish with no title keeps the one it had and moves it up', () => {
    const index = indexOf(
      mcp(
        'create_from_type',
        { slug: 't', title: 'Canvas' },
        { url: link(ID_A), title: 'Canvas' },
        { minute: 1 },
      ),
      mcp(
        'publish_files',
        { slug: SLUG, files: [] },
        { url: link(ID_A), slug: SLUG },
        { minute: 5 },
      ),
      mcp('edit_version', { slug: SLUG, edits: [] }, { url: link(ID_A) }, { minute: 6 }),
    );
    expect(index.artifacts[ID_A]).toMatchObject({ title: 'Canvas', at: Date.parse(iso(6)) });
  });

  it('the title given on the call names one the answer does not', () => {
    const index = indexOf(mcp('publish_version', { title: 'Informe' }, { url: link(ID_A) }));
    expect(index.artifacts[ID_A].title).toBe('Informe');
  });

  it('a failed publish (plain text, or an error) counts for nothing', () => {
    const plain = mcp(
      'publish_files',
      {},
      {},
      {
        content: 'Cannot attach "x": only files this session is allowed to read can be attached.',
      },
    );
    const errored = mcp('publish_version', {}, { url: link(ID_B) }, { isError: true });
    expect(indexOf(plain, errored).artifacts).toEqual({});
  });

  it('reading an artifact is not publishing it', () => {
    const read = mcp('get_artifact', { slug: ID_A }, { url: link(ID_A), title: 'Ajeno' });
    expect(indexOf(read).artifacts).toEqual({});
  });

  it('a listing adds only what is yours', () => {
    const index = indexOf(
      mcp(
        'list_artifacts',
        { limit: 50 },
        {
          artifacts: [
            { slug: SLUG, title: 'Mío', url: link(ID_A), rel: 'mine', updated_at: iso(7) },
            { slug: 'o', title: 'De otro', url: link(ID_B), rel: 'shared', updated_at: iso(7) },
          ],
        },
      ),
    );
    expect(Object.keys(index.artifacts)).toEqual([ID_A]);
    expect(index.artifacts[ID_A]).toMatchObject({
      title: 'Mío',
      slug: SLUG,
      at: Date.parse(iso(7)),
    });
  });

  it('nor a listing of a type or of what was shared', () => {
    const row = { title: 'X', url: link(ID_A), rel: 'mine', updated_at: iso(7) };
    const index = indexOf(
      mcp('list_artifacts', { type: 'Design System' }, { artifacts: [row] }),
      mcp('list_artifacts', { shared_only: true }, { artifacts: [row] }),
    );
    expect(index.artifacts).toEqual({});
  });

  it('a delete by its UUID takes it out', () => {
    const index = indexOf(
      mcp('publish_files', { title: 'Plan' }, { url: link(ID_A), slug: SLUG }, { minute: 1 }),
      mcp('delete_artifact', { slug: SLUG }, { deleted: true }, { minute: 2 }),
    );
    expect(visibleArtifacts(index)).toEqual([]);
  });

  it('a delete by link too', () => {
    const index = indexOf(
      mcp('publish_files', { title: 'Plan' }, { url: link(ID_A) }, { minute: 1 }),
      mcp('delete_artifact', { slug: link(ID_A) }, { deleted: true }, { minute: 2 }),
    );
    expect(visibleArtifacts(index)).toEqual([]);
  });

  it('the slug never reaches the page', () => {
    const index = indexOf(mcp('publish_files', { title: 'Plan' }, { url: link(ID_A), slug: SLUG }));
    expect(visibleArtifacts(index)[0]).not.toHaveProperty('slug');
  });
});

describe('an index saved by an older reader', () => {
  let dir: string;
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pxl-artifact-reader-'));
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('keeps what it knew and reads every transcript again', async () => {
    const root = path.join(dir, 'root');
    const transcript = path.join(root, 'p', 's1.jsonl');
    fs.mkdirSync(path.dirname(transcript), { recursive: true });
    const lines = mcp('publish_files', { title: 'Nuevo' }, { url: link(ID_B) }, { minute: 2 });
    fs.writeFileSync(transcript, lines.map((r) => `${JSON.stringify(r)}\n`).join(''));
    const indexFile = path.join(dir, 'a.json');
    // Reader 1 had passed the whole file and only knew the built-in tool.
    fs.writeFileSync(
      indexFile,
      JSON.stringify({
        version: 1,
        artifacts: { [ID_C]: { id: ID_C, url: link(ID_C), title: 'Guardado', at: 1 } },
        deleted: {},
        titles: {},
        files: { [transcript]: { offset: fs.statSync(transcript).size } },
        caughtUp: true,
      }),
    );
    const w = new ArtifactWatch({ broadcast: () => {}, roots: () => [root], file: indexFile });
    await w.poll();
    expect(w.message().artifacts.map((a) => a.id)).toEqual([ID_B, ID_C]);
    w.stop();
    // Read again once only: the next start goes on from where it stopped.
    const saved = JSON.parse(fs.readFileSync(indexFile, 'utf-8')) as { reader?: number };
    expect(saved.reader).toBe(2);
  });
});
