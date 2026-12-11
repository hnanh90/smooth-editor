// Types of the main entry (@hnanh90/smooth-editor, @hnanh90/smooth-editor/standalone). Hand-written:
// test/types.test.js compares the declared exports, element members, dialog types and commands with the runtime.
// labels.d.ts, content-labels.d.ts and enums.d.ts are generated next to this file by `npm run build` from locales/ and
// spec/enums.json.
//
// Not public: the block-spec dialog hooks (read, apply, defaults, clean) and the Blazor upload bridge. There is no
// block registration API, so they stay internal.

import type { SmoothEditorLabels, LocaleCode } from './labels.js';
import type {
  BadgeVariant,
  BlockName,
  ImageAlign,
  ImageWidth,
  MediaSide,
  MediaSize,
  SliderRatio,
} from './enums.js';
import type { SmoothEditorElementConstructor } from './element.js';

export type { SmoothEditorLabels, LocaleCode } from './labels.js';
export type * from './enums.js';
export type {
  SmoothEditorElement,
  SmoothEditorElementConstructor,
  SmoothEditorEventMap,
  SmoothEditorChangeEvent,
} from './element.js';
export type { ContentPolicy } from './policy.js';
export { contentPolicy, safeUrl, safeLinkUrl } from './policy.js';

// --- Options -------------------------------------------------------------------------------------------------

/** 'classes' (default): `se-*` classes, styled by smooth-content.css. 'inline': inline styles for e-mail and feeds. */
export type OutputMode = 'classes' | 'inline';

/**
 * 'builtin' (default): the editor renders its frame and toolbar inside the root. An element: the editor adopts that
 * toolbar markup (`data-se-cmd`, `data-se-dialog`, `data-se-active`, `data-se-when`). false or null: no toolbar.
 */
export type ToolbarOption = 'builtin' | HTMLElement | false | null;

/**
 * Uploads one picked image and gives its URL (it must pass safeUrl()), or null when it failed. A throw also counts
 * as a failure. `signal` aborts when the dialog closes or the pick is superseded.
 */
export type UploadImage = (file: File, ctx: { signal: AbortSignal }) => Promise<string | null> | string | null;

/** The colours of a badge or callout variant. */
export interface SmoothThemeVariant {
  bg: string;
  fg: string;
  border: string;
}

/** A full theme (DEFAULT_THEME). Values are CSS values; unsafe ones (`; { } < > \`, empty) are ignored. */
export interface SmoothTheme {
  text: string;
  muted: string;
  border: string;
  borderStrong: string;
  surface: string;
  surfaceAlt: string;
  accent: string;
  radius: string;
  font: string;
  monoFont: string;
  gap: string;
  /** By variant name (`[a-z0-9-]+`): the built-in variants, and custom ones. */
  variants: Record<string, SmoothThemeVariant>;
}

/** A theme option: any subset, merged over DEFAULT_THEME. */
export type PartialTheme = Partial<Omit<SmoothTheme, 'variants'>> & {
  variants?: Record<string, Partial<SmoothThemeVariant>>;
};

/** UI texts: a built-in locale code, or labels merged over English (start from `{ ...locales.vi }` for Vietnamese). */
export type LabelsOption = LocaleCode | Partial<SmoothEditorLabels>;

/** The options createEditor() reads. */
export interface CreateEditorOptions {
  /** The initial HTML. */
  html?: string | null;
  outputMode?: OutputMode;
  /** The blocks to load (unknown names are dropped). Absent or null: every block. */
  blocks?: readonly BlockName[] | null;
  placeholder?: string | null;
  theme?: PartialTheme | null;
  labels?: LabelsOption | null;
  readOnly?: boolean;
  /** 'builtin' toolbar only: a number (px) or a CSS length, set as --se-min-height on the frame. */
  minHeight?: number | string | null;
  /** Milliseconds between the last edit and onChange (default 300). */
  changeDelay?: number | null;
  /** Fixed at create. */
  toolbar?: ToolbarOption;
  /** Where the built-in dialogs mount (default document.body). */
  dialogContainer?: Element | null;
  /** The image dialogs require alt text (default true). */
  requireAltText?: boolean | null;
  /** Largest image uploadImage receives, in bytes (default 10 MB). */
  maxUploadBytes?: number | null;
  /** Enables the Upload button of the image dialogs. */
  uploadImage?: UploadImage | null;
  /** Shows your own dialog. Return true when you handled it; otherwise the built-in dialog opens. Fixed at create. */
  onOpenDialog?: OnOpenDialog | null;
  /** The HTML after edits, debounced by changeDelay (flushed on blur). Not called for setHtml(). */
  onChange?: ((html: string) => void) | null;
  /** Called before onChange, once per debounced change. */
  onDirty?: (() => void) | null;
  onFocus?: (() => void) | null;
  onBlur?: (() => void) | null;
}

/** The options setOptions() changes on a live editor. Other keys are ignored. */
export type EditorSetOptions = Pick<
  CreateEditorOptions,
  | 'outputMode'
  | 'theme'
  | 'readOnly'
  | 'labels'
  | 'placeholder'
  | 'blocks'
  | 'minHeight'
  | 'changeDelay'
  | 'dialogContainer'
  | 'requireAltText'
  | 'maxUploadBytes'
  | 'uploadImage'
>;

// --- Commands and dialogs ------------------------------------------------------------------------------------

/**
 * Toolbar commands (`run(cmd, arg)`, `data-se-cmd`). `heading` takes the level (2, 3 or 4); `callout` takes a callout
 * variant or 'none'. Block commands do nothing when their block is not loaded.
 */
