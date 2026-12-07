// Framework-free editor core: createEditor(root, options).
// It renders its own toolbar ('builtin'), wires toolbar markup that the host renders (adopt mode), or has no
// toolbar at all. Toolbar markup uses data attributes:
//   data-se-cmd="bold"            run a command (data-se-arg passes an argument; <select> passes its value)
//   data-se-dialog="imageGrid"    open the dialog for a block (onOpenDialog, or a built-in dialog)
//   data-se-active="bold"         gets .is-active / aria-pressed when the state is on
//   data-se-when="table"          only shown while the cursor is inside that block
// Nothing here touches `document` until createEditor() is called.

import { Editor, Extension } from '@tiptap/core';
import { NodeSelection, TextSelection } from '@tiptap/pm/state';
import StarterKit from '@tiptap/starter-kit';
import { Placeholder } from '@tiptap/extensions';
import { BLOCKS, DIALOG_NODES } from './blocks/index.js';
import { insertionPoint } from './blocks/insert.js';
import { isSafeCssValue, resolveTheme, themeVariables } from './theme.js';
import { inlineHtml } from './inline.js';
import { safeLinkUrl } from './util.js';
import { runCommand } from './commands.js';
import { resolveLabels } from './labels.js';
import { renderToolbar, bindToolbar, syncToolbar } from './ui/toolbar.js';
import { BUILTIN_DIALOGS } from './ui/dialogs/index.js';
import { jsUploadSource } from './ui/dialogs/upload.js';

/** Roots that host a live editor (a second createEditor on one of them throws until destroy()). */
const roots = new WeakSet();

/**
 * Option key of a host upload source (the Blazor adapter's bridge to its hidden InputFiles). Internal: not
 * exported from index.js. The source is { available(): boolean, pick({ multiple, max, signal, onStart, container })
 * → Promise<{ results: [{ name, url }], total } | null> }; when set it replaces the uploadImage source.
 */
export const HOST_UPLOAD = Symbol('smooth-editor.hostUpload');

/** The default maxUploadBytes (10 MB). Internal: the element reads it; not exported from index.js. */
export const DEFAULT_MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

const has = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);

/**
 * Links keep only an href that passes safeLinkUrl() (trimmed); an unsafe href is removed, so the text stays
 * without a link. Every other attribute (class, target, rel, title, ...) is dropped: the editor renders
 * links with rel="noopener noreferrer" and nothing else.
 */
function cleanLinks(root) {
  for (const a of root.querySelectorAll('a')) {
    const href = safeLinkUrl(a.getAttribute('href'));
    for (const name of a.getAttributeNames()) a.removeAttribute(name);
    if (href) a.setAttribute('href', href);
  }
}

/**
 * Inline-mode HTML carries style attributes that Tiptap would read as marks
 * (font-weight → bold, text-decoration → underline). The editor never needs them
 * (blocks are rebuilt from classes and data-*), so drop them before parsing.
 * Links are cleaned too (see cleanLinks and linkTextHref).
 */
function normalizeInput(html) {
  if (!html) return '';
  const tpl = document.createElement('template');
  tpl.innerHTML = String(html);
  for (const el of tpl.content.querySelectorAll('[style]')) el.removeAttribute('style');
  cleanLinks(tpl.content);
  return tpl.innerHTML;
}

/** Pasted or dropped HTML keeps its styles (Tiptap reads marks from them) but its links are cleaned. */
function cleanPastedHtml(html) {
  if (!html) return '';
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  cleanLinks(tpl.content);
  return tpl.innerHTML;
}

/**
 * The href a link gets, checked with safeLinkUrl(); '' when not allowed.
 * Tiptap's autolink and paste rules pass the text as typed ("example.com", "a@b.example") to
 * isAllowedUri and shouldAutoLink, then link it as https://example.com or mailto:a@b.example.
 * A value that already has a scheme (javascript:, data:, mailto:, ...) or starts with `/` is checked
 * as it is; only scheme-less text is checked in that final form (so "host:port" text is not autolinked).
 * This also lets parseHTML accept a scheme-less href, which is why normalizeInput() and
 * cleanPastedHtml() drop unsafe hrefs first.
 */
