// The escape hatch: createEditor() in a Vue component, for an app that renders its own toolbar or dialogs.
// Most apps should use <smooth-editor> with v-model instead (App.vue). With this composable the app takes on what the
// element does for it: the echo guard below, the option watches, destroy, and forms (createEditor is not
// form-associated: no name, no reset). In return the editor survives <KeepAlive> with its undo history, and the
// toolbar and dialogs can be Vue components. onOpenDialog and the toolbar mode are fixed when the editor is created.
import { onBeforeUnmount, onMounted, shallowRef, watch, type Ref } from 'vue';
import {
  createEditor,
  type EditorSetOptions,
  type OnOpenDialog,
  type SmoothEditorInstance,
} from '@hnanh90/smooth-editor';

export interface UseSmoothEditorOptions {
  /** The element the editor is created in (a template ref; empty, rendered without children). */
  root: Readonly<Ref<HTMLElement | null>>;
  /** The HTML, both ways: set it to replace the content; the editor writes it after each debounced change. */
  model: Ref<string>;
  /** The live options, applied with setOptions when they change (a getter, so it tracks props and refs). */
  options?: () => EditorSetOptions;
  /** A toolbar element of the app (adopt mode, read at mount), false for none; default the built-in toolbar. */
  toolbar?: Readonly<Ref<HTMLElement | null>> | false;
  /** The app's dialogs: return true for the types it handles; the others open the built-in dialogs. */
  onOpenDialog?: OnOpenDialog;
}

/** Two arrays with the same items count as the same option (a getter builds a new `blocks` array on every run). */
const same = (a: unknown, b: unknown) =>
  Object.is(a, b) || (Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => Object.is(v, b[i])));

export function useSmoothEditor({ root, model, options, toolbar, onOpenDialog }: UseSmoothEditorOptions) {
  const editor = shallowRef<SmoothEditorInstance | null>(null);
  // The echo guard (as in <smooth-editor>): `current` is the HTML last written to or read from the editor, `lastSet`
  // the last raw value set from the model. Setting the model to either keeps the content and the cursor.
  let current = model.value;
  let lastSet: string | null = null;

  /** Writes the editor's HTML to the model when it changed. */
  function emit(html: string) {
    if (html === current) return;
    current = html;
    lastSet = null;
    model.value = html;
  }

  onMounted(() => {
    if (!root.value) throw new Error('useSmoothEditor: the root ref is not attached.');
    const adopt = toolbar === false ? false : (toolbar?.value ?? 'builtin');
    const ed = createEditor(root.value, {
      ...options?.(),
      html: model.value,
      toolbar: adopt,
      onOpenDialog,
      onChange: emit,
    });
    editor.value = ed;
    lastSet = model.value;
    current = ed.getHtml();
  });

  watch(model, (value) => {
    const ed = editor.value;
    if (!ed || value === current || value === lastSet) return;
    ed.setHtml(value);
    lastSet = value;
    current = ed.getHtml();
  });

  if (options) {
    watch(options, (next, prev) => {
      const ed = editor.value;
      if (!ed) return;
      const changed: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(next)) {
        if (!same(value, (prev as Record<string, unknown>)[key])) changed[key] = value;
      }
      if (!Object.keys(changed).length) return;
      ed.setOptions(changed as EditorSetOptions);
      // The output mode and the theme (inline output) re-serialize the HTML: the model follows, once.
      if ('outputMode' in changed || 'theme' in changed) emit(ed.getHtml());
    });
  }

  onBeforeUnmount(() => {
    const ed = editor.value;
    if (!ed) return;
    // A change still inside the debounce reaches the model before the editor goes.
    emit(ed.getHtml());
    ed.destroy();
    editor.value = null;
  });

  return { editor };
}
