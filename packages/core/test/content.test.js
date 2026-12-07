// The public-page slider script (src/content.js): labels per language, idempotence, and import safety.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { enhanceSliders, contentLocales } from '../src/content.js';
import { formatLabel } from '../src/format.js';

const slider = (count) =>
  `<div class="se-slider" data-ratio="16/9"><div class="se-slider__track">${'<figure class="se-slide"><img src="/a.png" alt="A"></figure>'.repeat(count)}</div></div>`;

/** Puts html into a fresh element on the page, runs fn(el), then removes it. */
function withPage(html, fn) {
  const el = document.createElement('div');
  el.innerHTML = html;
  document.body.append(el);
  try {
    fn(el);
  } finally {
    el.remove();
  }
}

/** The accessible labels a slider got: [roledescription, prev, next, dots...]. */
function labelsOf(s) {
  return [
    s.getAttribute('aria-roledescription'),
    s.querySelector('.se-slider__nav--prev')?.getAttribute('aria-label'),
    s.querySelector('.se-slider__nav--next')?.getAttribute('aria-label'),
    ...[...s.querySelectorAll('.se-slider__dot')].map((d) => d.getAttribute('aria-label')),
  ];
}

const expected = (L, n) => [L.sliderRole, L.slidePrevious, L.slideNext, ...Array.from({ length: n }, (_, i) => formatLabel(L.slideNumber, i + 1))];

test('importing src/content.js touches no DOM (no jsdom in the child process)', () => {
  const url = new URL('../src/content.js', import.meta.url).href;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', `await import(${JSON.stringify(url)});`], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
});

test('a slider with 3 slides gets a region role and English labels by default', () => {
  withPage(slider(3), (el) => {
    enhanceSliders(el);
    const s = el.querySelector('.se-slider');
    assert.equal(s.getAttribute('role'), 'region');
    assert.deepEqual(labelsOf(s), expected(contentLocales.en, 3));
    assert.deepEqual(labelsOf(s), ['carousel', 'Previous slide', 'Next slide', 'Slide 1', 'Slide 2', 'Slide 3']);
  });
});

test('the nearest lang attribute picks Vietnamese for vi and vi-*', () => {
  withPage(`<div lang="vi-VN">${slider(2)}</div><div lang="VI"><div>${slider(2)}</div></div><div lang="en">${slider(2)}</div>`, (el) => {
    enhanceSliders(el);
    const [a, b, c] = el.querySelectorAll('.se-slider');
    assert.deepEqual(labelsOf(a), expected(contentLocales.vi, 2));
    assert.deepEqual(labelsOf(b), expected(contentLocales.vi, 2));
    assert.deepEqual(labelsOf(c), expected(contentLocales.en, 2));
  });
});

test("the labels option: 'vi', and a partial object merged over English", () => {
  withPage(`<div lang="en">${slider(2)}</div>`, (el) => {
    enhanceSliders(el, { labels: 'vi' });
    assert.deepEqual(labelsOf(el.querySelector('.se-slider')), expected(contentLocales.vi, 2));
  });
  withPage(`<div lang="vi">${slider(2)}</div>`, (el) => {
    enhanceSliders(el, { labels: { slideNext: 'Forward', slideNumber: 'Photo {0}', bogus: 'x', slidePrevious: 3 } });
    assert.deepEqual(labelsOf(el.querySelector('.se-slider')), ['carousel', 'Previous slide', 'Forward', 'Photo 1', 'Photo 2']);
  });
});

test('a second call adds no second set of controls', () => {
  withPage(slider(3), (el) => {
    enhanceSliders(el);
    enhanceSliders(el);
    enhanceSliders(el.querySelector('.se-slider'));
    assert.equal(el.querySelectorAll('.se-slider__nav').length, 2);
    assert.equal(el.querySelectorAll('.se-slider__dots').length, 1);
  });
});

test('a slider with one slide and a slider inside the editor are left alone', () => {
  withPage(`${slider(1)}<div class="se-editor">${slider(3)}</div>`, (el) => {
    enhanceSliders(el);
    for (const s of el.querySelectorAll('.se-slider')) {
      assert.equal(s.hasAttribute('role'), false);
      assert.equal(s.querySelector('.se-slider__nav'), null);
    }
  });
});

test('enhanceSliders() defaults to the whole document', () => {
  withPage(slider(2), (el) => {
    enhanceSliders();
    assert.equal(el.querySelectorAll('.se-slider__dot').length, 2);
  });
});