function linkTextHref(text) {
  const s = String(text ?? '').trim();
  if (/^[a-z][a-z0-9+.-]*:/i.test(s) || s.startsWith('/')) return safeLinkUrl(s);
  if (s.includes('@') && !/[/:]/.test(s)) return safeLinkUrl(`mailto:${s}`);
  return safeLinkUrl(`https://${s}`);
}

/** Tiptap 3.35's default shouldAutoLink, plus the URL rule (also covers pasting a URL over a selection). */
function shouldAutoLink(text) {
  if (!linkTextHref(text)) return false;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(text) || (/^[a-z][a-z0-9+.-]*:/i.test(text) && !text.includes('@'))) return true;
  const hostname = (text.includes('@') ? text.split('@').pop() : text).split(/[/?#:]/)[0];
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(hostname)) return false;
  return /\./.test(hostname);
}

// Tiptap's TrailingNode adds an empty paragraph after a final non-paragraph block on any transaction
// (setHtml, any edit), but not when the editor is created with content. Saved HTML must round-trip on
// both load paths, so empty paragraphs at the very end are dropped (the editor adds one back for typing).
const TRAILING_EMPTY_PARAGRAPHS = /(?:<p><\/p>)+$/;

function buildHtml(inst) {
  // Not editor.isEmpty: it ignores attributes, so it calls a media block with an image but no text empty.
  // A document of only empty text blocks (<p></p>, or a heading picked but never typed in) saves as '',
  // so hosts can tell an empty article apart. Media, callout and steps are not textblocks, so they are kept.
  const { doc } = inst.tiptap.state;
  if (doc.content.content.every((n) => n.isTextblock && n.content.size === 0)) return '';
  const html = inst.tiptap.getHTML().replace(TRAILING_EMPTY_PARAGRAPHS, '');
  if (!html) return '';
  return inst.outputMode === 'inline' ? inlineHtml(html, inst.theme) : html;
}

/**
 * Current HTML ('' after destroy). Cached per document, output mode and theme: framework bindings read it on every
 * render. ProseMirror documents are immutable and setOptions({ theme }) replaces inst.theme, so a change to any of
 * the three misses the cache.
 */
function currentHtml(inst) {
  if (inst.destroyed) return '';
  const { doc } = inst.tiptap.state;
  const c = inst.htmlCache;
  if (c && c.doc === doc && c.mode === inst.outputMode && c.theme === inst.theme) return c.html;
  const html = buildHtml(inst);
  inst.htmlCache = { doc, mode: inst.outputMode, theme: inst.theme, html };
  return html;
}

/** Calls a host callback. An exception is rethrown later (window.onerror sees it) and never breaks a dispatch. */
function callHost(fn, ...args) {
  if (typeof fn !== 'function') return undefined;
  try {
    return fn(...args);
  } catch (err) {
    queueMicrotask(() => {
      throw err;
    });
    return undefined;
  }
}

const pickMode = (value) => (value === 'inline' ? 'inline' : 'classes');

/** requireAltText: true unless false (null and undefined give the default, true). */
const pickRequireAlt = (value) => (value == null ? true : !!value);

/** A finite size above 0, else the default (10 MB). */
function pickMaxBytes(value) {
  const n = Number(value);
  return value != null && Number.isFinite(n) && n > 0 ? n : DEFAULT_MAX_UPLOAD_BYTES;
}

/** A finite delay of 0 ms or more, else the default (300 ms). */
function pickDelay(value) {
  const n = Number(value);
  return value != null && Number.isFinite(n) && n >= 0 ? n : 300;
}

/** An Element to mount dialogs in, else null (document.body). */
const pickContainer = (value) => (value && value.nodeType === 1 ? value : null);

