// Types for Vue templates (Volar, vue-tsc): declares <smooth-editor> as a global component, so its bindings and events
// are checked in templates. Opt in once per app with `import type {} from '@hnanh90/smooth-editor/vue'` (or
// `/// <reference types="@hnanh90/smooth-editor/vue" />` in env.d.ts). Types only: the JS entry (dist/vue.js) is empty.
// It is a separate entry because augmenting 'vue' from the main entry would break type checks for apps without Vue.
//
// Volar types v-model on a global component as a component v-model (`modelValue` and `update:modelValue`), so both
// are declared here for the type check only. At runtime, with `isCustomElement` set, Vue compiles v-model on the
// element to the `value` property and the `input` event; the element has no modelValue.

import type { EmitFn, HTMLAttributes, PublicProps } from 'vue';
import type { BlockName } from './enums.js';
import type { SmoothEditorChangeEvent, SmoothEditorElement } from './element.js';
import type { OutputMode, PartialTheme, UploadImage } from './index.js';
import type { SmoothEditorLabels } from './labels.js';

/**
 * What a template binds on <smooth-editor>. Attributes take kebab-case or camelCase (`min-height`, `:output-mode`).
 * Objects and functions must be property bindings: `.theme="…"`, `.uploadImage="…"` (a `.prop` key is not camelized,
 * so `:upload-image.prop` sets the wrong property).
 */
export type SmoothEditorVueProps = {
  /** Types only: `v-model` (no modifiers; `.lazy`, `.trim` and `.number` are not supported). */
  modelValue?: string;
  value?: string | null;
  /** The `value` attribute as a property: the default value a form reset returns to. */
  defaultValue?: string;
  name?: string;
  outputMode?: OutputMode | null;
  /** Block names, separated by spaces or commas, or an array. Fixed at the first connect. */
  blocks?: string | readonly BlockName[] | null;
  placeholder?: string;
  locale?: string | null;
  /** The boolean attribute: `:readonly="bool"`. */
  readonly?: boolean;
  readOnly?: boolean;
  disabled?: boolean;
  minHeight?: string | number | null;
  changeDelay?: string | number | null;
  theme?: PartialTheme | null;
  labels?: Partial<SmoothEditorLabels> | null;
  uploadImage?: UploadImage | null;
  requireAltText?: boolean | null;
  maxUploadBytes?: number | null;
  dialogContainer?: Element | null;
};

/** The element's events, as `@input` and `@change` see them (`$event.detail.html`). */
export type SmoothEditorVueEmits = {
  /** Debounced by change-delay. */
  input: (event: SmoothEditorChangeEvent) => void;
  /** On blur, after edits. */
  change: (event: SmoothEditorChangeEvent) => void;
  /** Types only: the v-model update. */
  'update:modelValue': (value: string) => void;
};

declare module 'vue' {
  interface GlobalComponents {
    'smooth-editor': new () => SmoothEditorElement & {
      $props: Omit<HTMLAttributes, 'onInput' | 'onChange'> & SmoothEditorVueProps & PublicProps;
      $emit: EmitFn<SmoothEditorVueEmits>;
    };
  }
}
