// <smooth-editor>: a light-DOM, form-associated custom element over createEditor().
// Nothing runs at import: the class (extends HTMLElement) is built inside defineSmoothEditor(), so importing the
// main entry in Node, during SSR or in a worker never reads HTMLElement, customElements or document.
// Only src/element-auto.js (the ./element entries) calls defineSmoothEditor() on import.
//
// The element hosts the core's built-in frame (.se-editor) as its last child and removes it on teardown. It never
// sets its own attributes (only its reflecting properties do, when the host sets them) and never uses innerHTML. Of
// the children it did not create, it touches only dead .se-editor frames copied by cloneNode, which it removes when
// it creates its own; host children are left alone.

import { createEditor, DEFAULT_MAX_UPLOAD_BYTES } from './editor.js';
import { locales } from './labels.js';

const TAG = 'smooth-editor';

const has = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);

/**
 * Reflected attributes: [attribute, property, kind]. 'string' properties give the attribute value or '' when it is
 * absent; 'nullable' ones give null when absent (absent and '' mean different things there); 'boolean' ones give
 * hasAttribute. Setting null or undefined removes the attribute (false for booleans).
 */
const ATTRIBUTES = Object.freeze([
  ['name', 'name', 'string'],
  ['value', 'defaultValue', 'string'],
  ['output-mode', 'outputMode', 'nullable'],
  ['blocks', 'blocks', 'nullable'],
  ['placeholder', 'placeholder', 'string'],
  ['locale', 'locale', 'nullable'],
  ['readonly', 'readOnly', 'boolean'],
  ['disabled', 'disabled', 'boolean'],
  ['min-height', 'minHeight', 'nullable'],
  ['change-delay', 'changeDelay', 'nullable'],
].map((row) => Object.freeze(row)));

/** JS-only properties (no attribute). */
const PROPERTIES = Object.freeze(['value', 'theme', 'labels', 'uploadImage', 'requireAltText', 'maxUploadBytes', 'dialogContainer']);

/** Properties a page may have set on the element before it was upgraded (own properties that hide the accessors). */
const UPGRADED = Object.freeze([...ATTRIBUTES.map(([, prop]) => prop), ...PROPERTIES]);

// --- Attribute parsers ------------------------------------------------------------------------------------

/** Block names from the attribute: split on spaces and commas, empty parts dropped. null (absent) = every block. */
function parseBlocks(value) {
  if (value == null) return null;
  return String(value).split(/[\s,]+/).filter(Boolean);
}

const parseMode = (value) => (String(value ?? '').trim().toLowerCase() === 'inline' ? 'inline' : 'classes');

/** A bare number is in px; anything else is the trimmed CSS length (the core drops unsafe values). Absent or '' = none. */
function parseMinHeight(value) {
  const s = String(value ?? '').trim();
  if (!s) return null;
  return /^\d+(\.\d+)?$/.test(s) ? `${s}px` : s;
}

