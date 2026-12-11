// Types of @hnanh90/smooth-editor-react (index.js). Hand-written: test/types.test.js compares the props the component
// reads, its live props and its ref handle with these declarations, and test/types/props-parity.ts checks that every
// createEditor() option has a prop.

import type { CSSProperties, ForwardRefExoticComponent, RefAttributes } from 'react';
import type { CommandName, DialogType, EditorSetOptions, OnOpenDialog } from '@hnanh90/smooth-editor';

/**
 * What the ref gives. Each method is a no-op (or returns '' / false) while there is no editor: before it starts, while
 * it is hidden (<Activity>, a re-suspended Suspense boundary) and after unmount.
 */
export interface SmoothEditorHandle {
  /** The current HTML ('' for an empty document). */
  getHtml(): string;
  focus(): void;
  /** Runs a toolbar command. False when it did not apply (unknown, block not loaded, read-only). */
  run(cmd: CommandName, arg?: string | number): boolean;
  /** Opens the dialog for `type` at the selection, like the toolbar button. True when a dialog opened. */
  openDialog(type: DialogType): boolean;
}

/**
 * 'builtin' (default): the editor renders its frame and toolbar. A ref to your toolbar element: the editor adopts
 * its markup (`data-se-cmd`, `data-se-dialog`, `data-se-active`, `data-se-when`); render it in the same commit as
 * <SmoothEditor>, before or after it (an empty ref when the editor starts throws). false or null: no toolbar. Fixed at
 * mount: a restart (StrictMode, <Activity>, Suspense) keeps the first value. Not an element or a callback ref.
 */
export type SmoothEditorToolbar = 'builtin' | false | null | { readonly current: HTMLElement | null };

/**
 * The props. The options of EditorSetOptions (outputMode, theme, labels, placeholder, readOnly, blocks, minHeight,
 * changeDelay, dialogContainer, requireAltText, maxUploadBytes, uploadImage) apply live; `blocks` loads the blocks at
 * mount, and a later value only narrows the toolbar (a restart loads the first set again, so no content is dropped).
 */
export interface SmoothEditorProps extends EditorSetOptions {
  /**
   * The HTML, controlled: set it to replace the content (no onChange follows). Setting the value the editor last
   * reported (through onChange) changes nothing, so the cursor stays while the parent re-renders.
   */
  value?: string;
  /** The initial HTML when `value` is not given (uncontrolled). Read at mount. */
  defaultValue?: string;
  /** Fixed at mount. */
  toolbar?: SmoothEditorToolbar;
  /**
   * Shows your own dialog: return true when you handled it; otherwise the built-in dialog opens. Whether it is given
   * is fixed at mount; while it is, each call goes to the latest function.
   */
  onOpenDialog?: OnOpenDialog;
  /**
   * The HTML after edits, debounced by changeDelay (flushed on blur), and once after an outputMode or theme change
   * that re-serializes it. A change still waiting when the editor goes (unmount, a hidden <Activity>, a re-suspended
   * Suspense boundary) is reported then, after the editor is destroyed.
   */
  onChange?: (html: string) => void;
  /** Called before onChange, once per debounced edit (also for the change reported when the editor goes). */
  onDirty?: () => void;
  onFocus?: () => void;
  onBlur?: () => void;
  /** On the wrapper div (`div.se-editor-root`). */
  id?: string;
  /** Classes added to the wrapper div's `se-editor-root`. */
  className?: string;
  /** The wrapper div's style; --se-min-height (from minHeight) and the theme's --se-* variables are added to it. */
  style?: CSSProperties;
}

/** The editor: `div.se-editor-root > div.se-editor-root__mount`, with the editor created inside the mount element. */
export const SmoothEditor: ForwardRefExoticComponent<SmoothEditorProps & RefAttributes<SmoothEditorHandle>>;
