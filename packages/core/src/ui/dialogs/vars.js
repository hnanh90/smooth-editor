// CSS variables a dialog copies from the editor. Dialogs mount on document.body (or dialogContainer), outside
// the editor, so they would not see variables set on .se-editor or its ancestors. The dialog copies the values
// the editor resolves onto its backdrop: the chrome (--se-ui-*) and the content theme (--se-*, for the badge preview).

import { THEME_VARIABLES } from '../../theme.js';
import { VARIANTS } from '../../enums.js';

/**
 * The chrome variables (smooth-editor.css). --se-ui-z has no declared default (the CSS falls back to 2000),
 * so it is copied only when the page sets it on the editor or an ancestor.
 */
export const UI_VARIABLES = Object.freeze([
  '--se-ui-bg',
  '--se-ui-bar',
  '--se-ui-border',
  '--se-ui-text',
  '--se-ui-muted',
  '--se-ui-hover',
  '--se-ui-active',
  '--se-ui-active-text',
  '--se-ui-focus',
  '--se-ui-radius',
  '--se-ui-z',
]);

/** The content theme variables: one per THEME_VARIABLES entry, then -bg, -fg and -border per variant. */
export function contentVariables() {
  const names = THEME_VARIABLES.map(([, name]) => `--se-${name}`);
  for (const v of VARIANTS) names.push(`--se-${v}-bg`, `--se-${v}-fg`, `--se-${v}-border`);
  return names;
}

/**
 * Copies the computed value of every UI and content variable of `from` onto `to` as inline properties.
 * A variable that `from` does not resolve is removed from `to` (so a later copy can clear it).
 * Reads `from` only; never writes to it.
 */
export function copyVariables(from, to) {
  if (!from || !to || typeof getComputedStyle !== 'function') return;
  const style = getComputedStyle(from);
  for (const name of [...UI_VARIABLES, ...contentVariables()]) {
    const value = style.getPropertyValue(name).trim();
    if (value) to.style.setProperty(name, value);
    else to.style.removeProperty(name);
  }
}
