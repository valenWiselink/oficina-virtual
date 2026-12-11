import { Fragment, type ReactNode, useContext, useState } from 'react';

import { Button } from '../components/ui/Button.js';
import { TERMINAL_FONT_FAMILY } from '../constants.js';
import { writeClipboardText } from '../terminal/clipboard.js';
import { isRelativePath } from '../terminal/pathLinks.js';
import { transport } from '../transport/index.js';
import { FileCard, FileChip } from './FileRef.js';
import { localPathOf, soloPath } from './fileRefs.js';
import { type ListItem, type MdBlock, parseMarkdown } from './markdownBlocks.js';
import { PathAgentContext } from './pathAgent.js';
import { PrChip } from './PrChip.js';
import { prRef } from './prRef.js';
import { WebLink } from './WebLink.js';
import { safeWebUrl, trimUrlEnd, WEB_URL_SOURCE } from './webLinks.js';

/**
 * An agent's answer, formatted: paragraphs, headings, quotes, nested lists,
 * code with a copy button, tables that scroll on their own, PR links as
 * chips by state, a path alone on its line as a file card (one inside a
 * sentence as a chip) and the "Te toca:" line as a plain paragraph — built
 * as React elements (never as HTML), so nothing in an answer can inject
 * markup into the office. Sizes are relative (em), so the chat's own font
 * size scales all of it.
 */
export function Markdown({ text }: { text: string }) {
  return (
    <div className="flex flex-col gap-[0.7em] min-w-0 leading-[1.6]">
      {parseMarkdown(text).map((block, i) => (
        <Block key={i} block={block} />
      ))}
    </div>
  );
}

function Block({ block }: { block: MdBlock }): ReactNode {
  switch (block.kind) {
    case 'para':
      return (
        <p className="m-0 break-words">
          {block.lines.map((l, i) => (
            <span key={i}>
              {i > 0 && <br />}
              {inline(l)}
            </span>
          ))}
        </p>
      );
    case 'heading':
      return (
        <p
          className={`m-0 mt-[0.3em] text-text font-semibold ${
            block.level === 1 ? 'text-[1.2em]' : block.level === 2 ? 'text-[1.08em]' : ''
          }`}
        >
          {inline(block.text)}
        </p>
      );
    case 'quote':
      return (
        <blockquote className="m-0 pl-[0.8em] border-0 border-l-3 border-solid border-border-strong text-text-2">
          {block.lines.map((l, i) => (
            <span key={i}>
              {i > 0 && <br />}
              {inline(l)}
            </span>
          ))}
        </blockquote>
      );
    case 'list':
      return <List block={block} depth={0} />;
    case 'code':
      return <CodeBlock lang={block.lang} text={block.text} />;
    case 'table':
      return <Table header={block.header} rows={block.rows} />;
    case 'yourTurn':
      return (
        // Plain text at 500, no box (2026-12-08): it reads as part of the answer.
        <p className="m-0 break-words font-medium text-text">Te toca: {inline(block.text)}</p>
      );
    case 'file':
      return <FileCard path={block.path} />;
    case 'rule':
      return <hr className="m-0 border-0 border-t border-solid border-border" />;
  }
}

function List({ block, depth }: { block: Extract<MdBlock, { kind: 'list' }>; depth: number }) {
  const Tag = block.ordered ? 'ol' : 'ul';
  const marker = block.ordered ? 'list-decimal' : depth === 0 ? 'list-disc' : 'list-[circle]';
  return (
    <Tag
      start={block.ordered ? block.start : undefined}
      className={`m-0 pl-[1.5em] flex flex-col gap-[0.35em] marker:text-text-muted ${marker}`}
    >
      {block.items.map((item, i) => (
        <Item key={i} item={item} depth={depth} />
      ))}
    </Tag>
  );
}

function Item({ item, depth }: { item: ListItem; depth: number }) {
  return (
    <li className="pl-[0.2em]">
      <ItemText text={item.text} />
      {item.children.map((child, i) =>
        child.kind === 'list' ? (
          <div key={i} className="mt-[0.35em]">
            <List block={child} depth={depth + 1} />
          </div>
        ) : null,
      )}
    </li>
  );
}

/** An item that is only a path is a file card, like such a paragraph. */
function ItemText({ text }: { text: string }) {
  const path = soloPath(text);
  if (!path) return <>{inline(text)}</>;
  return (
    <div className="py-[0.1em]">
      <FileCard path={path} />
    </div>
  );
}

