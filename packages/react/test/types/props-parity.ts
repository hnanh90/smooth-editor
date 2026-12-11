// Type-level check, compiled by test/types.test.js: every createEditor() option except `html` (value and
// defaultValue) is a prop of <SmoothEditor>, and the component has no props besides those and the wrapper div's.
// A new core option without a prop fails here; test/types.test.js checks that index.js reads every declared prop.
import type { CreateEditorOptions, EditorSetOptions } from '@hnanh90/smooth-editor';
import type { SmoothEditorProps } from '@hnanh90/smooth-editor-react';

type Missing = Exclude<Exclude<keyof CreateEditorOptions, 'html'>, keyof SmoothEditorProps>;
type Extra = Exclude<keyof SmoothEditorProps, keyof CreateEditorOptions | 'value' | 'defaultValue' | 'id' | 'className' | 'style'>;

/** Fails with the missing names when an option has no prop. */
export const everyOptionIsAProp: [Missing] extends [never] ? true : { missing: Missing } = true;
/** Fails with the names of props that are neither options nor the wrapper's. */
export const noOtherProps: [Extra] extends [never] ? true : { extra: Extra } = true;
/** The live props take what setOptions takes. */
export const liveProps: SmoothEditorProps extends EditorSetOptions ? true : false = true;
