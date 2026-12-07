import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { contentPolicy, isAllowedClass } from '../src/policy.js';
import { safeUrl, safeLinkUrl } from '../src/util.js';
import { inlineRules } from '../src/inline.js';
import { DEFAULT_THEME } from '../src/theme.js';
import { readBack, fragment } from './helpers.js';
import { FIXTURES, sampleHtml } from './fixtures.js';

// The allow-list comes from spec/content-policy.json (the C# sets are generated from it; dotnet-gen.test.js checks them).
const json = JSON.parse(readFileSync(new URL('../spec/content-policy.json', import.meta.url), 'utf8'));
const policy = {
  tags: new Set(contentPolicy.tags),
  attributes: new Set(contentPolicy.attributes),
  css: new Set(contentPolicy.cssProperties),
};

/** Property names of a CSS declaration list ("a: 1; b: 2"). */
const cssProperties = (css) =>
  css
    .split(';')
    .map((d) => d.slice(0, d.indexOf(':')).trim().toLowerCase())
    .filter(Boolean);

/** Every way the output breaks the policy, as readable strings. */
function violations(html) {
  const found = [];
  for (const el of fragment(html).querySelectorAll('*')) {
    const tag = el.tagName.toLowerCase();
    if (!policy.tags.has(tag)) found.push(`tag <${tag}>`);
    for (const { name, value } of el.attributes) {
      if (!policy.attributes.has(name)) found.push(`attribute ${name} on <${tag}>`);
      if (name === 'class') for (const c of value.split(/\s+/).filter(Boolean)) if (!isAllowedClass(c)) found.push(`class ${c}`);
      if (name === 'style') for (const p of cssProperties(value)) if (!policy.css.has(p)) found.push(`css ${p} on <${tag}>`);
    }
    if (tag === 'img' && safeUrl(el.getAttribute('src')) !== el.getAttribute('src')) found.push(`img src ${el.getAttribute('src')}`);
    if (tag === 'a' && safeLinkUrl(el.getAttribute('href')) !== el.getAttribute('href')) found.push(`a href ${el.getAttribute('href')}`);
  }
  return found;
}

test('contentPolicy is the JSON allow-list, frozen', () => {
  const { $comment, ...lists } = json;
  assert.ok($comment);
  assert.deepEqual({ ...contentPolicy }, lists);
  assert.ok(Object.isFrozen(contentPolicy));
  for (const key of ['tags', 'attributes', 'schemes', 'cssProperties']) assert.ok(Object.isFrozen(contentPolicy[key]), key);
  assert.equal(contentPolicy.classPrefix, 'se-');
  for (const t of ['p', 'img', 'table']) assert.ok(policy.tags.has(t));
  for (const a of ['class', 'src', 'href']) assert.ok(policy.attributes.has(a));
  for (const p of ['margin', 'display']) assert.ok(policy.css.has(p));
});

test('isAllowedClass: se-* with something after the prefix', () => {
  assert.equal(isAllowedClass('se-x'), true);
  assert.equal(isAllowedClass('se-'), false);
  assert.equal(isAllowedClass('x'), false);
  assert.equal(isAllowedClass(42), false);
});

const documents = { ...FIXTURES, sample: sampleHtml() };
for (const mode of ['classes', 'inline']) {
  for (const [name, html] of Object.entries(documents)) {
    test(`${name} (${mode}): output uses only what SmoothContentPolicy allows`, () => {
      const out = readBack(html, { outputMode: mode });
      assert.ok(out.length > 0);
      assert.deepEqual(violations(out), []);
    });
  }
}

test('inlineRules(DEFAULT_THEME) writes only allowed CSS properties', () => {
  const missing = new Set();
  for (const [, css] of inlineRules(DEFAULT_THEME)) for (const p of cssProperties(css)) if (!policy.css.has(p)) missing.add(p);
  assert.deepEqual([...missing], []);
});
