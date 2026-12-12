// Types of @hnanh90/smooth-editor/policy: what editor HTML contains, for configuring a sanitizer, and the adapters
// for sanitize-html and DOMPurify. No Tiptap, no DOM.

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

// Sanitizer adapters. Self-contained: no DOM types and no import from sanitize-html or DOMPurify.

/** Options of the sanitizer adapters. */
export interface SanitizerOptions {
  /**
   * The output mode of the HTML to sanitize. 'classes' (the default) also removes `style`; 'inline' keeps the inline
   * CSS properties of the policy whose values are plain (no `url(`, `expression(`, escapes, comments or `!`).
   */
  outputMode?: 'classes' | 'inline';
}

/** The attributes of a tag, as sanitize-html passes them to `transformTags`. */
export interface SanitizeHtmlAttributes {
  [name: string]: string;
}

/** The options toSanitizeHtmlOptions() returns: structurally compatible with sanitize-html's `IOptions`. */
export interface SanitizeHtmlOptions {
  allowedTags: string[];
  allowedAttributes: { [tag: string]: string[] };
  allowedClasses: { [tag: string]: Array<string | RegExp> };
  /** Inline mode only. */
  allowedStyles?: { [tag: string]: { [property: string]: RegExp[] } };
  allowedSchemes: string[];
  allowedSchemesByTag: { [tag: string]: string[] };
  allowedSchemesAppliedToAttributes: string[];
  allowProtocolRelative: boolean;
  disallowedTagsMode: 'discard';
  parser: { decodeEntities: boolean };
  transformTags: {
    [tag: string]: (tagName: string, attribs: SanitizeHtmlAttributes) => { tagName: string; attribs: SanitizeHtmlAttributes };
  };
}

/** What installDomPurifyHooks() needs of a DOMPurify instance. */
export interface DomPurifyLike {
  setConfig(cfg: object): void;
  addHook(
    entry: 'uponSanitizeAttribute',
    fn: (node: any, data: { attrName: string; attrValue: string; keepAttr: boolean; forceKeepAttr?: boolean | undefined }) => void,
  ): void;
  removeHook(entry: 'uponSanitizeAttribute', fn?: unknown): unknown;
}

/**
 * Options for sanitize-html that keep exactly what the editor writes (tags, attributes, `se-*` classes, the URL
 * rule and, in inline mode, the inline CSS). A fresh object on every call:
 * `sanitizeHtml(html, toSanitizeHtmlOptions({ outputMode: 'inline' }))`.
 */
export function toSanitizeHtmlOptions(options?: SanitizerOptions): SanitizeHtmlOptions;

/**
 * Configures a DOMPurify instance for editor HTML (setConfig plus one `uponSanitizeAttribute` hook) and returns it.
 * Use a dedicated instance: the config and the hook apply to every later sanitize() call of that instance, and
 * sanitize() then ignores a per-call config. Calling it again on the same instance replaces the previous config and
 * hook. `uponSanitizeAttribute` hooks added before it run first and cannot keep what it removes (attributes outside
 * the allow-list, rejected values), even with `forceKeepAttr` (one that rewrites `attrName` can skip the cleaning of
 * class, style, href and src values); hooks added after it,
 * or at other hook points such as `afterSanitizeAttributes`, can override it. Throws a TypeError when `purify` is
 * not a DOMPurify instance with a DOM.
 */
export function installDomPurifyHooks<T extends DomPurifyLike>(purify: T, options?: SanitizerOptions): T;