/**
 * 'builtin' mode: sets --se-min-height on the .se-editor frame. A finite number is in px; a string is trimmed.
 * null, undefined and '' remove it. Any other value, or one that fails the theme's safety rule, is ignored (the
 * previous value stays). Adopt mode and toolbar: false never touch host elements.
 */
function applyMinHeight(inst, value) {
  if (!inst.frame) return;
  if (value == null || (typeof value === 'string' && !value.trim())) {
    inst.frame.style.removeProperty('--se-min-height');
    return;
  }
  let min = null;
  if (typeof value === 'number') min = Number.isFinite(value) ? `${value}px` : null;
  else if (typeof value === 'string') min = value.trim();
  if (min !== null && isSafeCssValue(min)) inst.frame.style.setProperty('--se-min-height', min);
}

/** The upload source of the next dialog: the host's (when available), else one over uploadImage, else null. */
function uploadSource(inst) {
  if (inst.hostUpload) return inst.hostUpload.available?.() === false ? null : inst.hostUpload;
  if (typeof inst.uploadImage === 'function') return jsUploadSource(inst.uploadImage, inst.maxUploadBytes);
  return null;
}

/** Block names to show: the given list (unknown names dropped) or every block, limited to `loaded` when given. */
function pickBlocks(value, loaded) {
  const names = Array.isArray(value) ? value : Object.keys(BLOCKS);
  return new Set(names.filter((b) => typeof b === 'string' && has(BLOCKS, b) && (!loaded || loaded.has(b))));
}

// --- Notifications ---------------------------------------------------------------------------------------

function flush(inst) {
  clearTimeout(inst.timer);
  inst.timer = 0;
  if (!inst.dirty || inst.destroyed) return;
  inst.dirty = false;
  callHost(inst.onDirty);
  if (inst.destroyed) return; // onDirty may destroy the editor
  if (typeof inst.onChange === 'function') callHost(inst.onChange, currentHtml(inst));
}

function schedule(inst) {
  clearTimeout(inst.timer);
  inst.timer = setTimeout(() => flush(inst), inst.changeDelay);
}

// --- Dialogs ---------------------------------------------------------------------------------------------

/** True when `type` is 'link' or a loaded block that is edited through a dialog. */
function isDialogType(inst, type) {
  if (type === 'link') return true;
  return typeof type === 'string' && inst.loaded.has(type) && !!BLOCKS[type].dialog;
}

/** True when opening `type` would show something: the host handles dialogs, or a built-in dialog exists. */
function canOpenDialog(inst, type) {
  return isDialogType(inst, type) && (typeof inst.onOpenDialog === 'function' || has(BUILTIN_DIALOGS, type));
}

/**
 * After inserting an atom block (image grid, slider) that nothing follows in its parent (a table cell, a callout,
 * a list item, the document, ...): an empty paragraph after it, with the cursor there, so the next insert or typing
 * goes below it. Otherwise the new block stays selected. Runs in the insert's transaction (one undo step).
 */
function lineAfterAtom(tr, nodeType) {
  const sel = tr.selection;
  if (!(sel instanceof NodeSelection) || sel.node.type !== nodeType || !nodeType.isBlock) return;
  const $end = tr.doc.resolve(sel.to);
  const index = $end.index();
  const { paragraph } = tr.doc.type.schema.nodes;
  if (index < $end.parent.childCount || !$end.parent.canReplaceWith(index, index, paragraph)) return;
  tr.insert(sel.to, paragraph.create());
  tr.setSelection(TextSelection.create(tr.doc, sel.to + 1));
}