export type CommandName =
  | 'bold'
  | 'italic'
  | 'underline'
  | 'strike'
  | 'code'
  | 'paragraph'
  | 'heading'
  | 'bulletList'
  | 'orderedList'
  | 'blockquote'
  | 'hr'
  | 'unlink'
  | 'clear'
  | 'undo'
  | 'redo'
  | 'callout'
  | 'steps'
  | 'exitMedia'
  | 'addStep'
  | 'removeStep'
  | 'addRow'
  | 'addColumn'
  | 'deleteRow'
  | 'deleteColumn'
  | 'headerRow'
  | 'deleteTable';

/** An image of an image grid or a slider. */
export interface DialogImage {
  src: string;
  alt: string;
  caption?: string;
}

/** Link: the href (passes safeLinkUrl() or the link is removed). `text` is used when inserting at an empty selection. */
export interface LinkDialogAttrs {
  href: string;
  text?: string;
}

export interface BadgeDialogAttrs {
  /** Empty text removes the badge (or inserts nothing). */
  text: string;
  variant: BadgeVariant;
}

export interface ImageGridDialogAttrs {
  items: DialogImage[];
  /** 1 to 4. */
  columns: number;
  /** Width of a single-image grid, in percent. */
  width: ImageWidth;
  align: ImageAlign;
}

export interface SliderDialogAttrs {
  items: DialogImage[];
  ratio: SliderRatio;
  /** Milliseconds between slides on public pages (0: off; at least 1000 to run). */
  autoplay: number;
}

export interface MediaDialogAttrs {
  src: string;
  alt: string;
  side: MediaSide;
  size: MediaSize;
}

/** Table insert: a layout table (no borders) or a data table, its size, and a header row. */
export interface TableInsertAttrs {
  layout: boolean;
  columns: number;
  rows: number;
  header: boolean;
}

/**
 * Table edit: rows and columns change through the context buttons. Leave `header` out when the dialog did not change
 * it, so a first row that mixes header and data cells stays as it is.
 */
export interface TableEditAttrs {
  layout: boolean;
  header?: boolean;
}

/** The values each dialog type receives (onOpenDialog) and gives back (ctx.apply). */
export interface DialogAttrsMap {
  link: LinkDialogAttrs;
  badge: BadgeDialogAttrs;
  imageGrid: ImageGridDialogAttrs;
  slider: SliderDialogAttrs;
  media: MediaDialogAttrs;
  table: TableInsertAttrs | TableEditAttrs;
}

/** 'link' and the blocks edited through a dialog. */
export type DialogType = keyof DialogAttrsMap;

/** The open dialog, as onOpenDialog receives it. Closing it for any reason aborts `signal`. */
export interface DialogContext<T extends DialogType = DialogType> {
  readonly type: T;
  /** The edited node's position (it follows edits), or null when inserting. */
  readonly pos: number | null;
  readonly isEdit: boolean;
  /** Aborts when the dialog is closed by apply, remove, cancel, another dialog, setHtml, readOnly or destroy. */
  readonly signal: AbortSignal;
  readonly closed: boolean;
  /** Inserts or updates with these values, then closes. False when nothing changed or the context is closed. */
  apply(attrs: DialogAttrsMap[T]): boolean;
  /** Deletes the edited block (edit only), then closes. */
  remove(): boolean;
  cancel(): void;
}

/**
 * onOpenDialog's arguments: checking `type` narrows `attrs` and `ctx`. For 'table', `'columns' in attrs` tells an
 * insert (TableInsertAttrs) from an edit (TableEditAttrs); `ctx.isEdit` says the same at runtime.
 */
export type OnOpenDialogArgs = {
  [T in DialogType]: [type: T, attrs: DialogAttrsMap[T], ctx: DialogContext<T>];
}[DialogType];

/** Return true when your dialog took it; anything else opens the built-in dialog. */
export type OnOpenDialog = (...args: OnOpenDialogArgs) => boolean | void;

// --- The editor ----------------------------------------------------------------------------------------------

/** What createEditor() returns. Every method is a no-op (or returns '' / false) after destroy(). */
export interface SmoothEditorInstance {
  /** The current HTML ('' for an empty document). */
  getHtml(): string;
  /** Replaces the content. No onChange; a pending change is dropped and an open dialog closes. */
  setHtml(html: string | null | undefined): void;
  setOptions(options: EditorSetOptions): void;
  /** Runs a toolbar command. False when it did not apply (unknown, block not loaded, read-only). */
  run(cmd: CommandName, arg?: string | number): boolean;
  /** Opens the dialog for `type` at the selection, like the toolbar button. True when a dialog opened. */
  openDialog(type: DialogType): boolean;
  focus(): void;
  /** Idempotent. */
  destroy(): void;
}

/** Creates an editor inside `root`. Throws when `root` is not an Element or already hosts an editor. */
export function createEditor(root: Element, options?: CreateEditorOptions): SmoothEditorInstance;

/**
 * Registers <smooth-editor> once and returns its constructor (or the definition already registered under that tag).
 * Null without a customElements registry (SSR, workers). The ./element entries call it on import.
 */
export function defineSmoothEditor(): SmoothEditorElementConstructor | null;

/** The built-in label sets. */
export const locales: Readonly<Record<LocaleCode, Readonly<SmoothEditorLabels>>>;

/** The default theme (the --se-* defaults of smooth-content.css). */
export const DEFAULT_THEME: Readonly<SmoothTheme>;

/** A partial theme as a `style` value: `--se-name:value;` per safe value, defaults not merged. '' for none. */
export function themeToCssVariables(theme: PartialTheme | null | undefined): string;
