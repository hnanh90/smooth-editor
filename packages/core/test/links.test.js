import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readBack, readBackViaSetHtml, readBackViaPaste } from './helpers.js';

const link = (href) => `<p>Go <a href="${href}">there</a> now</p>`;
const kept = (href) => `<p>Go <a rel="noopener noreferrer" href="${href}">there</a> now</p>`;
const loaders = { 'initial HTML': readBack, setHtml: readBackViaSetHtml, paste: readBackViaPaste };

const UNSAFE = [
  'javascript:alert(1)',
  'JavaScript:alert(1)',
  'JaVaScRiPt:alert(1)',
  'javascript:1/alert(1)',
  'javascript:1?alert(1):0',
  'data:1',
  'vbscript:1',
  '/\\evil.example/a',
  '//evil.example/a',
  'ftp://example.com/file',
  'data:text/html,hi',
  'example.com',
  'about',
  'https://good.example@evil.example/',
];
const SAFE = ['https://example.com/a?b=1#c', 'http://example.com', 'mailto:a@b.example', 'tel:+84123456', '/path/page'];

for (const [how, load] of Object.entries(loaders)) {
  test(`${how}: unsafe hrefs are dropped and the text stays`, () => {
    for (const href of UNSAFE) assert.equal(load(link(href)), '<p>Go there now</p>', href);
  });

  test(`${how}: an uppercase HREF attribute is checked too`, () => {
    for (const href of ['javascript:1/alert(1)', 'JaVaScRiPt:alert(1)', 'data:1', 'vbscript:1']) {
      assert.equal(load(`<p>Go <A HREF="${href}">there</A> now</p>`), '<p>Go there now</p>', href);
    }
    assert.equal(load('<p>Go <A HREF="https://example.com/">there</A> now</p>'), kept('https://example.com/'));
  });

  test(`${how}: safe hrefs survive`, () => {
    for (const href of SAFE) assert.equal(load(link(href)), kept(href), href);
  });

  test(`${how}: hrefs are trimmed`, () => {
    assert.equal(load(link('  https://example.com/  ')), kept('https://example.com/'));
  });

  test(`${how}: links keep only href and always get rel="noopener noreferrer"`, () => {
    const html =
      '<p>Go <a class="evil" target="_blank" rel="opener" title="t" id="x" href="https://example.com/">there</a> now</p>';
    assert.equal(load(html), kept('https://example.com/'));
    assert.equal(load('<p>Go <a TARGET="_top" REL="opener" CLASS="x" HREF="/a">there</a> now</p>'), kept('/a'));
  });
}