/** Milliseconds, finite and >= 0; otherwise null (the core's default, 300 ms). */
function parseDelay(value) {
  const s = String(value ?? '').trim();
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/**
 * The built-in locale code: the `locale` attribute, or (absent or empty) the nearest `lang` attribute, as the
 * public-page sliders do. Only the primary subtag counts (vi-VN → vi); an unknown code gives English.
 */
function localeCode(el) {
  let raw = el.getAttribute('locale');
  if (raw == null || !raw.trim()) raw = el.closest('[lang]')?.getAttribute('lang') ?? '';
  const code = raw.trim().toLowerCase().split(/[-_]/)[0];
  return has(locales, code) ? code : 'en';
}

// --- Per-element state ------------------------------------------------------------------------------------

/** Element → state. Not #private fields and not _underscore properties, so internals stay out of the public API. */
const states = new WeakMap();

function state(el) {
  let s = states.get(el);
  if (!s) {
    s = {
      internals: null,
      upgraded: false,
      editor: null,
      /** The block list of the first create (null = every block); undefined until then. A re-create loads it again. */
      loaded: undefined,
      /** The HTML for the next create: a value set before it, a restored state, or the HTML kept at teardown. */
      pending: undefined,
      /** The HTML last emitted or set. */
      current: '',
      /** The raw string last given to the editor (cleared when `input` is emitted): an echo of it changes nothing. */
      lastSet: null,
      /** The value last sent with setFormValue (undefined: none yet). */
      formValue: undefined,
      /** As <input>: true after a user edit, a value set or a restore; reset clears it. */
      dirty: false,
      formDisabled: false,
      /** The value when the surface got focus (null while it does not have it). */
      focusValue: null,
      theme: null,
      labels: null,
      uploadImage: null,
      requireAltText: true,
      maxUploadBytes: DEFAULT_MAX_UPLOAD_BYTES,
      dialogContainer: null,
      /** The node the submit listener is on (the document or a shadow root). */
      root: null,
      onSubmit: null,
    };
    states.set(el, s);
  }
  return s;
}

const readOnlyOf = (el, s) => el.hasAttribute('readonly') || el.hasAttribute('disabled') || s.formDisabled;

/** The labels option: the locale code, or the locale's labels with the string values of the `labels` property on top. */
function labelsOf(el, s) {
  const code = localeCode(el);
  if (!s.labels) return code;
  const out = { ...locales[code] };
  for (const key of Object.keys(s.labels)) if (typeof s.labels[key] === 'string') out[key] = s.labels[key];
  return out;
}

/** Sends the HTML as the form value (and the restore state), unless it was the last one sent. */
function updateForm(s, html) {
  if (!s.internals || s.formValue === html) return;
  s.formValue = html;
  s.internals.setFormValue(html, html);
}

/** Dispatches `input` (composed, like the native one) or `change` (not composed), built in the element's realm. */
function emit(el, type, html) {
  const view = el.ownerDocument?.defaultView ?? globalThis.window ?? globalThis;
  el.dispatchEvent(new view.CustomEvent(type, { bubbles: true, composed: type === 'input', detail: { html } }));
}

/** Replaces the content (no dedupe, no events). Keeps `change` quiet for it when the surface has focus. */
function setContent(s, html) {
  s.editor.setHtml(html);
  s.lastSet = html;
  s.current = s.editor.getHtml();
  if (s.focusValue !== null) s.focusValue = s.current;
  updateForm(s, s.current);
}

/**
 * After an option that can re-serialise the HTML (output mode, theme in inline mode): when it did, emits one `input`
 * with the new HTML, so a bound model follows. The user edited nothing, so the next blur fires no `change` for it.
 */
function syncHtml(el, s) {
  const html = s.editor.getHtml();
  if (html === s.current) return;
  s.current = html;
  s.lastSet = null;
  if (s.focusValue !== null) s.focusValue = html;
  updateForm(s, html);
  emit(el, 'input', html);
}

function setOption(s, partial) {
  if (s.editor) s.editor.setOptions(partial);
}

// --- Submit listener --------------------------------------------------------------------------------------

/**
 * A capture `submit` listener on the element's root node (submit is not composed): the form value gets the live
 * HTML before the browser builds the entry list, even while a change is still inside the debounce.
 */
function bindRoot(el, s) {
  if (!s.internals) return;
  const root = el.getRootNode();
  if (s.root === root) return;
  unbindRoot(s);
  s.onSubmit ??= (e) => {
    if (!s.editor) return;
    const { internals } = s;
    // Browsers know the element's form: only that one matters. Without `form` (no full support) every submit does.
    if ('form' in internals && internals.form !== e.target) return;
    updateForm(s, s.editor.getHtml());
  };
  s.root = root;
  root.addEventListener('submit', s.onSubmit, true);
}

function unbindRoot(s) {
  s.root?.removeEventListener('submit', s.onSubmit, true);
  s.root = null;
}

// --- Create and teardown ----------------------------------------------------------------------------------

function create(el, s) {
  const first = s.loaded === undefined;
  if (first) s.loaded = parseBlocks(el.getAttribute('blocks'));
  const html = s.pending !== undefined ? s.pending : el.getAttribute('value') ?? '';
  // There is no live frame here, so a .se-editor child is a dead copy (cloneNode of a live element, a snapshot cache
  // restoring a cloned page): remove it, or the element would show two editors. Other children are left alone.
  for (const stale of el.querySelectorAll(':scope > .se-editor')) stale.remove();
  let editor = null;
  const live = () => editor !== null && s.editor === editor;
  editor = createEditor(el, {
    html,
    outputMode: parseMode(el.getAttribute('output-mode')),
    blocks: s.loaded,
    placeholder: el.getAttribute('placeholder') ?? '',
    theme: s.theme,
    labels: labelsOf(el, s),
    readOnly: readOnlyOf(el, s),
    minHeight: parseMinHeight(el.getAttribute('min-height')),
    changeDelay: parseDelay(el.getAttribute('change-delay')),
    dialogContainer: s.dialogContainer,
    requireAltText: s.requireAltText,
    maxUploadBytes: s.maxUploadBytes,
    uploadImage: s.uploadImage,
    toolbar: 'builtin',
    onChange: (value) => {
      // Same HTML as the page has (an edit undone within change-delay, say): no event, and the value stays clean.
      if (!live() || value === s.current) return;
      s.current = value;
      s.lastSet = null;
      s.dirty = true;
      updateForm(s, value);
      emit(el, 'input', value);
    },
    onFocus: () => {
      if (live()) s.focusValue = s.current;
    },
    onBlur: () => {
      // The core has flushed a pending change (and so emitted `input`) before this.
      if (!live() || s.focusValue === null) return;
      const changed = s.current !== s.focusValue;
      s.focusValue = null;
      if (changed) emit(el, 'change', s.current);
    },
  });
  s.editor = editor;
  // A re-create loads the first block set again (so no content is dropped), then narrows the toolbar to the attribute.
  if (!first) {
    const now = parseBlocks(el.getAttribute('blocks'));
    if (JSON.stringify(now) !== JSON.stringify(s.loaded)) editor.setOptions({ blocks: now });
  }
  s.pending = undefined;
  s.lastSet = html;
  s.current = editor.getHtml();
  s.focusValue = null;
  updateForm(s, s.current);
}

/**
 * Destroys the editor (an open dialog closes, an upload is aborted, the frame is removed) and keeps its HTML for the
 * next create. A change still inside the debounce is emitted as `input`, so a draft saver keeps the last keystrokes.
 */
function teardown(el, s) {
  const { editor } = s;
  if (!editor) return;
  const html = editor.getHtml();
  s.editor = null;
  s.focusValue = null;
  editor.destroy();
  unbindRoot(s);
  s.pending = html;
  if (html === s.current) return;
  s.current = html;
  s.lastSet = null;
  s.dirty = true;
  updateForm(s, html);
  emit(el, 'input', html);
}

/** True when the content differs from the default value through a user edit, a value set or a restore. */
const isDirty = (s) => s.dirty || (s.editor !== null && s.editor.getHtml() !== s.current);

/** Moves an own property set before the upgrade onto the accessor (the "upgrade property" pattern). */
function upgradeProperty(el, prop) {
  if (!has(el, prop)) return;
  const value = el[prop];
  delete el[prop];
  el[prop] = value;
}

// --- The class --------------------------------------------------------------------------------------------

function createElementClass(Base) {
  const baseFocus = Base.prototype.focus;

  class SmoothEditorElement extends Base {
    static formAssociated = true;

    static get observedAttributes() {
      return ATTRIBUTES.map(([attr]) => attr);
    }

    constructor() {
      super();
      const s = state(this);
      // Form posting needs setFormValue (Safari 16.4+); without it the element still edits but posts nothing.
      if (typeof this.attachInternals === 'function') {
        try {
          const internals = this.attachInternals();
          if (typeof internals.setFormValue === 'function') s.internals = internals;
        } catch {
          // attached already (a subclass did it): no form value
        }
      }
      // Native input/change events from inside (the surface, the toolbar <select>, a dialog mounted in the element)
      // stop here, after the inner listeners ran, so page listeners see only the element's own events.
      const contain = (e) => {
        if (e.target !== e.currentTarget) e.stopImmediatePropagation();
      };
      this.addEventListener('input', contain);
      this.addEventListener('change', contain);
      // <label for> activation clicks the element itself: focus the surface.
      this.addEventListener('click', (e) => {
        if (e.target !== this || !s.editor) return;
        if (!this.contains(this.ownerDocument.activeElement)) this.focus();
      });
    }

    connectedCallback() {
      const s = state(this);
      if (!s.upgraded) {
        s.upgraded = true; // here, not in the constructor: reflecting setters write attributes
        for (const prop of UPGRADED) upgradeProperty(this, prop);
      }
      bindRoot(this, s);
      if (!s.editor) create(this, s);
    }

    disconnectedCallback() {
      // Moved within one DOM operation (append/insertBefore of a connected node): reactions run after the move.
      if (this.isConnected) return;
      // remove() then append() in the same task keeps the editor; a removal that lasts tears it down.
      queueMicrotask(() => {
        if (!this.isConnected) teardown(this, state(this));
      });
    }

    /** Another document: the editor is rebuilt there on connect. */
    adoptedCallback() {
      teardown(this, state(this));
    }

    /** Element.moveBefore(): no disconnect or connect, the editor stays; only the submit listener follows. */
    connectedMoveCallback() {
      bindRoot(this, state(this));
    }

    attributeChangedCallback(name, oldValue, value) {
      const s = state(this);
      switch (name) {
        case 'value':
          // As <input>: the default value replaces the content only while the value is not dirty.
          if (isDirty(s)) return;
          if (s.editor) setContent(s, value ?? '');
          else s.pending = undefined;
          return;
        case 'output-mode':
          if (!s.editor) return;
          s.editor.setOptions({ outputMode: parseMode(value) });
          syncHtml(this, s);
          return;
        case 'blocks':
          setOption(s, { blocks: parseBlocks(value) });
          return;
        case 'placeholder':
          setOption(s, { placeholder: value ?? '' });
          return;
        case 'locale':
          setOption(s, { labels: labelsOf(this, s) });
          return;
        case 'readonly':
        case 'disabled':
          setOption(s, { readOnly: readOnlyOf(this, s) });
          return;
        case 'min-height':
          setOption(s, { minHeight: parseMinHeight(value) });
          return;
        case 'change-delay':
          setOption(s, { changeDelay: parseDelay(value) });
          return;
        default:
      }
    }

    // --- Form callbacks ---

    formResetCallback() {
      const s = state(this);
      s.dirty = false;
      if (s.editor) setContent(s, this.getAttribute('value') ?? '');
      else s.pending = undefined;
    }

    formDisabledCallback(disabled) {
      const s = state(this);
      s.formDisabled = !!disabled;
      setOption(s, { readOnly: readOnlyOf(this, s) });
    }

    formStateRestoreCallback(restored, mode) {
      if (mode !== 'restore' || typeof restored !== 'string') return;
      const s = state(this);
      s.dirty = true;
      if (s.editor) setContent(s, restored);
      else s.pending = restored;
    }

    // --- JS properties ---

    /** The current HTML (the pending value while not connected). Setting it replaces the content, without events. */
    get value() {
      const s = state(this);
      if (s.editor) return s.editor.getHtml();
      return s.pending !== undefined ? s.pending : this.getAttribute('value') ?? '';
    }

    set value(v) {
      const s = state(this);
      const html = v == null ? '' : String(v);
      s.dirty = true;
      if (!s.editor) {
        s.pending = html;
        return;
      }
      // An echo of the last emitted HTML, or of the last raw value, keeps the content and the cursor.
      if (html === s.current || html === s.lastSet) return;
      setContent(s, html);
    }

    get theme() {
      return state(this).theme;
    }

    set theme(v) {
      const s = state(this);
      s.theme = v && typeof v === 'object' ? v : null;
      if (!s.editor) return;
      s.editor.setOptions({ theme: s.theme });
      syncHtml(this, s); // inline output carries the theme
    }

    /** UI texts (partial), merged over the locale's labels. Not the list of associated <label> elements. */
    get labels() {
      return state(this).labels;
    }

    set labels(v) {
      const s = state(this);
      s.labels = v && typeof v === 'object' ? v : null;
      setOption(s, { labels: labelsOf(this, s) });
    }

    get uploadImage() {
      return state(this).uploadImage;
    }

    set uploadImage(v) {
      const s = state(this);
      s.uploadImage = typeof v === 'function' ? v : null;
      setOption(s, { uploadImage: s.uploadImage });
    }

    get requireAltText() {
      return state(this).requireAltText;
    }

    set requireAltText(v) {
      const s = state(this);
      s.requireAltText = v == null ? true : !!v;
      setOption(s, { requireAltText: s.requireAltText });
    }

    get maxUploadBytes() {
      return state(this).maxUploadBytes;
    }

    set maxUploadBytes(v) {
      const s = state(this);
      const n = Number(v);
      s.maxUploadBytes = v != null && Number.isFinite(n) && n > 0 ? n : DEFAULT_MAX_UPLOAD_BYTES;
      setOption(s, { maxUploadBytes: s.maxUploadBytes });
    }

    get dialogContainer() {
      return state(this).dialogContainer;
    }

    set dialogContainer(v) {
      const s = state(this);
      s.dialogContainer = v && v.nodeType === 1 ? v : null;
      setOption(s, { dialogContainer: s.dialogContainer });
    }

    /** The form the element belongs to, or null (also without form-associated support). */
    get form() {
      return state(this).internals?.form ?? null;
    }

    // --- Methods ---

    /** Focuses the editing surface (the element itself while not connected). */
    focus(options) {
      const s = state(this);
      if (s.editor) s.editor.focus();
      else baseFocus.call(this, options);
    }

    /** Runs a toolbar command. False while not connected. */
    run(cmd, arg) {
      const s = state(this);
      return s.editor ? s.editor.run(cmd, arg) : false;
    }

    /** Opens the dialog for `type` at the selection, like the toolbar button. False while not connected. */
    openDialog(type) {
      const s = state(this);
      return s.editor ? s.editor.openDialog(type) : false;
    }
  }

  for (const [attr, prop, kind] of ATTRIBUTES) {
    Object.defineProperty(SmoothEditorElement.prototype, prop, {
      configurable: true,
      enumerable: true,
      get() {
        if (kind === 'boolean') return this.hasAttribute(attr);
        const value = this.getAttribute(attr);
        return value ?? (kind === 'nullable' ? null : '');
      },
      set(v) {
        if (kind === 'boolean') this.toggleAttribute(attr, !!v);
        else if (v == null) this.removeAttribute(attr);
        else this.setAttribute(attr, Array.isArray(v) && prop === 'blocks' ? v.join(' ') : String(v));
      },
    });
  }

  return SmoothEditorElement;
}

/**
 * Registers <smooth-editor> once and returns its constructor. When the tag is defined already (by this copy, or by
 * another copy or version), returns that definition. Null when there is no customElements registry (SSR, workers).
 */
export function defineSmoothEditor() {
  const registry = globalThis.customElements;
  const Base = globalThis.HTMLElement;
  if (!registry || typeof Base !== 'function') return null;
  const existing = registry.get(TAG);
  if (existing) return existing;
  const SmoothEditorElement = createElementClass(Base);
  registry.define(TAG, SmoothEditorElement);
  return SmoothEditorElement;
}
