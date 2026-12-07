import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readBack, readBackViaSetHtml } from './helpers.js';
import { FIXTURES, sampleHtml } from './fixtures.js';
import { createEditor } from '../src/index.js';

for (const [name, html] of Object.entries(FIXTURES)) {
  test(`${name}: classes mode gives the fixture back, twice`, () => {
    const first = readBack(html);
    assert.equal(first, html);
    assert.equal(readBack(first), first);
  });

  test(`${name}: setHtml gives the fixture back`, () => {
    assert.equal(readBackViaSetHtml(html), html);
    assert.equal(readBackViaSetHtml(html, { outputMode: 'inline' }), readBack(html, { outputMode: 'inline' }));
  });

  test(`${name}: inline mode loads back to the same document`, () => {
    const inline = readBack(html, { outputMode: 'inline' });
    assert.match(inline, /style="/);
    assert.equal(readBack(inline), html);
    assert.equal(readBack(inline, { outputMode: 'inline' }), inline);
  });
}

test('sample document: the C# raw string is found', () => {
  const html = sampleHtml();
  assert.match(html, /^<h2>/);
  assert.match(html, /<\/p>$/);
});

test('sample document: classes mode is stable', () => {
  const first = readBack(sampleHtml());
  assert.ok(first.length > 1000);
  assert.equal(readBack(first), first);
  assert.equal(readBackViaSetHtml(first), first);
});

test('sample document: inline mode loads back to the same document', () => {
  const classes = readBack(sampleHtml());
  const inline = readBack(sampleHtml(), { outputMode: 'inline' });
  assert.equal(readBack(inline), classes);
  assert.equal(readBack(inline, { outputMode: 'inline' }), inline);
});

test('empty paragraphs at the end are not saved, empty paragraphs in the middle are', () => {
  const html = '<p>One</p><p></p><p>Two</p><p></p><p></p>';
  for (const load of [readBack, readBackViaSetHtml]) {
    assert.equal(load(html), '<p>One</p><p></p><p>Two</p>');
    const inline = load(html, { outputMode: 'inline' });
    assert.match(inline, /Two<\/p>$/);
    assert.equal((inline.match(/<p[ >]/g) ?? []).length, 3);
  }
  assert.equal(readBack('<p></p><p></p>'), '');
});

test('an empty editor saves an empty string', () => {
  for (const load of [readBack, readBackViaSetHtml]) {
    for (const html of ['', '<p></p>', '<p></p><p></p>', '<h2></h2>', '<h2></h2><p></p>', '<h3></h3><p></p><p></p>']) {
      assert.equal(load(html), '', JSON.stringify(html));
      assert.equal(load(html, { outputMode: 'inline' }), '', JSON.stringify(html));
    }
  }
});

test('a media block inserted from the dialog into an empty editor is saved before any text is typed', () => {
  let ctx = null;
  const capture = (type, attrs, c) => {
    ctx = c;
    return true;
  };
  const editor = createEditor(document.createElement('div'), { html: '', toolbar: false, onOpenDialog: capture });
  try {
    assert.equal(editor.openDialog('media'), true);
    assert.equal(ctx.apply({ src: '/img/a.png', alt: 'A', side: 'left', size: 'md' }), true);
    assert.equal(editor.getHtml(), FIXTURES.mediaEmptyBody);
  } finally {
    editor.destroy();
  }
});

test('an empty heading after text is kept', () => {
  for (const load of [readBack, readBackViaSetHtml]) {
    assert.equal(load('<p>x</p><h3></h3>'), '<p>x</p><h3></h3>');
    assert.equal(readBack(load('<p>x</p><h3></h3>', { outputMode: 'inline' })), '<p>x</p><h3></h3>');
  }
});