/** Inserts or updates from dialog values. `pos` is the node's position, or null to insert at the selection. */
function applyAttrs(inst, type, pos, attrs) {
  const editor = inst.tiptap;

  if (type === 'link') {
    const href = safeLinkUrl(attrs.href);
    const chain = editor.chain().focus().extendMarkRange('link');
    if (!href) return chain.unsetLink().run();
    if (editor.state.selection.empty && !editor.isActive('link')) {
      const text = String(attrs.text ?? '').trim() || href;
      return chain.insertContent({ type: 'text', text, marks: [{ type: 'link', attrs: { href } }] }).run();
    }
    return chain.setLink({ href }).run();
  }

  const block = BLOCKS[type];
  const clean = block.dialog.clean ? block.dialog.clean(attrs) : attrs;
  const nodeType = editor.schema.nodes[type];
  if (!nodeType) return false;

  if (pos !== null) {
    const node = editor.state.doc.nodeAt(pos);
    if (!node || node.type !== nodeType) return false;
    if (block.dialog.apply) return block.dialog.apply(editor, pos, clean);
    if (type === 'badge' && !String(clean.text ?? '').trim()) {
      return editor.chain().focus().deleteRange({ from: pos, to: pos + node.nodeSize }).run();
    }
    return editor
      .chain()
      .focus()
      .command(({ tr }) => {
        tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...clean });
        if (node.isAtom) tr.setSelection(NodeSelection.create(tr.doc, pos));
        return true;
      })
      .run();
  }

  if (block.dialog.apply) return block.dialog.apply(editor, null, clean);
  if (type === 'badge' && !String(clean.text ?? '').trim()) return false;
  const content = block.dialog.content?.();
  const json = content ? { type, attrs: clean, content } : { type, attrs: clean };
  const at = insertionPoint(editor.state.selection);
  const insert = () => {
    const chain = editor.chain().focus();
    return at === null ? chain.insertContent(json) : chain.insertContentAt(at, json);
  };
  if (!content) {
    return insert()
      .command(({ tr }) => {
        lineAfterAtom(tr, nodeType);
        return true;
      })
      .run();
  }

  // Blocks with editable content: put the cursor in the new block's first line, ready to type.
  const from = at ?? editor.state.selection.from;
  const ok = insert().run();
  let target = null;
  editor.state.doc.descendants((n, p) => {
    if (target === null && n.type === nodeType && p >= from - 1) target = p;
    return target === null;
  });
  if (target !== null) editor.commands.setTextSelection(target + 2);
  return ok;
}

/**
 * The open dialog's context. One per editor; closing it for any reason aborts `signal`.
 * `pos` follows the node through every transaction (see onTransaction).
 */
function createContext(inst, type, pos) {
  const controller = new AbortController();
  const rec = { type, pos, closed: false, dialog: null, restore: false };

  /** Stops tracking; afterwards nothing can apply through this context. */
  const detach = (restoreFocus) => {
    rec.closed = true;
    if (inst.context === rec) inst.context = null;
    rec.restore = restoreFocus && !!rec.dialog?.hasFocus?.();
  };
  /** Aborts the signal (built-in dialogs remove their DOM) and gives focus back to the editor if it was inside. */
  const finish = () => {
    controller.abort();
    if (rec.restore && !inst.destroyed && inst.tiptap.isEditable) inst.tiptap.commands.focus();
  };
  rec.close = (restoreFocus = true) => {
    if (rec.closed) return;
    detach(restoreFocus);
    finish();
  };

  rec.ctx = Object.freeze({
    type,
    get pos() {
      return rec.pos;
    },
    isEdit: pos !== null,
    signal: controller.signal,
    get closed() {
      return rec.closed;
    },
    apply(attrs) {
      if (rec.closed || inst.destroyed) return false;
      const at = rec.pos;
      detach(true);
      try {
        return applyAttrs(inst, type, at, attrs && typeof attrs === 'object' ? attrs : {});
      } finally {
        finish();
      }
    },
    remove() {
      if (rec.closed || inst.destroyed || rec.pos === null) return false;
      const at = rec.pos;
      const node = inst.tiptap.state.doc.nodeAt(at);
      if (!node || node.type.name !== type) return false;
      detach(true);
      try {
        inst.tiptap.chain().focus().deleteRange({ from: at, to: at + node.nodeSize }).run();
        return true;
      } finally {
        finish();
      }
    },
    cancel() {
      rec.close();
    },
  });
  return rec;
}

