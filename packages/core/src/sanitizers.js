// Sanitizer adapters: configure sanitize-html or DOMPurify to keep exactly what the editor writes
// (spec/content-policy.json and the URL rule of util.js). Re-exported by policy.js (the ./policy entry), never by
// index.js: sanitizing belongs on the server. Imports no sanitizer and no DOM, so it runs in plain Node.
//
// Every constant is built inside a function (no top-level Set or RegExp), so bundles that only use the rest of
// policy.js (dist/index.js, the standalone build, the Blazor bundle) drop this module entirely.
//
// Shared rules, one implementation each (cleanAttribute), used by both adapters:
//  - tags: contentPolicy.tags; attributes: contentPolicy.attributes, without `style` in classes mode;
//  - class: only the tokens that pass isAllowedClass (`se-` plus at least one character);
//  - href: safeLinkUrl(); src: safeUrl() (on every element, as the C# example's FilterUrl does);
//  - style (inline mode only): declarations whose lower-cased property is in contentPolicy.cssProperties and whose
//    value passes isAllowedCssValue();
//  - a value the rule rejects removes the attribute; an accepted URL replaces the value (trimmed, as the editor
//    writes it).
import { contentPolicy, isAllowedClass } from './policy.js';
import { safeUrl, safeLinkUrl } from './util.js';

/** The output mode an option names: 'inline', or 'classes' for anything else (the editor's own rule). */
const pickMode = (options) => (options?.outputMode === 'inline' ? 'inline' : 'classes');

/** The attributes of an output mode: the policy list, without `style` in classes mode. */
const attributesFor = (mode) => contentPolicy.attributes.filter((a) => mode === 'inline' || a !== 'style');

/**
 * The rule every inline CSS value must pass: not empty, and free of `url(`, `image-set(`, `image(`, `element(`,
 * `src(`, `expression(` (any case, spaces allowed before the parenthesis), `\`, `/*`, `@`, `<`, `>`, `{`, `}`, `;`
 * and `!`. A fresh RegExp on each call (see the header).
 */
