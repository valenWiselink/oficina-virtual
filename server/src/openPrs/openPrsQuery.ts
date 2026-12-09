/**
 * The user's open pull requests, and those that ask them for a review, in one
 * GitHub GraphQL search through their own `gh` login: the office keeps no
 * token. gh runs with execFile and no shell; the query is a fixed string.
 * On Windows libuv finds gh.exe on PATH by itself (as in prWatch.ts).
 */

import { execFile } from 'child_process';

import type { OpenPr, OpenPrChecks } from '../../../core/src/messages.js';

const GH_TIMEOUT_MS = 20_000;
const MINE_MAX = 30;
const REVIEW_MAX = 20;

const QUERY = `query {
  mine: search(query: "is:pr is:open author:@me archived:false sort:updated-desc", type: ISSUE, first: ${MINE_MAX}) { nodes { ...pr } }
  review: search(query: "is:pr is:open review-requested:@me archived:false sort:updated-desc", type: ISSUE, first: ${REVIEW_MAX}) { nodes { ...pr } }
}
fragment pr on PullRequest {
  number title url isDraft updatedAt
  repository { nameWithOwner }
  commits(last: 1) { nodes { commit { statusCheckRollup { state } } } }
}`;

/** `off`: gh is missing or logged out (asking again soon is pointless). */
export type OpenPrsAnswer =
  { kind: 'prs'; prs: OpenPr[] } | { kind: 'off' | 'retry'; reason: string };

export type OpenPrsQuery = () => Promise<OpenPrsAnswer>;

type Fields = Record<string, unknown>;
const fields = (v: unknown): Fields =>
  v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Fields) : {};
const nodesOf = (v: unknown): Fields[] => {
  const nodes = fields(v).nodes;
  return Array.isArray(nodes) ? nodes.map(fields) : [];
};

/** GitHub's rollup of the last commit's checks, in four words. */
export function checksOf(state: unknown): OpenPrChecks {
  if (state === 'SUCCESS') return 'ok';
  if (state === 'FAILURE' || state === 'ERROR') return 'failing';
  if (state === 'PENDING' || state === 'EXPECTED') return 'pending';
  return 'none';
}

function prOf(node: Fields, reviewRequested: boolean): OpenPr | undefined {
  const url = typeof node.url === 'string' ? node.url : '';
  const number = typeof node.number === 'number' ? node.number : NaN;
  const repo = fields(node.repository).nameWithOwner;
  if (
    !/^https:\/\/github\.com\//.test(url) ||
    !Number.isInteger(number) ||
    typeof repo !== 'string'
  ) {
    return undefined;
  }
  const last = nodesOf(node.commits)[0];
  const updated = Date.parse(String(node.updatedAt));
  return {
    url,
    number,
    repo,
    title: typeof node.title === 'string' ? node.title : '',
    draft: node.isDraft === true,
    checks: checksOf(fields(fields(last?.commit).statusCheckRollup).state),
    reviewRequested,
    updatedAt: Number.isNaN(updated) ? 0 : updated,
  };
}

/** gh's JSON into the list: theirs first, newest first; a PR in both lists once. */
export function parseOpenPrs(stdout: string): OpenPrsAnswer {
  let data: Fields;
  try {
    data = fields(fields(JSON.parse(stdout)).data);
  } catch {
    return { kind: 'retry', reason: 'unreadable gh output' };
  }
  if (!('mine' in data)) return { kind: 'retry', reason: 'no search in gh output' };
  const seen = new Set<string>();
  const prs: OpenPr[] = [];
  const add = (list: unknown, review: boolean) => {
    for (const node of nodesOf(list)) {
      const pr = prOf(node, review);
      if (!pr || seen.has(pr.url)) continue;
      seen.add(pr.url);
      prs.push(pr);
    }
  };
  add(data.mine, false);
  add(data.review, true);
  return { kind: 'prs', prs };
}

function failureOf(err: {
  code?: string | number;
  message?: string;
  stderr?: string;
}): OpenPrsAnswer {
  if (err.code === 'ENOENT') return { kind: 'off', reason: 'gh is not installed' };
  const said = String(err.stderr ?? err.message ?? '');
  if (/auth login|not logged|authentication/i.test(said)) {
    return { kind: 'off', reason: 'gh is not logged in' };
  }
  return { kind: 'retry', reason: said.split('\n')[0]?.slice(0, 200) || 'gh failed' };
}

/** One real search. Never rejects: failing is an answer. */
export const queryOpenPrs: OpenPrsQuery = () =>
  new Promise((resolve) => {
    execFile(
      'gh',
      ['api', 'graphql', '-f', `query=${QUERY}`],
      { timeout: GH_TIMEOUT_MS, windowsHide: true, maxBuffer: 4 * 1024 * 1024 },
      (err, stdout, stderr) => {
        if (err) {
          resolve(failureOf(Object.assign(err, { stderr: String(stderr) })));
          return;
        }
        resolve(parseOpenPrs(String(stdout)));
      },
    );
  });
