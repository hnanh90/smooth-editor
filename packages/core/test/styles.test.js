// The editor chrome stylesheet agrees with the variables the dialogs copy.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { UI_VARIABLES } from '../src/ui/dialogs/vars.js';

// Comments removed, so every rule starts after the previous one's closing brace.
const css = readFileSync(new URL('../styles/smooth-editor.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** The declarations of the first rule whose selector list is exactly `selector`. */
function rule(selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&').replace(/\s+/g, '\\s*');
  const m = css.match(new RegExp(`(?:^|\\})\\s*${escaped}\\s*\\{([^}]*)\\}`));
  return m?.[1];
}

/** name → value of the custom properties declared in a block. */
const declarations = (block) => Object.fromEntries([...block.matchAll(/(--se-[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));

const defaults = () => {
  const block = rule(':root, .se-dialog-backdrop');
  assert.ok(block, 'the :root, .se-dialog-backdrop defaults block');
  return declarations(block);
};

test('UI_VARIABLES minus --se-ui-z are the variables declared in the chrome defaults block', () => {
  assert.deepEqual(Object.keys(defaults()), UI_VARIABLES.filter((n) => n !== '--se-ui-z'));
});

test('the defaults are declared only on :root (and the backdrop), so an ancestor of the frame can override them', () => {
  const declaring = [...css.matchAll(/(?:^|\})\s*([^{}]+)\{([^}]*)\}/g)]
    .filter((m) => /--se-ui-[\w-]+\s*:/.test(m[2]))
    .map((m) => m[1].trim().replace(/\s+/g, ' '));
  assert.deepEqual(declaring, [':root, .se-dialog-backdrop']);
});

test('--se-ui-z has no declared default; the backdrop falls back to 2000', () => {
  assert.doesNotMatch(css, /--se-ui-z\s*:/);
  assert.match(rule('.se-dialog-backdrop'), /z-index:\s*var\(--se-ui-z,\s*2000\)/);
});

test('the Blazor reserve box: its fallbacks equal the chrome defaults; read-only reserves less', () => {
  const d = defaults();
  const block = rule('.se-editor-root__mount:empty');
  assert.ok(block, '.se-editor-root__mount:empty');
  const fallbacks = Object.fromEntries([...block.matchAll(/var\((--se-[\w-]+),\s*([^)]+)\)/g)].map((m) => [m[1], m[2].trim()]));
  assert.deepEqual(Object.keys(fallbacks).sort(), ['--se-min-height', '--se-ui-bg', '--se-ui-border', '--se-ui-radius']);
  for (const name of ['--se-ui-bg', '--se-ui-border', '--se-ui-radius']) assert.equal(fallbacks[name], d[name], name);
  assert.equal(fallbacks['--se-min-height'], '240px');
  assert.match(css, /\.se-editor__host\s*\{[^}]*min-height:\s*var\(--se-min-height,\s*240px\)/);
  assert.match(block, /min-height:\s*calc\(var\(--se-min-height, 240px\) \+ 79px\)/);
  assert.match(rule('.se-editor-root--readonly > .se-editor-root__mount:empty'), /calc\(var\(--se-min-height, 240px\) \+ 34px\)/);
});

test('<smooth-editor>: a block; before definition it reserves the same box as Blazor', () => {
  const d = defaults();
  assert.match(rule('smooth-editor') ?? '', /^\s*display:\s*block;\s*$/);
  const block = rule('smooth-editor:not(:defined)');
  assert.ok(block, 'smooth-editor:not(:defined)');
  const fallbacks = Object.fromEntries([...block.matchAll(/var\((--se-[\w-]+),\s*([^)]+)\)/g)].map((m) => [m[1], m[2].trim()]));
  assert.deepEqual(Object.keys(fallbacks).sort(), ['--se-min-height', '--se-ui-bg', '--se-ui-border', '--se-ui-radius']);
  for (const name of ['--se-ui-bg', '--se-ui-border', '--se-ui-radius']) assert.equal(fallbacks[name], d[name], name);
  assert.equal(fallbacks['--se-min-height'], '240px');
  // The same heights as the Blazor reserve (frame borders, toolbar and host padding; read-only has no toolbar).
  const blazor = rule('.se-editor-root__mount:empty').match(/min-height:\s*([^;]+);/)[1];
  assert.equal(block.match(/min-height:\s*([^;]+);/)[1], blazor);
  assert.match(blazor, /\+ 79px\)$/);
  const readOnly = rule('smooth-editor[readonly]:not(:defined), smooth-editor[disabled]:not(:defined)');
  assert.ok(readOnly, 'the read-only and disabled reserve');
  assert.equal(
    readOnly.match(/min-height:\s*([^;]+);/)[1],
    rule('.se-editor-root--readonly > .se-editor-root__mount:empty').match(/min-height:\s*([^;]+);/)[1],
  );
  assert.match(readOnly, /\+ 34px\)/);
});