export function cssValuePattern() {
  return /^(?![\s\S]*(?:(?:url|image-set|image|element|src|expression)\s*\(|\\|\/\*|[@<>{};!]))[\s\S]*\S[\s\S]*$/i;
}

/** True when an inline CSS value passes the rule of cssValuePattern(). */
export function isAllowedCssValue(value) {
  return typeof value === 'string' && cssValuePattern().test(value);
}

/**
 * Splits a style attribute into declarations on `;` outside quotes and parentheses. A backslash escapes the next
 * character (so `\;` does not split; the value is rejected later for its backslash). Each part is returned with a
 * flag that says whether its quotes and parentheses are balanced.
 */
function splitDeclarations(css) {
  const parts = [];
  let start = 0;
  let quote = '';
  let depth = 0;
  let broken = false;
  const push = (end) => {
    parts.push({ text: css.slice(start, end), balanced: !broken && !quote && depth === 0 });
    start = end + 1;
    quote = '';
    depth = 0;
    broken = false;
  };
  for (let i = 0; i < css.length; i++) {
    const c = css[i];
    if (c === '\\') {
      i++;
    } else if (quote) {
      if (c === quote) quote = '';
    } else if (c === '"' || c === "'") {
      quote = c;
    } else if (c === '(') {
      depth++;
    } else if (c === ')') {
      if (depth === 0) broken = true;
      else depth--;
    } else if (c === ';' && depth === 0) {
      push(i);
    }
  }
  push(css.length);
  return parts;
}

/**
 * Inline mode's style rule: keeps the declarations whose lower-cased property is in contentPolicy.cssProperties
 * and whose value passes isAllowedCssValue() (quotes and parentheses balanced). Returns them as
 * `prop: value;` joined by spaces (the editor's own format), or '' when none is left.
 */
export function cleanStyle(css) {
  const allowed = new Set(contentPolicy.cssProperties);
  const kept = [];
  for (const { text, balanced } of splitDeclarations(String(css ?? ''))) {
    const colon = text.indexOf(':');
    if (colon < 0) continue;
    const prop = text.slice(0, colon).trim().toLowerCase();
    const value = text.slice(colon + 1).trim();
    if (balanced && allowed.has(prop) && isAllowedCssValue(value)) kept.push(`${prop}: ${value};`);
  }
  return kept.join(' ');
}

/** The tokens of a class attribute that pass isAllowedClass, joined by spaces ('' when none is left). */
export function cleanClass(value) {
  return String(value ?? '')
    .split(/[\t\n\f\r ]+/)
    .filter(isAllowedClass)
    .join(' ');
}

/**
 * The shared attribute rule. For `class`, `style`, `href` and `src` it returns the cleaned value, or '' when the
 * attribute must go (`style` always goes in classes mode); for any other attribute it returns null (the allow-list
 * of the sanitizer decides).
 */
export function cleanAttribute(name, value, mode) {
  switch (String(name).toLowerCase()) {
    case 'class':
      return cleanClass(value);
    case 'style':
      return mode === 'inline' ? cleanStyle(value) : '';
    case 'href':
      return safeLinkUrl(value);
    case 'src':
      return safeUrl(value);
    default:
      return null;
  }
}

/**
 * Options for sanitize-html that keep exactly what the editor writes. outputMode 'classes' (the default) also
 * drops `style`; 'inline' keeps the allowed inline CSS. Returns a fresh object on every call.
 */
export function toSanitizeHtmlOptions(options = {}) {
  const mode = pickMode(options);
  const value = cssValuePattern();
  const result = {
    allowedTags: [...contentPolicy.tags],
    allowedAttributes: { '*': attributesFor(mode) },
    allowedClasses: { '*': [/^se-./] },
    allowedSchemes: [...contentPolicy.schemes],
    allowedSchemesByTag: { img: contentPolicy.schemes.filter((s) => s === 'http' || s === 'https') },
    allowedSchemesAppliedToAttributes: ['href', 'src'],
    allowProtocolRelative: false,
    disallowedTagsMode: 'discard',
    // Entity decoding on: sanitize-html then escapes every `&` it writes, so an encoded `&#x2F;` cannot come back
    // to life after the URL check.
    parser: { decodeEntities: true },
    // Runs before sanitize-html's own attribute checks, on the decoded values (htmlparser2 lower-cases the names).
    transformTags: {
      '*': (tagName, attribs) => {
        for (const name of Object.keys(attribs)) {
          const cleaned = cleanAttribute(name, attribs[name], mode);
          if (cleaned === null) continue;
          if (cleaned) attribs[name] = cleaned;
          else delete attribs[name];
        }
        return { tagName, attribs };
      },
    },
  };
  if (mode === 'inline') {
    result.allowedStyles = { '*': Object.fromEntries(contentPolicy.cssProperties.map((p) => [p, [value]])) };
  }
  return result;
}

/**
 * Configures a DOMPurify instance for editor HTML and returns it. Use a dedicated instance: the config (setConfig)
 * and the hooks apply to every later sanitize() call of that instance, and a per-call config is then ignored.
 * Calling it again on the same instance replaces the previous config and hooks.
 *
 * Two hooks: `uponSanitizeAttribute` cleans each attribute as DOMPurify reads it, and `afterSanitizeAttributes`
 * checks the element's attributes again, by their real names, once every attribute hook has run. Hooks the host
 * added before them run first and cannot keep what the adapter removes: the first hook clears a forceKeepAttr they
 * set, and the second removes every attribute outside the allow-list and cleans class, style, href and src again,
 * so an earlier hook that rewrites `attrName` or `attrValue` cannot skip the rule either. Hooks the host adds after
 * them run later and can override them, and so can any hook that changes an element other than the one DOMPurify is
 * working on (a node it has already sanitized): add host hooks first, and let them touch only the current node.
 */
export function installDomPurifyHooks(purify, options = {}) {
  if (
    !purify ||
    (typeof purify !== 'object' && typeof purify !== 'function') ||
    typeof purify.setConfig !== 'function' ||
    typeof purify.addHook !== 'function' ||
    typeof purify.removeHook !== 'function'
  ) {
    throw new TypeError(
      'installDomPurifyHooks: expected a DOMPurify instance with a DOM (in Node: createDOMPurify(new JSDOM(\'\').window)).',
    );
  }
  const mode = pickMode(options);
  const attributes = attributesFor(mode);
  purify.setConfig({
    ALLOWED_TAGS: [...contentPolicy.tags],
    ALLOWED_ATTR: attributes,
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
    ALLOW_UNKNOWN_PROTOCOLS: false,
    // DOMPurify tests every attribute that is not "URI-safe" against ALLOWED_URI_REGEXP, so the non-URL attributes
    // of the policy are declared URI-safe; the regexp then applies to href and src only (the hook has already
    // applied the URL rule to them).
    ALLOWED_URI_REGEXP: /^(?:https?:|mailto:|tel:|\/(?![/\\]))/i,
    ADD_URI_SAFE_ATTR: attributes.filter((a) => a !== 'href' && a !== 'src'),
  });
  const previous = installedHooks().get(purify);
  if (previous) {
    purify.removeHook('uponSanitizeAttribute', previous.upon);
    purify.removeHook('afterSanitizeAttributes', previous.after);
  }
  const allowed = new Set(attributes);
  const hook = (node, data) => {
    // DOMPurify skips its own checks, and the write-back of a changed value, when forceKeepAttr is set: an earlier
    // host hook that set it would keep any attribute with its original value. Clearing it on every attribute lets
    // DOMPurify remove what is not allowed and write the cleaned values, as usual.
    data.forceKeepAttr = undefined;
    // The allow-list of setConfig, compared like DOMPurify does (lower-cased name; a namespaced name such as
    // `xlink:href` is not on it). DOMPurify itself would remove these too; deciding here keeps them out even if a
    // DOMPurify version changed that order.
    const name = String(data.attrName).toLowerCase();
    if (!allowed.has(name)) {
      data.keepAttr = false;
      return;
    }
    const cleaned = cleanAttribute(name, data.attrValue, mode);
    if (cleaned === null) return;
    if (cleaned) data.attrValue = cleaned;
    else data.keepAttr = false;
  };
  // The same rule once more, on the attributes the element really has after every uponSanitizeAttribute hook: an
  // earlier host hook can rewrite attrName (the first hook then cleans the value under the wrong name) or attrValue
  // after DOMPurify read it. Values the first hook already cleaned pass unchanged.
  const after = (node) => {
    const list = node && node.attributes;
    if (!list) return;
    for (const attr of Array.from(list)) {
      const name = attr.name.toLowerCase();
      if (!allowed.has(name)) {
        node.removeAttribute(attr.name);
        continue;
      }
      const cleaned = cleanAttribute(name, attr.value, mode);
      if (cleaned === null || cleaned === attr.value) continue;
      if (cleaned) node.setAttribute(attr.name, cleaned);
      else node.removeAttribute(attr.name);
    }
  };
  purify.addHook('uponSanitizeAttribute', hook);
  purify.addHook('afterSanitizeAttributes', after);
  installedHooks().set(purify, { upon: hook, after });
  return purify;
}

/** The hooks installDomPurifyHooks added to each instance (created on first use, see the header). */
let hooks = null;
function installedHooks() {
  hooks ??= new WeakMap();
  return hooks;
}
