import { FileChip } from './FileRef.js';
import { userTextParts } from './fileRefs.js';
import { WebLink } from './WebLink.js';

/**
 * Plain text with what it names made clickable: local files (`file:///…`,
 * `F:\…\x.pdf`) as chips that open them, web addresses (http/https) as links
 * that open in the browser. Never parsed as Markdown or HTML; the text
 * around them is kept exactly. `tone` says where it sits: your bubble, or
 * the page (a note, a «Te toca»).
 */
export function LinkedText({
  text,
  tone = 'answer',
}: {
  text: string;
  tone?: 'answer' | 'bubble';
}) {
  return (
    <>
      {userTextParts(text).map((part, i) => {
        if (part.kind === 'text') return <span key={i}>{part.text}</span>;
        if (part.kind === 'url') {
          return <WebLink key={i} href={part.href} text={part.text} tone={tone} />;
        }
        return <FileChip key={i} path={part.path} tone={tone} />;
      })}
    </>
  );
}

/**
 * The text of a message of yours, as you wrote it (line breaks kept), with
 * the files you pasted as chips (the icon and the name, the whole path on
 * hover) and the web addresses as link chips; a click opens them like a path
 * or a link in an answer.
 */
export function UserText({ text }: { text: string }) {
  return (
    <span className="whitespace-pre-wrap break-words">
      <LinkedText text={text} tone="bubble" />
    </span>
  );
}
