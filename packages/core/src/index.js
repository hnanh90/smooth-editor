// SmoothEditor core: the public entry of the npm build (dist/index.js) and of the standalone build.
// defineSmoothEditor() registers the <smooth-editor> custom element (nothing happens at import; the ./element
// entries call it for you). Blazor uses src/blazor-adapter.js instead, so its bundle has no custom element.
export { createEditor } from './editor.js';
export { defineSmoothEditor } from './element.js';
export { locales } from './labels.js';
export { safeUrl, safeLinkUrl } from './util.js';
export { contentPolicy } from './policy.js';
export { DEFAULT_THEME, themeToCssVariables } from './theme.js';
