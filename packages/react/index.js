'use client';
// @hnanh90/smooth-editor-react: <SmoothEditor>, a React component over createEditor() from @hnanh90/smooth-editor.
// Plain JavaScript with createElement (no JSX, no build step); index.d.ts declares it. Nothing touches the DOM at
// import or while rendering: the editor is created in an effect, so the server renders two empty divs, and
// smooth-editor.css reserves the editor's height until it starts (.se-editor-root__mount:empty, as for the Blazor
// component).
import { createElement, forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { createEditor, themeToCssVariables } from '@hnanh90/smooth-editor';

/** useLayoutEffect in the browser; useEffect on the server, where neither runs (no React 18 SSR warning). */
const useIsoLayoutEffect = typeof document === 'undefined' ? useEffect : useLayoutEffect;

/**
 * The props applied live with setOptions (EditorSetOptions; test/types.test.js compares the two). Fixed at mount:
 * `toolbar`, whether `onOpenDialog` is given, and the blocks loaded (a later `blocks` only narrows the toolbar).
 */
const LIVE = Object.freeze([
  'outputMode',
  'theme',
  'labels',
  'placeholder',
  'readOnly',
  'blocks',
  'minHeight',
  'changeDelay',
  'dialogContainer',
  'requireAltText',
  'maxUploadBytes',
  'uploadImage',
]);

/** The same option: identical, or plain data (theme, labels, blocks) with the same JSON. Elements by identity. */
function same(a, b) {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || a.nodeType || b.nodeType) return false;
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
}

/** minHeight as the core reads it: a finite number in px, or a trimmed CSS length with none of ; { } < > \. */
function cssLength(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? `${value}px` : undefined;
  if (typeof value !== 'string') return undefined;
  const v = value.trim();
  return v && !/[;{}<>\\]/.test(v) ? v : undefined;
}

/**
 * The wrapper's style: the app's `style`, --se-min-height (the reserve box before the editor starts, and the frame
 * inherits it) and the theme's --se-* variables. The core sets the theme on its own frame only with the built-in
 * toolbar; on the wrapper, the variables also reach an adopted toolbar's editor (and `toolbar={false}`) and the
 * dialogs, which copy them from the editor.
 */
function rootStyle(style, minHeight, theme) {
  const out = { ...style };
  const min = cssLength(minHeight);
  if (min) out['--se-min-height'] = min;
  // themeToCssVariables() gives `--se-name:value;` per safe value (no `;` inside a value).
  for (const declaration of themeToCssVariables(theme).split(';')) {
    const colon = declaration.indexOf(':');
    if (colon > 0) out[declaration.slice(0, colon)] = declaration.slice(colon + 1);
  }
  return out;
}

/** Calls an optional callback prop. */
function call(fn, ...args) {
  return typeof fn === 'function' ? fn(...args) : undefined;
}

/** Gives the HTML to onChange when it is not what the parent already has (the echo guard's `current`). */
function emit(s, latest, html) {
  if (html === s.current) return;
  s.current = html;
  s.lastSet = null;
  call(latest.current.onChange, html);
}

const BAD_TOOLBAR = "SmoothEditor: toolbar must be 'builtin', false, null or a ref object ({ current: HTMLElement }).";
const EMPTY_TOOLBAR =
  'SmoothEditor: the toolbar ref is empty when the editor starts. ' +
  'Render the toolbar element in the same commit, or pass toolbar={false}.';

/** The createEditor toolbar option for the `toolbar` prop: undefined while a ref is still empty. */
function toolbarOption(spec) {
  if (spec === undefined || spec === 'builtin') return 'builtin';
  if (spec === false || spec === null) return false;
  if (!spec || typeof spec !== 'object' || !('current' in spec)) throw new TypeError(BAD_TOOLBAR);
  return spec.current && spec.current.nodeType === 1 ? spec.current : undefined;
}

/**
 * Creates the editor in the mount element. False when an adopted toolbar's ref is still empty (a toolbar later in the
 * tree attaches after this component's layout effects). The first start fixes the toolbar, whether onOpenDialog is
 * given and the blocks loaded; a restart (StrictMode in development, a hidden <Activity>, a re-suspended Suspense
 * boundary) uses those again, so no content of a block narrowed away since is dropped, and keeps the content.
 */
function start(s, root, latest) {
  if (s.editor) return true;
  const props = latest.current;
  const first = !s.started;
  const spec = first ? props.toolbar : s.toolbarSpec;
  const toolbar = toolbarOption(spec);
  if (toolbar === undefined) return false;
  const dialogs = first ? typeof props.onOpenDialog === 'function' : s.dialogs;
  const html = props.value ?? (first ? (props.defaultValue ?? '') : s.current);
  const options = {
    html,
    toolbar,
    onChange: (h) => emit(s, latest, h),
    onDirty: () => call(latest.current.onDirty),
    onFocus: () => call(latest.current.onFocus),
    onBlur: () => call(latest.current.onBlur),
  };
  // Given at the first start or never: without it the core opens only the built-in dialogs. Each call goes to the
  // latest prop.
  if (dialogs) options.onOpenDialog = (type, attrs, ctx) => call(latest.current.onOpenDialog, type, attrs, ctx);
  const applied = {};
  for (const key of LIVE) {
    applied[key] = props[key];
    if (props[key] !== undefined) options[key] = props[key];
  }
  if (!first) options.blocks = s.loaded;
  const editor = createEditor(root, options);
  if (first) {
    s.started = true;
    s.toolbarSpec = spec;
    s.dialogs = dialogs;
    s.loaded = Array.isArray(props.blocks) ? [...props.blocks] : props.blocks;
  } else if (!same(props.blocks, s.loaded)) {
    // Loaded with the first block set; the toolbar narrows to the current one.
    editor.setOptions({ blocks: props.blocks ?? null });
  }
  s.editor = editor;
  s.applied = applied;
  s.lastSet = html;
  s.current = editor.getHtml();
  return true;
}