/** Keeps the open context's pos on its node; cancels the context when the node is gone. */
function mapContext(inst, transaction, appended) {
  const rec = inst.context;
  if (!rec || rec.pos === null) return;
  let pos = rec.pos;
  for (const tr of [transaction, ...(appended ?? [])]) {
    if (!tr.docChanged) continue;
    const result = tr.mapping.mapResult(pos, 1);
    if (result.deletedAfter) return rec.close();
    pos = result.pos;
  }
  const node = inst.tiptap.state.doc.nodeAt(pos);
  if (!node || node.type.name !== rec.type) return rec.close();
  rec.pos = pos;
}

/**
 * Opens the dialog for `type`. `pos` is the node being edited (its attrs are used, or the block's dialog.read(node)),
 * or null to insert with `attrs`. Returns true when the host or a built-in dialog took it.
 */
function openDialog(inst, type, attrs, pos) {
  if (inst.destroyed || !inst.tiptap.isEditable || !isDialogType(inst, type)) return false;
  let values = attrs;
  if (pos != null) {
    const node = inst.tiptap.state.doc.nodeAt(pos);
    if (!node || node.type.name !== type) return false;
    values = BLOCKS[type].dialog.read?.(node) ?? node.attrs;
  }
  // Nothing to show: leave an open dialog alone.
  if (typeof inst.onOpenDialog !== 'function' && !has(BUILTIN_DIALOGS, type)) return false;
  inst.context?.close(false);

  const rec = createContext(inst, type, pos ?? null);
  inst.context = rec;
  const copy = () => JSON.parse(JSON.stringify(values ?? {}));

  if (typeof inst.onOpenDialog === 'function') {
    if (callHost(inst.onOpenDialog, type, copy(), rec.ctx) === true) return true;
    if (rec.closed) return false;
  }
  const open = has(BUILTIN_DIALOGS, type) ? BUILTIN_DIALOGS[type] : null;
  if (!open) {
    rec.close(false);
    return false;
  }
  rec.dialog = open({
    ctx: rec.ctx,
    attrs: copy(),
    labels: inst.labels,
    container: inst.dialogContainer ?? document.body,
    env: inst.env,
  });
  return true;
}

/** Same as a toolbar dialog button: edits the selected (or enclosing) block, or inserts a new one. */
function openDialogForSelection(inst, type) {
  if (inst.destroyed) return false;
  const editor = inst.tiptap;
  if (type === 'link') return openDialog(inst, 'link', { href: editor.getAttributes('link').href ?? '' }, null);
  if (!isDialogType(inst, type)) return false;
  const sel = editor.state.selection;
  if (sel instanceof NodeSelection && sel.node.type.name === type) return openDialog(inst, type, null, sel.from);
  // Blocks with editable content (media): editing from anywhere inside the block opens its dialog.
  const { $from } = sel;
  let inTableCell = false;
  for (let d = $from.depth; d > 0; d--) {
    const name = $from.node(d).type.name;
    if (name === type) return openDialog(inst, type, null, $from.before(d));
    if (name === 'tableCell' || name === 'tableHeader') inTableCell = true;
  }
  // Insert: the defaults may depend on where the block goes.
  return openDialog(inst, type, BLOCKS[type].dialog.defaults?.({ inTableCell }) ?? {}, null);
}

// --- UI refresh --------------------------------------------------------------------------------------------

/** Redraws the placeholder and wakes the node views (they listen for the 'smooth:ui' meta). */
function refreshUi(inst) {
  const { tiptap } = inst;
  tiptap.view.dispatch(tiptap.state.tr.setMeta('smooth:ui', true).setMeta('addToHistory', false));
}

