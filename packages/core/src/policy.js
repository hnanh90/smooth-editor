// What editor HTML contains, for configuring a sanitizer (sanitize-html, DOMPurify, ...). No Tiptap, no DOM:
// safe to import in Node. Single source: spec/content-policy.json (C#: src/SmoothEditor/Generated/SmoothContentPolicy.g.cs,
// written by `npm run gen`). Always sanitize editor HTML on the server: the browser can send anything.
import policy from '../spec/content-policy.json' with { type: 'json' };

/** The allow-list: class prefix, tags, attributes, URL schemes and the CSS properties of inline output mode. */
export const contentPolicy = Object.freeze({
  classPrefix: policy.classPrefix,
  tags: Object.freeze([...policy.tags]),
  attributes: Object.freeze([...policy.attributes]),
  schemes: Object.freeze([...policy.schemes]),
  cssProperties: Object.freeze([...policy.cssProperties]),
});

/** True for class names the editor writes (`se-*`). Mirrors SmoothContentPolicy.IsAllowedClass. */
export const isAllowedClass = (name) =>
  typeof name === 'string' && name.startsWith(contentPolicy.classPrefix) && name.length > contentPolicy.classPrefix.length;

export { safeUrl, safeLinkUrl } from './util.js';
