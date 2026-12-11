// A Link dialog rendered by React, shown through <SmoothEditor onOpenDialog> (see App.tsx). It reuses the built-in
// dialog classes of smooth-editor.css and the core's labels (no new texts), and validates with safeLinkUrl, as the
// built-in dialog does. The editor may close the dialog on its own (a new value, read-only, another dialog, unmount):
// ctx.signal aborts, and the dialog closes with it.
import { useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { safeLinkUrl, type DialogContext, type SmoothEditorLabels } from '@hnanh90/smooth-editor';

export interface LinkDialogProps {
  /** The link's current href ('' when inserting). */
  href: string;
  ctx: DialogContext<'link'>;
  labels: Readonly<SmoothEditorLabels>;
  /** Closed; restoreFocus is true for Cancel and Esc (the editor does not refocus after a host dialog). */
  onClose: (restoreFocus: boolean) => void;
}

export function LinkDialog({ href, ctx, labels, onClose }: LinkDialogProps) {
  const id = useId();
  const [url, setUrl] = useState(href);
  const [invalid, setInvalid] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const restoreFocus = useRef(false);
  const close = useRef(onClose);
  const isEdit = href.trim() !== '';

  useLayoutEffect(() => {
    close.current = onClose;
  });

  useEffect(() => {
    const onAbort = () => close.current(restoreFocus.current);
    // The context can close before this mounts (the editor got a new value or went away in the same tick).
    if (ctx.signal.aborted) {
      onAbort();
      return;
    }
    ctx.signal.addEventListener('abort', onAbort);
    input.current?.focus();
    return () => ctx.signal.removeEventListener('abort', onAbort);
  }, [ctx]);

  function save(e: FormEvent) {
    e.preventDefault();
    const value = url.trim();
    // Empty removes the link (the hint says so); anything else must pass safeLinkUrl().
    if (value && !safeLinkUrl(value)) {
      setInvalid(true);
      input.current?.focus();
      return;
    }
    ctx.apply({ href: value }); // focuses the editor
  }

  function cancel() {
    restoreFocus.current = true;
    ctx.cancel();
  }

  return createPortal(
    <div
      className="se-dialog-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) e.preventDefault();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) cancel();
      }}
    >
      <form
        className="se-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        noValidate
        onKeyDown={(e) => {
          if (e.key !== 'Escape') return;
          e.preventDefault();
          cancel();
        }}
        onSubmit={save}
      >
        <div className="se-dialog__head">
          <h2 id={`${id}-title`} className="se-dialog__title">{labels.link}</h2>
        </div>
        <div className="se-dialog__body">
          <label className="se-field">
            <span>{labels.linkUrl}</span>
            <input
              ref={input}
              type="url"
              placeholder="https://"
              value={url}
              aria-invalid={invalid}
              onChange={(e) => {
                setUrl(e.target.value);
                setInvalid(false);
              }}
            />
            <small>{labels.linkHint}</small>
          </label>
          {invalid && (
            <p className="se-error" role="alert">
              {labels.errorLinkUrl}
            </p>
          )}
        </div>
        <div className="se-dialog__foot">
          {isEdit && (
            <button type="button" className="se-btn se-btn--danger" onClick={() => ctx.apply({ href: '' })}>
              {labels.remove}
            </button>
          )}
          <span className="se-spacer" />
          <button type="button" className="se-btn" onClick={cancel}>
            {labels.cancel}
          </button>
          <button type="submit" className="se-btn se-btn--primary">
            {isEdit ? labels.save : labels.insert}
          </button>
        </div>
      </form>
    </div>,
    document.body,
  );
}
