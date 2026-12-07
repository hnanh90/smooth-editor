// Types of <smooth-editor> (src/element.js). Hand-written: the reflected attribute properties are defined in a loop
// at runtime; test/types.test.js compares the members declared here with the class's prototype.

import type { BlockName } from './enums.js';
import type { CommandName, DialogType, OutputMode, PartialTheme, UploadImage } from './index.js';
import type { SmoothEditorLabels } from './labels.js';

/** The element's `input` (debounced by change-delay) and `change` (on blur, after edits) events. */
export type SmoothEditorChangeEvent = CustomEvent<{ html: string }>;

/** The element's events: `input` and `change` are its own CustomEvents (native ones from inside never get out). */
export type SmoothEditorEventMap = Omit<HTMLElementEventMap, 'input' | 'change'> & {
  input: SmoothEditorChangeEvent;
  change: SmoothEditorChangeEvent;
};

/** A light-DOM, form-associated editor element over createEditor(). */
export interface SmoothEditorElement extends HTMLElement {
  // --- Reflected attributes ---

  /** `name`: the form field name. */
  name: string;
  /** `value` attribute: the default value (form reset returns to it). */
  defaultValue: string;
  /** `output-mode`: 'classes' (default) or 'inline'. */
  get outputMode(): string | null;
  set outputMode(value: OutputMode | null | undefined);
  /** `blocks`: block names separated by spaces or commas. Absent: every block. Fixed at the first connect. */
  get blocks(): string | null;
  set blocks(value: string | readonly BlockName[] | null | undefined);
  /** `placeholder`. */
  placeholder: string;
  /** `locale`: a built-in locale code (primary subtag: vi-VN → vi). Absent: the nearest `lang` attribute. */
  get locale(): string | null;
  set locale(value: string | null | undefined);
  /** `readonly`. */
  readOnly: boolean;
  /** `disabled`: read-only and not posted with the form. */
  disabled: boolean;
  /** `min-height`: a CSS length, or a number in px. */
  get minHeight(): string | null;
  set minHeight(value: string | number | null | undefined);
  /** `change-delay`: milliseconds between the last edit and `input` (default 300). */
  get changeDelay(): string | null;
  set changeDelay(value: string | number | null | undefined);

  // --- JS properties ---

  /** The current HTML. Setting it replaces the content without events; an echo of the last emitted HTML is ignored. */
  get value(): string;
  set value(value: string | null | undefined);
  theme: PartialTheme | null;
  /** UI texts (partial), merged over the locale's labels. Not the list of associated <label> elements. */
  labels: Partial<SmoothEditorLabels> | null;
  uploadImage: UploadImage | null;
  get requireAltText(): boolean;
  set requireAltText(value: boolean | null | undefined);
  get maxUploadBytes(): number;
  set maxUploadBytes(value: number | null | undefined);
  dialogContainer: Element | null;
  /** The form the element belongs to, or null. */
  readonly form: HTMLFormElement | null;

  // --- Methods ---

  /** Focuses the editing surface. */
  focus(options?: FocusOptions): void;
  /** Runs a toolbar command. False while not connected. */
  run(cmd: CommandName, arg?: string | number): boolean;
  /** Opens the dialog for `type` at the selection, like the toolbar button. False while not connected. */
  openDialog(type: DialogType): boolean;

  addEventListener<K extends keyof SmoothEditorEventMap>(
    type: K,
    listener: (this: SmoothEditorElement, ev: SmoothEditorEventMap[K]) => any,
    options?: boolean | AddEventListenerOptions,
  ): void;
  addEventListener(
    type: string,
    listener: EventListenerOrEventListenerObject,
    options?: boolean | AddEventListenerOptions,
  ): void;
  removeEventListener<K extends keyof SmoothEditorEventMap>(
    type: K,
    listener: (this: SmoothEditorElement, ev: SmoothEditorEventMap[K]) => any,
    options?: boolean | EventListenerOptions,
  ): void;
  removeEventListener(
    type: string,
    listener: EventListenerOrEventListenerObject,
    options?: boolean | EventListenerOptions,
  ): void;
}

/** The class defineSmoothEditor() registers. */
export interface SmoothEditorElementConstructor {
  new (): SmoothEditorElement;
  readonly prototype: SmoothEditorElement;
  readonly formAssociated: true;
  readonly observedAttributes: readonly string[];
}

declare global {
  interface HTMLElementTagNameMap {
    'smooth-editor': SmoothEditorElement;
  }
}
