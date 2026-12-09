import { type ReactNode, type RefObject, useEffect, useRef, useState } from 'react';

import { Button } from '../components/ui/Button.js';
import type { AgentView } from '../views/agentViews.js';
import { addAttachments, type Attachment, IMAGE_TYPES, imageFiles } from './chatImages.js';

/** What sending answers: nothing when it went, or why it did not. */
export type SendResult = string | undefined;

/** The images to send, each with its ✕. */
function Thumbs({
  images,
  onRemove,
}: {
  images: readonly Attachment[];
  onRemove: (key: string) => void;
}) {
  return (
    <ul
      className="m-0 px-8 pt-4 pb-2 list-none flex flex-wrap gap-6"
      aria-label="Imágenes para mandar"
    >
      {images.map((a) => (
        <li key={a.key} className="relative">
          <img
            src={a.preview}
            alt={a.file.name || 'Imagen pegada'}
            title={a.file.name || 'Imagen pegada'}
            className="block w-56 h-56 object-cover rounded-lg border border-border bg-bg-dark"
          />
          <button
            type="button"
            aria-label={`Sacar ${a.file.name || 'la imagen'}`}
            title="Sacar"
            onClick={() => onRemove(a.key)}
            className="absolute -top-6 -right-6 w-20 h-20 rounded-full border border-border bg-bg text-text-2 hover:text-text flex items-center justify-center cursor-pointer p-0"
          >
            <span className="material-symbols-sharp text-sm" aria-hidden="true">
              close
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** «Adjuntar una imagen»: a small icon that opens the file picker. */
function AttachButton({ disabled, onFiles }: { disabled: boolean; onFiles: (f: File[]) => void }) {
  const picker = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button
        size="icon"
        variant="ghost"
        className="w-32! h-32! shrink-0 text-text-2"
        aria-label="Adjuntar una imagen"
        title="Adjuntar una imagen (también podés pegarla con Ctrl+V o arrastrarla)"
        disabled={disabled}
        onClick={() => picker.current?.click()}
      >
        <span className="material-symbols-sharp text-lg leading-none" aria-hidden="true">
          add_photo_alternate
        </span>
      </Button>
      <input
        ref={picker}
        type="file"
        accept={IMAGE_TYPES.join(',')}
        multiple
        hidden
        onChange={(e) => {
          onFiles(Array.from(e.target.files ?? []));
          e.target.value = '';
        }}
      />
    </>
  );
}

/** The box grows with what you write, up to 140 px, then scrolls. */
function useAutoHeight(box: RefObject<HTMLTextAreaElement | null>, text: string) {
  useEffect(() => {
    const el = box.current;
    // Hidden (the panel closed) it measures 0: keep the CSS height until shown.
    if (!el || el.offsetParent === null) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
    el.style.overflowY = el.scrollHeight > 140 ? 'auto' : 'hidden';
  }, [box, text]);
}

/**
 * Where you write to an agent in its chat (design «Lectura», 2026-12-09): one
 * rounded box with the text on top and, below, the microphone (`leading`),
 * «Adjuntar» and «Enviar». Images pasted with Ctrl+V, dropped on the chat
 * (`dropped`) or chosen with the button show as previews you can take out
 * before sending. Enter sends, Shift+Enter is a new line.
 */
export function Composer({
  view,
  onSend,
  dropped,
  leading,
  focusSignal = 0,
}: {
  view: AgentView;
  /** Sends; keeps what you wrote when it answers why it could not. */
  onSend: (text: string, images: Attachment[]) => Promise<SendResult>;
  /** Images dropped on the chat (a new array each drop). */
  dropped?: File[];
  /** First in the box's row (Jarvis's microphone). */
  leading?: ReactNode;
  /** Changes when something wants the box focused. */
  focusSignal?: number;
}) {
  const [text, setText] = useState('');
  const [images, setImages] = useState<Attachment[]>([]);
  const [note, setNote] = useState<string>();
  const [sending, setSending] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  // Typing while its terminal shows a dialog would answer the dialog instead.
  const blocked = !!view.permission || (view.kind === 'needs' && !!view.blocking);
  useAutoHeight(box, text);
  useEffect(() => {
    if (focusSignal) box.current?.focus();
  }, [focusSignal]);

  const latest = useRef(images);
  latest.current = images;
  const add = useRef((files: File[]) => {
    if (files.length === 0) return;
    const { next, refused } = addAttachments(latest.current, files);
    latest.current = next;
    setImages(next);
    setNote(refused);
    box.current?.focus();
  }).current;
  useEffect(() => {
    if (dropped) add(dropped);
  }, [dropped, add]);

  const remove = (key: string) => {
    const gone = images.find((a) => a.key === key);
    if (gone) URL.revokeObjectURL(gone.preview);
    setImages(images.filter((a) => a.key !== key));
  };
  // Leaving the chat with images not sent: their previews go too.
  useEffect(() => () => latest.current.forEach((a) => URL.revokeObjectURL(a.preview)), []);

  const send = () => {
    const t = text.trim();
    if ((!t && images.length === 0) || blocked || sending) return;
    setSending(true);
    setNote(undefined);
    void onSend(t, images).then((failed) => {
      setSending(false);
      if (failed) {
        setNote(failed);
        return;
      }
      // The previews now belong to the sent message: not revoked here.
      setText('');
      setImages([]);
    });
  };

  const canSend = !blocked && !sending && (!!text.trim() || images.length > 0);
  return (
    <div className="shrink-0 bg-bg px-14 pt-8 pb-12">
      <div className="mx-auto w-full max-w-[46em] flex flex-col gap-6">
        {note && (
          <p className="m-0 px-4 text-2xs text-danger" role="status">
            {note}
          </p>
        )}
        <div
          className={`flex flex-col rounded-2xl border border-border px-6 pt-6 pb-6 transition-[border-color,box-shadow] focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/20 ${
            blocked ? 'bg-bg-dark' : 'bg-bg'
          }`}
        >
          {images.length > 0 && <Thumbs images={images} onRemove={remove} />}
          <textarea
            ref={box}
            rows={1}
            value={text}
            disabled={blocked}
            placeholder={blocked ? 'Primero contestá lo que te pidió' : `Escribile a ${view.name}…`}
            aria-label={`Mensaje para ${view.name}`}
            className="block w-full min-h-28 resize-none text-[1em] leading-normal bg-transparent text-text border-0 px-8 py-3 outline-none placeholder:text-text-muted/70 disabled:cursor-not-allowed"
            onChange={(e) => setText(e.target.value)}
            onPaste={(e) => {
              const files = imageFiles(e.clipboardData.files);
              if (files.length === 0) return;
              // An image (a screenshot): it goes as a preview, not as text.
              e.preventDefault();
              add(files);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
          />
          <div className="flex items-center gap-2 pt-4">
            {leading}
            <AttachButton disabled={blocked} onFiles={add} />
            <span className="flex-1" />
            <Button
              variant="accent"
              size="md"
              className="rounded-[10px]! px-16! disabled:opacity-60 disabled:cursor-default"
              disabled={!canSend}
              onClick={send}
            >
              {sending ? 'Enviando…' : 'Enviar'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