/**
 * 'builtin' mode: sets the --se-* variables of the raw theme option on the .se-editor frame (as Blazor does with
 * SmoothTheme.ToCssVariables()), after removing the ones set before. Adopt and toolbar: false never touch host elements.
 */
function applyFrameTheme(inst, theme) {
  if (!inst.frame) return;
  for (const name of inst.frameVariables) inst.frame.style.removeProperty(name);
  const vars = themeVariables(theme);
  for (const [name, value] of vars) inst.frame.style.setProperty(name, value);
  inst.frameVariables = vars.map(([name]) => name);
}

function renderBuiltinToolbar(inst) {
  renderToolbar(inst.toolbar, {
    labels: inst.labels,
    blocks: inst.blocks,
    readOnly: inst.readOnly,
    canOpenDialog: (type) => canOpenDialog(inst, type),
  });
  syncToolbar(inst.toolbar, inst.tiptap);
}

// --- createEditor --------------------------------------------------------------------------------------

/**
 * Creates an editor inside `root` (an Element).
 *
 * options: { html, outputMode: 'classes'|'inline', blocks: string[], placeholder, theme, labels: 'en'|'vi'|object,
 *            readOnly, minHeight, changeDelay = 300, toolbar: 'builtin'|HTMLElement|false, dialogContainer,
 *            requireAltText = true, maxUploadBytes = 10 MB, uploadImage(file, { signal }) → url | null,
 *            onOpenDialog(type, attrs, ctx) → true when handled, onChange(html), onDirty(), onFocus(), onBlur() }
 *
 * minHeight ('builtin' only): a number (px) or a CSS length, set as --se-min-height on the frame; values that fail
 * the theme's safety rule are ignored. changeDelay: ms, finite and >= 0, else 300. dialogContainer: an Element
 * (default document.body). All three can be changed later with setOptions.
 *
 * Returns { getHtml, setHtml, setOptions, run, openDialog, focus, destroy }.
 */
