import type { PrStatus } from '../../../core/src/messages.js';

const PR_URL = /^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+)\/pull\/(\d+)(?:[/?#][^\s]*)?$/;

export interface PrRef {
  owner: string;
  repo: string;
  number: number;
  /** The plain PR address, as the server keys its status. */
  url: string;
}

/** A GitHub PR link, or undefined for any other address. */
export function prRef(href: string): PrRef | undefined {
  const m = href.match(PR_URL);
  if (!m) return undefined;
  const [, owner, repo, n] = m;
  return { owner, repo, number: Number(n), url: `https://github.com/${owner}/${repo}/pull/${n}` };
}

export type PrLook = 'open' | 'merged' | 'closed' | 'draft' | 'unknown';

export function prLook(status: PrStatus | undefined): PrLook {
  if (!status) return 'unknown';
  if (status.state === 'open' && status.draft) return 'draft';
  return status.state;
}
