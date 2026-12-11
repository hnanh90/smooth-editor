// Types of @hnanh90/smooth-editor/policy: what editor HTML contains, for configuring a sanitizer. No Tiptap, no DOM.

/** The allow-list (spec/content-policy.json). */
export interface ContentPolicy {
  /** The prefix of every class the editor writes ('se-'). */
  readonly classPrefix: string;
  readonly tags: readonly string[];
  readonly attributes: readonly string[];
  /** URL schemes of image sources and link hrefs. */
  readonly schemes: readonly string[];
  /** The CSS properties of inline output mode. */
  readonly cssProperties: readonly string[];
}

export const contentPolicy: ContentPolicy;

/** True for class names the editor writes (`se-*`). */
export function isAllowedClass(name: unknown): boolean;

/** Image sources: the cleaned URL when it is an http(s) URL or a site-relative path, otherwise ''. */
export function safeUrl(value: unknown): string;

/** A link href: what safeUrl() allows, plus `mailto:` and `tel:`, otherwise ''. */
export function safeLinkUrl(value: unknown): string;