/** A fenced block: its own horizontal scroll, and «Copiar» at its top right. */
function CodeBlock({ lang, text }: { lang: string; text: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    void writeClipboardText(text).then((ok) => {
      if (!ok) return;
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };
  return (
    <div className="flex items-start gap-[0.4em] rounded-lg bg-bg-thumb min-w-0 max-w-full">
      <pre
        className="flex-1 min-w-0 m-0 pl-[0.85em] py-[0.7em] text-text text-[0.88em] leading-[1.5] overflow-x-auto"
        style={{ fontFamily: TERMINAL_FONT_FAMILY }}
        data-lang={lang || undefined}
      >
        {text}
      </pre>
      <Button
        variant="ghost"
        size="sm"
        onClick={copy}
        aria-live="polite"
        className="shrink-0 mt-[0.35em] mr-[0.35em] flex items-center gap-4 whitespace-nowrap hover:bg-bg!"
      >
        <span className="material-symbols-sharp text-[1.15em] leading-none" aria-hidden="true">
          {copied ? 'check' : 'content_copy'}
        </span>
        {copied ? 'Copiado' : 'Copiar'}
      </Button>
    </div>
  );
}

function Table({ header, rows }: { header: string[]; rows: string[][] }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-solid border-border">
      <table className="w-full border-collapse text-[0.9em]">
        <thead>
          <tr className="bg-bg-thumb">
            {header.map((c, i) => (
              <th key={i} className="text-left font-semibold px-[0.6em] py-[0.35em] align-top">
                {inline(c)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((cells, r) => (
            <tr key={r} className="border-0 border-t border-solid border-border">
              {cells.map((c, i) => (
                <td key={i} className="px-[0.6em] py-[0.35em] align-top">
                  {inline(c)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Code, bold, links, file URLs and Windows drive paths (C:\…), which become
 *  clickable. A bare web address is the one of webLinks.ts: linkPiece gives
 *  the punctuation that ends its sentence back to the text. */
const INLINE = new RegExp(
  `(${[
    /`[^`]+`/.source,
    /\*\*[^*]+\*\*/.source,
    /\[[^\]]+\]\((?:https?:\/\/|file:\/\/\/|[A-Za-z]:[\\/])[^)\s]+\)/.source,
    WEB_URL_SOURCE,
    /file:\/\/\/[^\s)>]*[^\s)>.,;:!?»]/.source,
    /(?<![\w:/\\])[A-Za-z]:[\\/][^\s"'`<>|*?]*[^\s"'`<>|*?.,;:!)\]}»]/.source,
  ].join('|')})`,
  'gi',
);

/** A relative path the agent named in backticks: still code, but a click
 *  looks it up in the agent's folder (the server's openPath). */
function RelativePathLink({ path, children }: { path: string; children: ReactNode }) {
  const id = useContext(PathAgentContext);
  return (
    <button
      type="button"
      onClick={() => transport.send({ type: 'openPath', path, id })}
      title="Abrir en tu PC"
      className="inline p-0 border-0 bg-transparent text-accent-bright hover:underline break-all cursor-pointer text-left [font:inherit]"
    >
      {children}
    </button>
  );
}

function InlineCode({ body }: { body: string }) {
  return (
    <code
      className="px-[0.3em] rounded bg-bg-thumb text-[0.9em]"
      style={{ fontFamily: TERMINAL_FONT_FAMILY }}
    >
      {body}
    </code>
  );
}

/** A piece in backticks: a local path as a file chip, a relative path as
 *  code that opens, anything else as code. */
function codePiece(body: string, key: number): ReactNode {
  const local = localPathOf(body);
  if (local) return <FileChip key={key} path={local} />;
  if (!isRelativePath(body.trim())) return <InlineCode key={key} body={body} />;
  return (
    <RelativePathLink key={key} path={body.trim()}>
      <InlineCode body={body} />
    </RelativePathLink>
  );
}

/** An address with what to show: a PR as its chip, a local path as a file
 *  chip, an http/https address as a web link, anything else as plain text
 *  (no javascript:, no file: to a host — nothing opens by this road). */
function linkTo(address: string, label: string | undefined, key: number): ReactNode {
  const web = safeWebUrl(address);
  if (web && prRef(web)) return <PrChip key={key} href={web} label={label} />;
  const local = localPathOf(address);
  if (local) return <FileChip key={key} path={local} label={label} />;
  if (!web) return label ?? address;
  return <WebLink key={key} href={web} text={label ?? address} />;
}

/** A link (bare or [words](address)); a bare web address leaves the
 *  punctuation after it ("…/pull/3)." keeps its ")." as text). */
function linkPiece(piece: string, key: number): ReactNode {
  const link = piece.match(/^\[([^\]]+)\]\((.+)\)$/);
  if (link) return linkTo(link[2], link[1], key);
  if (!/^https?:/i.test(piece)) return linkTo(piece, undefined, key);
  const written = trimUrlEnd(piece);
  return (
    <Fragment key={key}>
      {linkTo(written, undefined, 0)}
      {piece.slice(written.length)}
    </Fragment>
  );
}

/** Inline code, bold and links inside a line of text. */
function inline(text: string): ReactNode[] {
  return text.split(INLINE).map((piece, i) => {
    if (i % 2 === 0) return piece;
    if (piece.startsWith('`')) return codePiece(piece.slice(1, -1), i);
    if (piece.startsWith('**')) {
      return (
        <strong key={i} className="font-semibold">
          {inline(piece.slice(2, -2))}
        </strong>
      );
    }
    return linkPiece(piece, i);
  });
}
