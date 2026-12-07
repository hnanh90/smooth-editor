import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validate } from '../src/ui/dialogs/validate.js';

const keys = (errors) => errors.map((e) => (e.arg === undefined ? e.key : `${e.key} ${e.arg}`));

test('link: blank is fine (it removes the link); the link rule applies otherwise', () => {
  assert.deepEqual(validate('link', { href: '' }), []);
  assert.deepEqual(validate('link', { href: '   ' }), []);
  assert.deepEqual(keys(validate('link', { href: 'javascript:alert(1)' })), ['errorLinkUrl']);
  assert.deepEqual(keys(validate('link', { href: '//evil.example' })), ['errorLinkUrl']);
  for (const href of ['mailto:a@b.example', 'tel:+84123', '/x', 'https://example.com/']) {
    assert.deepEqual(validate('link', { href }), [], href);
  }
});

test('badge: blank text is an error only when inserting; whitespace counts as blank', () => {
  assert.deepEqual(keys(validate('badge', { text: '' })), ['errorBadgeText']);
  assert.deepEqual(keys(validate('badge', { text: '  ' }, { isEdit: false })), ['errorBadgeText']);
  assert.deepEqual(validate('badge', { text: '' }, { isEdit: true }), []);
  assert.deepEqual(validate('badge', { text: 'Done' }), []);
});

test('media: no image, then a bad URL, then a missing alt text (one error at most)', () => {
  assert.deepEqual(keys(validate('media', { src: ' ', alt: '' })), ['errorNoImages']);
  assert.deepEqual(keys(validate('media', { src: '//evil', alt: '' })), ['errorImageUrl 1']);
  assert.deepEqual(keys(validate('media', { src: 'javascript:x', alt: 'A' })), ['errorImageUrl 1']);
  assert.deepEqual(keys(validate('media', { src: '/a.png', alt: ' ' })), ['errorAltText 1']);
  assert.deepEqual(keys(validate('media', { src: '/a.png', alt: '' }, { requireAltText: true })), ['errorAltText 1']);
  assert.deepEqual(validate('media', { src: '/a.png', alt: '' }, { requireAltText: false }), []);
  assert.deepEqual(validate('media', { src: '/a.png', alt: 'A' }), []);
});

for (const type of ['imageGrid', 'slider']) {
  test(`${type}: at least one image; rows numbered as shown, blank rows included`, () => {
    assert.deepEqual(keys(validate(type, { items: [] })), ['errorNoImages']);
    assert.deepEqual(keys(validate(type, { items: [{ src: '', alt: '' }, { src: '  ', alt: 'x' }] })), ['errorNoImages']);
    const rows = [
      { src: '', alt: '' },
      { src: 'javascript:x', alt: 'A' },
      { src: '/ok.png', alt: '' },
    ];
    assert.deepEqual(keys(validate(type, { items: rows })), ['errorImageUrl 2', 'errorAltText 3']);
    assert.deepEqual(keys(validate(type, { items: rows }, { requireAltText: false })), ['errorImageUrl 2']);
    const many = [
      { src: '/a.png', alt: '' },
      { src: '//x', alt: '' },
      { src: '/c.png', alt: 'C' },
      { src: '/d.png', alt: '' },
    ];
    assert.deepEqual(keys(validate(type, { items: many })), ['errorAltText 1', 'errorImageUrl 2', 'errorAltText 4']);
    assert.deepEqual(validate(type, { items: [{ src: '/a.png', alt: 'A' }] }), []);
  });
}

test('unknown types and missing state give no errors', () => {
  assert.deepEqual(validate('bogus', {}), []);
  assert.deepEqual(validate('link', null), []);
});
