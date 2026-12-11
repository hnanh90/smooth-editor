// Types of @hnanh90/smooth-editor/content: the slider script for pages that display editor content.

import type { ContentLabels, ContentLocaleCode } from './content-labels.js';

export type { ContentLabels, ContentLocaleCode } from './content-labels.js';

export interface EnhanceSlidersOptions {
  /** A built-in locale code, or labels merged over English. Absent: each slider follows its nearest `lang`. */
  labels?: ContentLocaleCode | Partial<ContentLabels>;
}

/**
 * Adds buttons, dots and optional autoplay to every `.se-slider` in `root` (default document) and to `root` itself.
 * Sliders inside an editor and sliders done already are skipped.
 */
export function enhanceSliders(root?: ParentNode, options?: EnhanceSlidersOptions): void;

/** The built-in label sets of the slider script. */
export const contentLocales: Readonly<Record<ContentLocaleCode, Readonly<ContentLabels>>>;
