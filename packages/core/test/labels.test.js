import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { locales, resolveLabels, formatLabel, variantLabel } from '../src/labels.js';
import { VARIANTS } from '../src/enums.js';

// The locale JSON files are the single source of the UI texts. SmoothEditorLabels (C#) is generated from them;
// dotnet-gen.test.js checks the generated file is up to date.
const read = (file) => JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8'));
const en = read('../locales/en.json');
const vi = read('../locales/vi.json');

/** The placeholders of a label: every brace must be part of {0}, {{ or }}. Returns the {0} count, or null for a stray brace. */
function placeholders(label) {
  let count = 0;
  for (let i = 0; i < label.length; i++) {
    if (label.startsWith('{{', i) || label.startsWith('}}', i)) {
      i++;
    } else if (label.startsWith('{0}', i)) {
      count++;
      i += 2;
    } else if (label[i] === '{' || label[i] === '}') {
      return null;
    }
  }
  return count;
}

/** Same keys in the same order, string values, non-empty English, and matching {0} use. */
function checkPair(name, english, other) {
  assert.deepEqual(Object.keys(other), Object.keys(english), `${name}: same keys, same order`);
  for (const [key, value] of Object.entries(english)) {
    assert.equal(typeof value, 'string', `${name} en.${key}`);
    assert.ok(value.trim().length > 0, `${name} en.${key} is empty`);
    assert.equal(typeof other[key], 'string', `${name} ${key}`);
    const a = placeholders(value);
    const b = placeholders(other[key]);
    assert.notEqual(a, null, `${name} en.${key}: only {0}, {{ and }} are allowed`);
    assert.notEqual(b, null, `${name} ${key}: only {0}, {{ and }} are allowed`);
    assert.equal(a > 0, b > 0, `${name} ${key}: {0} in one language but not the other`);
  }
}

test('en.json and vi.json: same keys in the same order, strings, non-empty English, same placeholders', () => {
  assert.equal(Object.keys(en).length, 93);
  checkPair('locales', en, vi);
});

test('content/en.json and content/vi.json (smooth-content.js): the same checks', () => {
  const contentEn = read('../locales/content/en.json');
  assert.ok(Object.keys(contentEn).length > 0);
  checkPair('locales/content', contentEn, read('../locales/content/vi.json'));
});

test('the empty-block hints have {0} for the Edit label', () => {
  for (const labels of [en, vi]) {
    for (const key of ['imageGridEmpty', 'sliderEmpty']) assert.equal(placeholders(labels[key]), 1, key);
  }
});

test('placeholders: {0}, {{ and }} only', () => {
  assert.equal(placeholders('Image {0}'), 1);
  assert.equal(placeholders('{{0}} {0}'), 1);
  assert.equal(placeholders('none'), 0);
  assert.equal(placeholders('Image {1}'), null);
  assert.equal(placeholders('a } b'), null);
});

test('locales are the JSON files, frozen', () => {
  assert.deepEqual({ ...locales.en }, en);
  assert.deepEqual({ ...locales.vi }, vi);
  assert.ok(Object.isFrozen(locales) && Object.isFrozen(locales.en) && Object.isFrozen(locales.vi));
});

test('resolveLabels: codes', () => {
  assert.equal(resolveLabels(undefined), locales.en);
  assert.equal(resolveLabels('en'), locales.en);
  assert.equal(resolveLabels('vi'), locales.vi);
  assert.equal(resolveLabels('fr'), locales.en);
  assert.equal(resolveLabels(null), locales.en);
});

test('resolveLabels: a partial object is merged over English, other keys and values are dropped', () => {
  const labels = resolveLabels({ edit: 'Sửa', save: 42, bogus: 'x', toolbar: null, constructor: 'y' });
  assert.equal(labels.edit, 'Sửa');
  assert.equal(labels.save, en.save);
  assert.equal(labels.toolbar, en.toolbar);
  assert.ok(!('bogus' in labels));
  assert.ok(!Object.prototype.hasOwnProperty.call(labels, 'constructor'));
  assert.deepEqual(Object.keys(labels), Object.keys(en));
  assert.ok(Object.isFrozen(labels));
  assert.deepEqual(resolveLabels({ ...locales.vi, save: 'Ghi' }), { ...vi, save: 'Ghi' });
});

test('formatLabel: .NET-style {0}, a broken placeholder returns the label', () => {
  assert.equal(formatLabel('Image {0}: bad', 2), 'Image 2: bad');
  assert.equal(formatLabel('{0} and {0}', 'a'), 'a and a');
  assert.equal(formatLabel('{{0}} is {0}', 1), '{0} is 1');
  assert.equal(formatLabel('Image {1}', 2), 'Image {1}');
  assert.equal(formatLabel('Image {x}', 2), 'Image {x}');
  assert.equal(formatLabel('Image { 2', 2), 'Image { 2');
  assert.equal(formatLabel('Image } 2', 2), 'Image } 2');
  assert.equal(formatLabel('Image {0}', undefined), 'Image ');
  assert.equal(formatLabel('No placeholder', 1), 'No placeholder');
});

test('variantLabel gives every variant its label', () => {
  for (const [labels, source] of [[locales.en, en], [locales.vi, vi]]) {
    for (const v of VARIANTS) {
      const key = `variant${v[0].toUpperCase()}${v.slice(1)}`;
      assert.ok(key in source, key);
      assert.equal(variantLabel(labels, v), source[key]);
    }
  }
  assert.equal(variantLabel(locales.en, 'brand'), 'brand');
});