export function createEditor(root, options = {}) {
  if (!root || root.nodeType !== 1) throw new TypeError('createEditor: root must be an Element.');
  if (roots.has(root)) throw new Error('createEditor: this element already hosts an editor. Call destroy() first.');
  const opts = options && typeof options === 'object' ? options : {};

  const loaded = pickBlocks(opts.blocks);
  const inst = {
    root,
    loaded,
    blocks: new Set(loaded),
    outputMode: pickMode(opts.outputMode),
    theme: resolveTheme(opts.theme),
    labels: resolveLabels(opts.labels),
    placeholder: String(opts.placeholder ?? ''),
    readOnly: !!opts.readOnly,
    changeDelay: pickDelay(opts.changeDelay),
    dialogContainer: pickContainer(opts.dialogContainer),
    requireAltText: pickRequireAlt(opts.requireAltText),
    maxUploadBytes: pickMaxBytes(opts.maxUploadBytes),
    uploadImage: typeof opts.uploadImage === 'function' ? opts.uploadImage : null,
    hostUpload: opts[HOST_UPLOAD] && typeof opts[HOST_UPLOAD].pick === 'function' ? opts[HOST_UPLOAD] : null,
    env: null,
    onOpenDialog: opts.onOpenDialog,
    onChange: opts.onChange,
    onDirty: opts.onDirty,
    onFocus: opts.onFocus,
    onBlur: opts.onBlur,
    mode: 'builtin',
    frame: null,
    frameVariables: [],
    toolbar: null,
    unbindToolbar: null,
    tiptap: null,
    context: null,
    dirty: false,
    timer: 0,
    destroyed: false,
    htmlCache: null,
  };

  // DOM per toolbar mode: 'builtin' renders a frame with a toolbar; an element is adopted; false/null: none.
  let mount = root;
  if (opts.toolbar === false || opts.toolbar === null) {
    inst.mode = 'none';
  } else if (opts.toolbar && opts.toolbar.nodeType === 1) {
    inst.mode = 'adopt';
    inst.toolbar = opts.toolbar;
  } else {
    inst.frame = document.createElement('div');
    inst.frame.className = 'se-editor';
    applyMinHeight(inst, opts.minHeight);
    inst.toolbar = document.createElement('div');
    mount = document.createElement('div');
    mount.className = 'se-editor__host';
    inst.frame.append(inst.toolbar, mount);
    applyFrameTheme(inst, opts.theme);
  }

  // What the built-in dialogs read from the editor. Read when used, so setOptions changes apply.
  inst.env = Object.freeze({
    requireAltText: () => inst.requireAltText,
    upload: () => uploadSource(inst),
    styleFrom: inst.frame ?? root,
  });

  const SmoothBridge = Extension.create({
    name: 'smooth',
    addStorage: () => ({
      labels: inst.labels,
      openDialog: (type, attrs, pos) => openDialog(inst, type, attrs, pos),
      canOpenDialog: (type) => canOpenDialog(inst, type),
    }),
  });

  roots.add(root);
  try {
    if (inst.frame) root.appendChild(inst.frame);
    inst.tiptap = new Editor({
      element: mount,
      editable: !inst.readOnly,
      content: normalizeInput(opts.html),
      extensions: [
        StarterKit.configure({
          heading: { levels: [2, 3, 4] },
          link: {
            openOnClick: false,
            autolink: true,
            defaultProtocol: 'https',
            HTMLAttributes: { rel: 'noopener noreferrer', target: null },
            isAllowedUri: (url) => !!linkTextHref(url),
            shouldAutoLink,
          },
        }),
        Placeholder.configure({ placeholder: () => inst.placeholder }),
        SmoothBridge,
        ...[...loaded].flatMap((b) => BLOCKS[b].extensions),
      ],
      editorProps: {
        attributes: { class: 'se-content se-editor__surface', spellcheck: 'true' },
        transformPastedHTML: cleanPastedHtml,
        // The 2nd argument is the clicked position (either side of an atom); the 4th is the node's own position.
        handleDoubleClickOn: (view, pos, node, nodePos) => {
          const type = has(DIALOG_NODES, node.type.name) ? DIALOG_NODES[node.type.name] : null;
          if (!type || !view.editable) return false;
          return openDialog(inst, type, null, nodePos);
        },
      },
      onUpdate: ({ transaction }) => {
        // Tiptap emits 'update' when any appended transaction changed the document, but passes the original one.
        // A transaction that changes no content (the UI refresh, focus, a selection change) can still get an empty
        // paragraph appended by TrailingNode on a document that ends in a table or callout; buildHtml() drops it,
        // so that is not a change to report. Limitation: another normalisation appended to a selection-only
        // transaction (prosemirror-tables' fixTables, say) is reported with the next real edit, not on its own.
        if (transaction.getMeta('smooth:ui') || !transaction.docChanged) return;
        inst.dirty = true;
        schedule(inst);
      },
      onFocus: () => callHost(inst.onFocus),
      onBlur: () => {
        flush(inst);
        callHost(inst.onBlur);
      },
    });
  } catch (err) {
    inst.frame?.remove();
    roots.delete(root);
    throw err;
  }

  const onTransaction = ({ transaction, appendedTransactions }) => {
    mapContext(inst, transaction, appendedTransactions);
    if (inst.toolbar) syncToolbar(inst.toolbar, inst.tiptap);
  };
  inst.tiptap.on('transaction', onTransaction);

  if (inst.toolbar) {
    inst.unbindToolbar = bindToolbar(inst.toolbar, {
      run: (cmd, arg) => run(cmd, arg),
      openDialog: (type) => openDialogForSelection(inst, type),
    });
    if (inst.mode === 'builtin') renderBuiltinToolbar(inst);
    else syncToolbar(inst.toolbar, inst.tiptap);
  }

  function run(cmd, arg) {
    if (inst.destroyed || !inst.tiptap.isEditable) return false;
    return runCommand(inst.tiptap, cmd, arg, inst.loaded);
  }

  /** Current HTML ('' after destroy; cached while the document, output mode and theme stay the same). */
  function getHtml() {
    return currentHtml(inst);
  }

  /** Replaces the content. No onChange/onDirty; a pending notification is dropped and an open dialog closes. */
  function setHtml(html) {
    if (inst.destroyed) return;
    inst.context?.close();
    inst.tiptap.commands.setContent(normalizeInput(html), { emitUpdate: false });
    inst.dirty = false;
    clearTimeout(inst.timer);
    inst.timer = 0;
  }

  /**
   * Changes outputMode, theme, readOnly, labels, placeholder, blocks, minHeight, changeDelay, dialogContainer,
   * requireAltText, maxUploadBytes or uploadImage. Other keys are ignored. An open dialog reads requireAltText when it
   * saves; the upload options and dialogContainer apply to the next dialog; changeDelay applies to the next edit.
   */
  function setOptions(partial) {
    if (inst.destroyed || !partial || typeof partial !== 'object') return;
    let ui = false;
    let rerender = false;
    if (partial.outputMode !== undefined) inst.outputMode = pickMode(partial.outputMode);
    if (has(partial, 'minHeight')) applyMinHeight(inst, partial.minHeight);
    if (has(partial, 'changeDelay')) inst.changeDelay = pickDelay(partial.changeDelay);
    if (has(partial, 'dialogContainer')) inst.dialogContainer = pickContainer(partial.dialogContainer);
    if (has(partial, 'theme')) {
      inst.theme = resolveTheme(partial.theme);
      applyFrameTheme(inst, partial.theme);
      inst.context?.dialog?.restyle?.();
    }
    if (has(partial, 'requireAltText')) inst.requireAltText = pickRequireAlt(partial.requireAltText);
    if (has(partial, 'maxUploadBytes')) inst.maxUploadBytes = pickMaxBytes(partial.maxUploadBytes);
    if (has(partial, 'uploadImage')) inst.uploadImage = typeof partial.uploadImage === 'function' ? partial.uploadImage : null;
    if (has(partial, 'labels')) {
      inst.labels = resolveLabels(partial.labels);
      inst.tiptap.storage.smooth.labels = inst.labels;
      inst.context?.dialog?.relabel?.(inst.labels);
      ui = rerender = true;
    }
    if (has(partial, 'placeholder')) {
      inst.placeholder = String(partial.placeholder ?? '');
      ui = true;
    }
    if (has(partial, 'blocks')) {
      inst.blocks = pickBlocks(partial.blocks, inst.loaded);
      ui = rerender = true;
    }
    if (has(partial, 'readOnly') && !!partial.readOnly !== inst.readOnly) {
      inst.readOnly = !!partial.readOnly;
      if (inst.readOnly) inst.context?.close(false);
      inst.tiptap.setEditable(!inst.readOnly, false);
      if (inst.mode === 'builtin') inst.toolbar.hidden = inst.readOnly;
      ui = true;
    }
    if (rerender && inst.mode === 'builtin') renderBuiltinToolbar(inst);
    if (ui) refreshUi(inst);
  }

  /** Destroys the editor. Idempotent; every method is a no-op afterwards. */
  function destroy() {
    if (inst.destroyed) return;
    inst.destroyed = true;
    inst.htmlCache = null;
    inst.context?.close(false);
    clearTimeout(inst.timer);
    inst.timer = 0;
    inst.unbindToolbar?.();
    inst.tiptap.off('transaction', onTransaction);
    inst.tiptap.destroy();
    inst.frame?.remove();
    roots.delete(root);
  }

  return Object.freeze({
    getHtml,
    setHtml,
    setOptions,
    run,
    /** Opens the dialog for `type` at the selection, like the toolbar button. True when a dialog opened. */
    openDialog: (type) => openDialogForSelection(inst, type),
    focus: () => {
      if (!inst.destroyed) inst.tiptap.commands.focus();
    },
    destroy,
  });
}
