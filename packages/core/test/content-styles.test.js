// Content stylesheet rules for the column-layout table (class mode), their inline-mode twins and the editor chrome
// that goes with them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inlineRules } from '../src/inline.js';
import { DEFAULT_THEME } from '../src/theme.js';

const read = (name) => readFileSync(new URL(`../styles/${name}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** The rules of a stylesheet, in order: { media (the @media prelude or null), selectors, body }. */
function parse(css) {
  const rules = [];
  const walk = (text, media) => {
    let pos = 0;
    for (;;) {
      const open = text.indexOf('{', pos);
      if (open < 0) return;
      const prelude = text.slice(pos, open).trim().replace(/\s+/g, ' ');
      let depth = 1;
      let end = open + 1;
      for (; depth && end < text.length; end++) {
        if (text[end] === '{') depth++;
        else if (text[end] === '}') depth--;
      }
      const body = text.slice(open + 1, end - 1);
      if (prelude.startsWith('@media')) walk(body, prelude);
      else rules.push({ media, selectors: prelude.split(',').map((s) => s.trim()), body });
      pos = end;
    }
  };
  walk(css, null);
  return rules;
}

/** property → value of a declaration block. */
const declarations = (body) =>
  Object.fromEntries(
    body
      .split(';')
      .map((d) => d.trim())
      .filter(Boolean)
      .map((d) => [d.slice(0, d.indexOf(':')).trim(), d.slice(d.indexOf(':') + 1).trim()]),
  );

const content = parse(read('smooth-content.css'));
const ROW = '.se-content .se-table--layout > tbody > tr';
const find = (selector, media = null) => content.filter((r) => r.media === media && r.selectors.includes(selector));

test('class mode: rows stack by default (mobile-first) and become equal columns from 601px', () => {
  const base = find(ROW);
  assert.equal(base.length, 1);
  const d = declarations(base[0].body);
  assert.equal(d.display, 'grid');
  assert.ok(!('grid-auto-flow' in d) && !('grid-template-columns' in d), 'one column below the breakpoint');
  const wide = find(ROW, '@media (min-width: 601px)');
  assert.equal(wide.length, 1);
  assert.deepEqual(declarations(wide[0].body), { 'grid-auto-flow': 'column', 'grid-auto-columns': 'minmax(0, 1fr)' });
});

test('class mode: layout selectors use child combinators only, so a nested table keeps its look', () => {
  const selectors = content.flatMap((r) => r.selectors).filter((s) => s.includes('.se-table--layout'));
  assert.ok(selectors.length >= 8);
  for (const s of selectors) {
    const tail = s.slice(s.indexOf('.se-table--layout') + '.se-table--layout'.length);
    assert.match(tail, /^(?: [>+] [^\s>+]+)*$/, s);
    if (/\b(?:td|th)\b/.test(s)) assert.ok(s.startsWith(`${ROW} > t`), s);
  }
});

test('class mode: the layout cell drops borders and padding; data tables keep their phone scroll', () => {
  const cell = find(`${ROW} > td`);
  assert.equal(cell.length, 1);
  assert.ok(cell[0].selectors.includes(`${ROW} > th`));
  const d = declarations(cell[0].body);
  assert.equal(d.border, '0');
  assert.equal(d.padding, '0');
  assert.equal(d.display, 'flex');
  assert.equal(d['min-width'], '0');

  const phone = find('.se-content .se-table', '@media (max-width: 600px)');
  assert.equal(phone.length, 1);
  assert.equal(declarations(phone[0].body)['overflow-x'], 'auto');
  // The layout table's own rule comes later, so it wins over the phone scroll at the same specificity.
  const table = content.findIndex((r) => r.selectors.includes('.se-content .se-table--layout'));
  assert.ok(table > content.indexOf(phone[0]));
  assert.equal(declarations(content[table].body)['overflow-x'], 'visible');
});

test('inline mode: the layout rules wrap by width and need no media query', () => {
  const rules = inlineRules(DEFAULT_THEME).filter(([selector]) => selector.includes('.se-table--layout'));
  assert.ok(rules.length >= 7);
  const row = rules.find(([selector]) => selector === '.se-table--layout > tbody > tr');
  assert.match(row[1], /grid-template-columns: repeat\(auto-fit, minmax\(min\(100%, 180px\), 1fr\)\);/);
  for (const [selector, css] of inlineRules(DEFAULT_THEME)) {
    assert.doesNotMatch(selector, /@media/);
    assert.doesNotMatch(css, /@media/);
  }
  for (const [selector] of rules) {
    for (const part of selector.split(',')) {
      const tail = part.trim().slice('.se-table--layout'.length);
      assert.match(tail, /^(?: [>+] [^\s>+]+)*$/, part);
    }
  }
});

test('editor chrome: layout cells show a dashed edge while editable only', () => {
  const chrome = parse(read('smooth-editor.css'));
  const outline = chrome.find((r) => r.selectors.includes('.se-editor__surface[contenteditable="true"] .se-table--layout > tbody > tr > td'));
  assert.ok(outline);
  assert.ok(outline.selectors.includes('.se-editor__surface[contenteditable="true"] .se-table--layout > tbody > tr > th'));
  assert.match(declarations(outline.body).outline, /^1px dashed var\(--se-ui-border\)$/);
});

test('editor chrome: the dialog checkbox row (.se-check)', () => {
  const check = parse(read('smooth-editor.css')).find((r) => r.selectors.length === 1 && r.selectors[0] === '.se-check');
  assert.ok(check);
  assert.deepEqual(declarations(check.body), { display: 'inline-flex', 'align-items': 'center', gap: '6px', cursor: 'pointer' });
});
