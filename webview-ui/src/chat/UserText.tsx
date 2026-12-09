import { FileChip } from './FileRef.js';
import { userTextParts } from './fileRefs.js';

/**
 * The text of a message of yours, as you wrote it (line breaks kept), with
 * the files you pasted (`file:///…` and `F:\…\x.pdf`) as chips: the icon and
 * the name, the whole path on hover; a click opens it like a path in an
 * answer. Plain text otherwise — never parsed as Markdown or HTML.
 */
export function UserText({ text }: { text: string }) {
  return (
    <span className="whitespace-pre-wrap break-words">
      {userTextParts(text).map((part, i) =>
        part.kind === 'text' ? (
          <span key={i}>{part.text}</span>
        ) : (
          <FileChip key={i} path={part.path} tone="bubble" />
        ),
      )}
    </span>
  );
}
