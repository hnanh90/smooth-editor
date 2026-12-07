// Image upload in the built-in dialogs. An upload source opens the file picker and uploads the picked files:
//   { available(): boolean,
//     pick({ multiple, max, signal, onStart, container }) → Promise<{ results: [{ name, url }], total } | null> }
// pick() runs inside the Upload button's click (so the picker keeps the user activation), calls onStart() once
// files were picked, and resolves null when the picker was cancelled, the pick was superseded or `signal` aborted.
// JS hosts get jsUploadSource() over their uploadImage option; the Blazor adapter brings its own source.

import { safeUrl } from '../../util.js';
import { el } from './fields.js';

/** Most images uploaded from one pick; the rest are skipped with one error. */
export const MAX_FILES = 20;

/** Default alt text from a file name: the last extension dropped, `-` and `_` turned into spaces. */
export function altFromFileName(name) {
  const base = String(name ?? '').replace(/^.*[\\/]/, '');
  const dot = base.lastIndexOf('.');
  return (dot >= 0 ? base.slice(0, dot) : base).replace(/[-_]/g, ' ');
}

/**
 * The upload source of a JS host: a hidden file input of its own (appended to `container`, removed afterwards),
 * then `uploadImage(file, { signal })` for each of the first `max` files in order. A file larger than
 * `maxBytes`, a throw and anything but a string give `url: null`. A new pick resolves the pending one with null.
 */
export function jsUploadSource(uploadImage, maxBytes) {
  let pending = null;
  return {
    available: () => true,
    pick({ multiple, max = 1, signal, onStart, container }) {
      pending?.(null);
      return new Promise((resolve) => {
        const input = el('input', { type: 'file', accept: 'image/*' });
        input.hidden = true;
        input.multiple = !!multiple;
        let done = false;
        const finish = (value) => {
          if (done) return;
          done = true;
          if (pending === finish) pending = null;
          input.removeEventListener('change', onChange);
          input.removeEventListener('cancel', onCancel);
          signal?.removeEventListener('abort', onAbort);
          input.remove();
          resolve(value);
        };
        const onCancel = () => finish(null);
        const onAbort = () => finish(null);
        const onChange = async () => {
          const files = [...(input.files ?? [])];
          input.remove();
          if (!files.length) return finish(null);
          onStart?.();
          const results = [];
          for (const file of files.slice(0, Math.max(1, max))) {
            if (done || signal?.aborted) return finish(null);
            let url = null;
            if (file.size <= maxBytes) {
              try {
                const value = await uploadImage(file, { signal });
                url = typeof value === 'string' ? value : null;
              } catch {
                url = null;
              }
            }
            results.push({ name: file.name, url });
          }
          finish(signal?.aborted ? null : { results, total: files.length });
        };
        pending = finish;
        input.addEventListener('change', onChange);
        input.addEventListener('cancel', onCancel);
        if (signal?.aborted) return finish(null);
        signal?.addEventListener('abort', onAbort, { once: true });
        (container ?? document.body).append(input);
        input.click();
      });
    },
  };
}

/** Results as { name, url }: `url` is the safeUrl() of a string, '' for anything else (blob:, data:, //x, …). */
export function checkResults(results) {
  return (Array.isArray(results) ? results : []).map((r) => ({
    name: String(r?.name ?? ''),
    url: typeof r?.url === 'string' ? safeUrl(r.url) : '',
  }));
}

/**
 * The Upload button of a dialog (`form` from formDialog). A click calls source.pick() at once. Once files are
 * picked the dialog is busy (Save and Enter wait, the button says "Uploading…") and its errors are cleared.
 * `onResults(results, total)` gets the checked results of the latest pick (never after the dialog closed)
 * and returns the errors to add.
 */
export function uploadButton({ form, ctx, source, multiple, onResults }) {
  const { bind } = form;
  let uploading = false;
  let serial = 0;
  const button = el('button', { type: 'button', class: 'se-btn' });
  bind.fn((l) => {
    button.textContent = uploading ? l.uploading : l.upload;
  });
  // A focused control that becomes disabled loses focus to <body> in browsers, which would take Esc and the Tab
  // trap with it. So before the Upload and Save buttons are disabled, focus on either moves to the dialog; when
  // the upload ends it comes back to this button if it is still on the dialog.
  let movedFocus = false;
  const setUploading = (value) => {
    const { dialog, foot } = form.shell;
    if (value) {
      const active = document.activeElement;
      movedFocus = active === button || active === foot.querySelector('.se-btn--primary');
      if (movedFocus) dialog.focus();
    }
    uploading = value;
    button.disabled = value;
    form.setBusy(value);
    button.textContent = value ? bind.labels.uploading : bind.labels.upload;
    if (!value) {
      if (movedFocus && document.activeElement === dialog) button.focus();
      movedFocus = false;
    }
  };

  button.addEventListener('click', () => {
    if (uploading || ctx.closed) return;
    const mine = ++serial;
    const onStart = () => {
      if (mine !== serial || ctx.closed) return;
      setUploading(true);
      form.setErrors([]);
    };
    let picked;
    try {
      picked = source.pick({ multiple, max: multiple ? MAX_FILES : 1, signal: ctx.signal, onStart, container: form.body });
    } catch {
      return;
    }
    Promise.resolve(picked).then(
      (result) => {
        if (mine !== serial || ctx.signal.aborted) return;
        if (result) form.addErrors(onResults(checkResults(result.results), Number(result.total) || 0));
        setUploading(false);
      },
      () => {
        if (mine === serial && !ctx.signal.aborted) setUploading(false);
      },
    );
  });
  return button;
}

/**
 * The Upload button of the image grid and slider dialogs (several files). Once one URL is accepted the blank
 * rows go; each accepted file adds a row (alt text from its name); each failure adds errorUpload, and more than
 * MAX_FILES picked files add errorTooManyFiles.
 */
export function itemsUpload({ form, ctx, source, items }) {
  const onResults = (results, total) => {
    const errors = [];
    if (results.some((r) => r.url)) items.dropBlank();
    for (const r of results) {
      if (r.url) items.append({ src: r.url, alt: altFromFileName(r.name), caption: '' });
      else errors.push({ key: 'errorUpload', arg: r.name });
    }
    if (total > MAX_FILES) errors.push({ key: 'errorTooManyFiles', arg: MAX_FILES });
    return errors;
  };
  return uploadButton({ form, ctx, source, multiple: true, onResults });
}
