// Blazor adapter: the RCL bundle's entry (_content/SmoothEditor/smooth-editor.js), called by SmoothEditor.razor.cs.
// It runs createEditor() with the built-in toolbar and dialogs inside the mount element Blazor renders, and bridges
// uploads to the two hidden InputFiles Blazor renders next to it: JS only calls .click() on them and listens to
// their change and cancel events; the files go to .NET through Blazor's own InputFile stream.
//   JS → .NET: NotifyChanged(), BeginUpload(token, max) before opening the picker, CancelUpload(token)
//   .NET → JS: uploadResult(id, token, results, total) with [{ name, url }]; an older token is ignored.

import { createEditor, HOST_UPLOAD } from './editor.js';
import { MAX_FILES } from './ui/dialogs/upload.js';

const instances = new Map();
const encoder = new TextEncoder();
const noop = () => {};
let nextId = 1;

/**
 * Opens the picker of `input` for one upload. Resolves { results, total } from uploadResult(), or null when
 * the picker was cancelled, the dialog closed, a newer pick started or the editor was disposed.
 */
function pick(entry, dotnet, input, max, signal, onStart) {
  if (!input) return Promise.resolve(null);
  entry.pending?.resolve(null);
  return new Promise((resolve) => {
    const token = ++entry.lastToken;
    let done = false;
    const finish = (value) => {
      if (done) return;
      done = true;
      input.removeEventListener('change', onChange);
      input.removeEventListener('cancel', onCancel);
      signal?.removeEventListener('abort', onAbort);
      if (entry.pending?.token === token) entry.pending = null;
      resolve(value);
    };
    const cancel = () => {
      dotnet.invokeMethodAsync('CancelUpload', token).catch(noop);
      finish(null);
    };
    const onChange = () => onStart?.();
    const onCancel = () => cancel();
    const onAbort = () => cancel();
    entry.pending = { token, resolve: finish };
    if (signal?.aborted) return finish(null);
    input.addEventListener('change', onChange, { once: true });
    input.addEventListener('cancel', onCancel, { once: true });
    signal?.addEventListener('abort', onAbort, { once: true });
    // .NET learns the token before the picker opens; never awaited, so the click keeps the user activation.
    dotnet.invokeMethodAsync('BeginUpload', token, max).catch(noop);
    input.click();
  });
}

/**
 * Creates an editor inside `mount` (the element Blazor renders empty) and returns its id.
 * options: { html, outputMode, blocks, placeholder, theme, labels, readOnly, debounce, requireAltText, upload }
 * `imagesInput` (multiple) and `imageInput` (one file) are the hidden InputFile elements.
 */
export function create(mount, options, dotnet, imagesInput, imageInput) {
  const o = options ?? {};
  const id = nextId++;
  const entry = { editor: null, upload: !!o.upload, pending: null, lastToken: 0 };
  const source = {
    available: () => entry.upload && !!(imagesInput || imageInput),
    pick: ({ multiple, signal, onStart }) =>
      pick(entry, dotnet, multiple ? imagesInput : imageInput, multiple ? MAX_FILES : 1, signal, onStart),
  };
  entry.editor = createEditor(mount, {
    html: o.html,
    outputMode: o.outputMode,
    blocks: o.blocks,
    placeholder: o.placeholder,
    theme: o.theme,
    labels: o.labels,
    readOnly: o.readOnly,
    requireAltText: o.requireAltText,
    changeDelay: o.debounce ?? 300,
    toolbar: 'builtin',
    [HOST_UPLOAD]: source,
    onDirty: () => dotnet.invokeMethodAsync('NotifyChanged').catch(noop),
  });
  instances.set(id, entry);
  return id;
}

/** Delivers the upload results of `token`. Ignored when that pick is no longer the pending one. */
export function uploadResult(id, token, results, total) {
  const pending = instances.get(id)?.pending;
  if (!pending || pending.token !== token) return;
  pending.resolve({ results: Array.isArray(results) ? results : [], total: Number(total) || 0 });
}

/** Current HTML as UTF-8 bytes. Blazor reads it as a stream, so large articles never hit the SignalR message limit. */
export function getHtml(id) {
  const entry = instances.get(id);
  return encoder.encode(entry ? entry.editor.getHtml() : '');
}

export function setHtml(id, html) {
  instances.get(id)?.editor.setHtml(html);
}

/** The changed options: the editor's own (labels, placeholder, blocks, theme, …) plus `upload` (the Upload button). */
export function setOptions(id, options) {
  const entry = instances.get(id);
  if (!entry || !options || typeof options !== 'object') return;
  const { upload, ...rest } = options;
  if (upload !== undefined) entry.upload = !!upload;
  entry.editor.setOptions(rest);
}

export function focus(id) {
  instances.get(id)?.editor.focus();
}

export function dispose(id) {
  const entry = instances.get(id);
  if (!entry) return;
  instances.delete(id);
  entry.pending?.resolve(null);
  entry.editor.destroy();
}
