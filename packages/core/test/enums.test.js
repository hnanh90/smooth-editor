// The value lists of src/enums.js (single source: spec/enums.json) agree with the blocks, the toolbar,
// the theme and the stylesheets.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as enums from '../src/enums.js';
import { BLOCKS, DIALOG_NODES } from '../src/blocks/index.js';
import { TOOLBAR } from '../src/ui/toolbar.js';
import { COMMAND_BLOCKS } from '../src/commands.js';
import { DEFAULT_THEME } from '../src/theme.js';
import { inlineRules } from '../src/inline.js';

const json = JSON.parse(readFileSync(new URL('../spec/enums.json', import.meta.url), 'utf8'));
const css = readFileSync(new URL('../styles/smooth-content.css', import.meta.url), 'utf8');
const values = (v) => (Array.isArray(v) ? v : Object.values(v));

test('the exports of enums.js are the JSON lists, frozen', () => {
  const map = {
    BLOCK_NAMES: 'blocks',
    VARIANTS: 'variants',
    BADGE_VARIANTS: 'badgeVariants',
    CALLOUT_VARIANTS: 'calloutVariants',
    SLIDER_RATIOS: 'sliderRatios',
    MEDIA_SIDES: 'mediaSides',
    MEDIA_SIZES: 'mediaSizes',
    GRID_WIDTHS: 'imageWidths',
    GRID_ALIGNS: 'imageAligns',
  };
  const labelMaps = ['MEDIA_SIDE_LABELS', 'MEDIA_SIZE_LABELS', 'GRID_ALIGN_LABELS'];
  assert.deepEqual(Object.keys(enums).sort(), [...Object.keys(map), ...labelMaps].sort());
  for (const [name, key] of Object.entries(map)) {
    assert.deepEqual(enums[name], values(json[key]), name);
    assert.ok(Object.isFrozen(enums[name]), `${name} is frozen`);
  }
});

test('the dialog label maps: every value of the list, in order, to a label key of en.json', () => {
  const en = JSON.parse(readFileSync(new URL('../locales/en.json', import.meta.url), 'utf8'));
  const maps = [
    [enums.MEDIA_SIDE_LABELS, enums.MEDIA_SIDES, { left: 'sideLeft', right: 'sideRight' }],
    [enums.MEDIA_SIZE_LABELS, enums.MEDIA_SIZES, { sm: 'sizeSmall', md: 'sizeMedium', lg: 'sizeLarge' }],
    [enums.GRID_ALIGN_LABELS, enums.GRID_ALIGNS, { left: 'alignLeft', center: 'alignCenter', right: 'alignRight' }],
  ];
  for (const [map, list, expected] of maps) {
    assert.deepEqual(map, expected);
    assert.deepEqual(Object.keys(map), [...list]);
    assert.ok(Object.isFrozen(map));
    for (const key of Object.values(map)) assert.ok(key in en, key);
  }
});

test('BLOCKS has exactly the block names of enums.json', () => {
  assert.deepEqual(new Set(Object.keys(BLOCKS)), new Set(enums.BLOCK_NAMES));
});

test('every block the toolbar, the commands and the dialogs name is in BLOCK_NAMES', () => {
  const names = new Set(enums.BLOCK_NAMES);
  for (const group of TOOLBAR) {
    if (group.block) assert.ok(names.has(group.block), `toolbar group ${group.block}`);
    for (const item of group.items) if (item.block) assert.ok(names.has(item.block), `toolbar item ${item.block}`);
  }
  for (const [cmd, block] of Object.entries(COMMAND_BLOCKS)) assert.ok(names.has(block), `COMMAND_BLOCKS.${cmd}`);
  for (const [node, block] of Object.entries(DIALOG_NODES)) assert.ok(names.has(block), `DIALOG_NODES.${node}`);
});

test('DEFAULT_THEME has colours for every variant', () => {
  for (const v of enums.VARIANTS) {
    const c = DEFAULT_THEME.variants[v];
    assert.ok(c && c.bg && c.fg && c.border, v);
  }
});

/** The declarations of the `.se-content <selector> {…}` rule in smooth-content.css, or undefined. */
function cssRule(selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&');
  return css.match(new RegExp(`\\.se-content ${escaped}\\s*\\{([^}]*)\\}`))?.[1];
}

test('smooth-content.css styles every badge and callout variant', () => {
  // The default variant (the first of each list) is styled by the base rule itself.
  for (const [block, list] of [['badge', enums.BADGE_VARIANTS], ['callout', enums.CALLOUT_VARIANTS]]) {
    const base = cssRule(`.se-${block}`);
    assert.ok(base, `.se-${block}`);
    for (const v of list) {
      const own = cssRule(`.se-${block}--${v}`);
      const isBase = base.includes(`var(--se-${v}-bg)`);
      assert.ok(own || isBase, `.se-${block}--${v}: no rule, and not the default of .se-${block}`);
    }
  }
});

test('inline mode has a rule for every badge and callout variant', () => {
  const selectors = new Set(inlineRules(DEFAULT_THEME).map(([s]) => s));
  for (const v of enums.BADGE_VARIANTS) assert.ok(selectors.has(`.se-badge--${v}`), `.se-badge--${v}`);
  for (const v of enums.CALLOUT_VARIANTS) assert.ok(selectors.has(`.se-callout--${v}`), `.se-callout--${v}`);
});
