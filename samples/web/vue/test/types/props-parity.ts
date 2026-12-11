// Type-level check, run by test/typecheck.test.js (vue-tsc): every member of SmoothEditorElement a template can bind
// (its own settable properties: not inherited from HTMLElement, not readonly, not a method) is a key of
// SmoothEditorVueProps (@hnanh90/smooth-editor/vue). A new element property without a Vue binding type fails here.
import type { SmoothEditorElement } from '@hnanh90/smooth-editor';
import type { SmoothEditorVueProps } from '@hnanh90/smooth-editor/vue';

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
type Own = Exclude<keyof SmoothEditorElement, keyof HTMLElement>;
type Method = { [K in Own]: SmoothEditorElement[K] extends (...args: never[]) => unknown ? K : never }[Own];
type ReadonlyKey = {
  [K in Own]: Equal<Pick<SmoothEditorElement, K>, Readonly<Pick<SmoothEditorElement, K>>> extends true ? K : never;
}[Own];
type Bindable = Exclude<Own, Method | ReadonlyKey>;
type Missing = Exclude<Bindable, keyof SmoothEditorVueProps>;

/** Fails with the missing names when a bindable member has no Vue prop type. */
export const everyBindableMemberIsAVueProp: [Missing] extends [never] ? true : { missing: Missing } = true;

// The check itself sees the members it should (not vacuous): a few known ones are bindable, `form` and `run` are not.
export const bindableSample: Equal<Extract<Bindable, 'value' | 'theme' | 'uploadImage' | 'form' | 'run'>, 'value' | 'theme' | 'uploadImage'> = true;
