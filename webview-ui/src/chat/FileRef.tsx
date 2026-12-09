import { useContext, useState } from 'react';

import { Button } from '../components/ui/Button.js';
import { writeClipboardText } from '../terminal/clipboard.js';
import { transport } from '../transport/index.js';
import { shortenFolder, splitPath } from './fileRefs.js';
import { PathAgentContext } from './pathAgent.js';

/** A click on a path: the server opens it (documents) or shows it in the
 *  Explorer, never running anything. A relative path is the agent's. */
function useOpenPath(path: string): () => void {
  const id = useContext(PathAgentContext);
  return () => transport.send({ type: 'openPath', path, id });
}

/** «Copiar ruta» → «Copiada» for a moment. */
function useCopied(text: string): [boolean, () => void] {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    void writeClipboardText(text).then((ok) => {
      if (!ok) return;
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };
  return [copied, copy];
}

const icon = (isFolder: boolean) => (isFolder ? 'folder' : 'description');

/**
 * A path alone on its line in an answer: the file's name, its folder cut in
 * the middle (the whole path on hover), «Abrir» and «Copiar ruta».
 */
export function FileCard({ path }: { path: string }) {
  const { name, folder, isFolder } = splitPath(path);
  const open = useOpenPath(path);
  const [copied, copy] = useCopied(path);
  return (
    <div className="flex items-center gap-[0.65em] w-full max-w-[32em] box-border py-[0.35em] pl-[0.4em] pr-[0.35em] border border-solid border-border rounded-xl bg-bg">
      <span className="shrink-0 w-[2.15em] h-[2.15em] rounded-lg bg-active-bg text-accent flex items-center justify-center">
        <span className="material-symbols-sharp text-[1.15em] leading-none" aria-hidden="true">
          {icon(isFolder)}
        </span>
      </span>
      <span className="flex-1 min-w-0 flex flex-col leading-[1.35]" title={path}>
        <span className="truncate text-text font-medium">{name}</span>
        {folder && (
          <span className="truncate text-2xs text-text-muted">{shortenFolder(folder)}</span>
        )}
      </span>
      <Button variant="ghost" size="sm" className="shrink-0 whitespace-nowrap" onClick={open}>
        Abrir
      </Button>
      <Button
        variant="ghost"
        size="sm"
        className="shrink-0 whitespace-nowrap"
        onClick={copy}
        aria-live="polite"
      >
        {copied ? 'Copiada' : 'Copiar ruta'}
      </Button>
    </div>
  );
}

const CHIP_TONE = {
  /** In an answer, on the page: reads as a link. */
  answer: 'bg-bg-thumb text-accent-bright hover:underline',
  /** In your own bubble (bg-active-bg): a light plate, dark text. */
  bubble: 'bg-bg/70 text-text hover:bg-bg',
} as const;

/**
 * A path inside a sentence: a small chip with the file's icon and name (the
 * whole path on hover); a click opens it like the card's «Abrir».
 */
export function FileChip({
  path,
  label,
  tone = 'answer',
}: {
  path: string;
  /** What the text called it (a Markdown link's words); the name otherwise. */
  label?: string;
  tone?: keyof typeof CHIP_TONE;
}) {
  const { name, isFolder } = splitPath(path);
  const open = useOpenPath(path);
  return (
    <button
      type="button"
      onClick={open}
      title={path}
      className={`inline-flex items-center gap-[0.25em] max-w-full align-middle px-[0.35em] rounded-md border-0 cursor-pointer font-medium leading-[1.45] text-left ${CHIP_TONE[tone]}`}
    >
      <span
        className="material-symbols-sharp shrink-0 text-[1.05em] leading-none text-accent"
        aria-hidden="true"
      >
        {icon(isFolder)}
      </span>
      <span className="truncate max-w-[24em]">{label ?? name}</span>
    </button>
  );
}