/**
 * Destroys the editor (an open dialog closes, the frame goes), then reports a change still inside the change delay
 * with onDirty and onChange, so a callback that throws cannot keep the editor alive.
 */
function stop(s, latest) {
  const editor = s.editor;
  if (!editor) return;
  const html = editor.getHtml();
  s.editor = null;
  editor.destroy();
  if (html === s.current) return;
  try {
    call(latest.current.onDirty);
  } finally {
    emit(s, latest, html);
  }
}

/**
 * <SmoothEditor>: the editor with its toolbar and dialogs. `value` + `onChange` (controlled; setting the value it
 * last reported changes nothing, so the cursor stays) or `defaultValue`. The ref gives getHtml, focus, run and
 * openDialog (each a no-op, '' or false while there is no editor).
 */
export const SmoothEditor = forwardRef(function SmoothEditor(props, ref) {
  const mount = useRef(null);
  const latest = useRef(props);
  const state = useRef(null);
  // The echo guard (as in <smooth-editor>): `current` is the HTML last written to or read from the editor, `lastSet`
  // the last raw value set from `value`. A value equal to either keeps the content and the cursor.
  if (state.current === null) {
    state.current = {
      editor: null,
      current: '',
      lastSet: null,
      applied: null,
      // Fixed by the first start (see start()).
      started: false,
      toolbarSpec: undefined,
      dialogs: false,
      loaded: undefined,
    };
  }
  const s = state.current;

  useIsoLayoutEffect(() => {
    latest.current = props;
  });

  // An error found after the commit (the toolbar ref still empty) is thrown while rendering, so it reaches an error
  // boundary like one thrown in an effect.
  const [error, setError] = useState(null);
  if (error) throw error;

  // Starts the editor, and stops it in the cleanup. Layout effects run again after StrictMode's test unmount, a
  // hidden <Activity> shown again and a re-suspended Suspense boundary revealed again; passive effects do not always.
  useIsoLayoutEffect(() => {
    let alive = true;
    const root = mount.current;
    if (!start(s, root, latest)) {
      // A toolbar rendered after <SmoothEditor> attaches its ref later in this commit: retry once the commit is done.
      queueMicrotask(() => {
        if (!alive || s.editor) return;
        try {
          if (!start(s, root, latest)) throw new TypeError(EMPTY_TOOLBAR);
        } catch (err) {
          setError(err);
        }
      });
    }
    return () => {
      alive = false;
      stop(s, latest);
    };
  }, []);

  // Controlled value: before the options, so an output mode change in the same render re-serializes the new value.
  useIsoLayoutEffect(() => {
    const { editor } = s;
    const { value } = props;
    if (!editor || value == null || value === s.current || value === s.lastSet) return;
    editor.setHtml(value);
    s.lastSet = value;
    s.current = editor.getHtml();
  });

  useIsoLayoutEffect(() => {
    const { editor } = s;
    if (!editor) return;
    const changed = {};
    let any = false;
    for (const key of LIVE) {
      if (same(props[key], s.applied[key])) continue;
      s.applied[key] = props[key];
      // An absent prop means the default (setOptions ignores an undefined outputMode).
      changed[key] = props[key] === undefined ? null : props[key];
      any = true;
    }
    if (!any) return;
    editor.setOptions(changed);
    // The output mode and the theme (inline output) re-serialize the HTML: onChange follows, once.
    if ('outputMode' in changed || 'theme' in changed) emit(s, latest, editor.getHtml());
  });

  useImperativeHandle(
    ref,
    () => ({
      getHtml: () => (s.editor ? s.editor.getHtml() : ''),
      focus: () => {
        s.editor?.focus();
      },
      run: (cmd, arg) => (s.editor ? s.editor.run(cmd, arg) : false),
      openDialog: (type) => (s.editor ? s.editor.openDialog(type) : false),
    }),
    [],
  );

  const { id, className, style, readOnly, minHeight, theme } = props;
  let classes = readOnly ? 'se-editor-root se-editor-root--readonly' : 'se-editor-root';
  if (className) classes += ` ${className}`;
  // React never renders children into the mount element: the editor owns its contents.
  return createElement(
    'div',
    { id, className: classes, style: rootStyle(style, minHeight, theme) },
    createElement('div', { className: 'se-editor-root__mount', ref: mount }),
  );
});
