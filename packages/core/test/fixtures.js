// Canonical class-mode HTML for every block: loading one and reading it back must give it back unchanged.
import { readFileSync } from 'node:fs';
import { repo } from './paths.js';

export const FIXTURES = {
  text:
    '<h2>Title</h2><h3>Sub</h3><h4>Small</h4>' +
    '<p>Plain <strong>bold</strong> <em>italic</em> <u>under</u> <s>strike</s> <code>code</code> ' +
    '<a rel="noopener noreferrer" href="https://example.com/a?b=1">link</a> ' +
    '<a rel="noopener noreferrer" href="mailto:a@b.example">mail</a> ' +
    '<a rel="noopener noreferrer" href="tel:+84123456">tel</a> ' +
    '<a rel="noopener noreferrer" href="/about">path</a><br>next line</p>' +
    '<ul><li><p>one</p></li><li><p>two</p><ol><li><p>nested</p></li></ol></li></ul>' +
    '<blockquote><p>quote</p></blockquote><hr><pre><code>let x = 1;</code></pre>',
  badge:
    '<p>Status <span class="se-badge se-badge--success" data-variant="success">Done</span> and ' +
    '<span class="se-badge se-badge--neutral" data-variant="neutral">Draft</span></p>',
  callout:
    '<aside class="se-callout se-callout--warning" data-variant="warning"><p><strong>Note:</strong> first.</p><p>second</p></aside>',
  steps:
    '<ol class="se-steps">' +
    '<li class="se-step"><div class="se-step__title">One</div><p>First.</p></li>' +
    '<li class="se-step"><div class="se-step__title">Two</div><p>Second.</p></li></ol>',
  imageGrid:
    '<div class="se-image-grid se-image-grid--cols-2" data-columns="2">' +
    '<figure class="se-figure"><img src="/img/a.png" alt="A" loading="lazy"><figcaption class="se-figure__caption">Cap A</figcaption></figure>' +
    '<figure class="se-figure"><img src="https://cdn.example.com/b.png" alt="B" loading="lazy"></figure></div>',
  imageGridSingleCenter:
    '<div class="se-image-grid se-image-grid--cols-1 se-image-grid--w-50 se-image-grid--align-center" data-columns="1">' +
    '<figure class="se-figure"><img src="/img/a.png" alt="A" loading="lazy"></figure></div>',
  imageGridSingleRight:
    '<div class="se-image-grid se-image-grid--cols-1 se-image-grid--w-75 se-image-grid--align-right" data-columns="1">' +
    '<figure class="se-figure"><img src="/img/a.png" alt="A" loading="lazy"></figure></div>',
  slider:
    '<div class="se-slider" data-ratio="4/3" data-autoplay="5000"><div class="se-slider__track">' +
    '<figure class="se-slide"><img src="/img/1.png" alt="One" loading="lazy"><figcaption class="se-figure__caption">First</figcaption></figure>' +
    '<figure class="se-slide"><img src="/img/2.png" alt="Two" loading="lazy"></figure></div></div>',
  sliderNoAutoplay:
    '<div class="se-slider" data-ratio="16/9"><div class="se-slider__track">' +
    '<figure class="se-slide"><img src="/img/1.png" alt="One" loading="lazy"></figure></div></div>',
  mediaLeftSmall:
    '<div class="se-media se-media--left se-media--sm"><figure class="se-media__image"><img src="/img/a.png" alt="A" loading="lazy"></figure>' +
    '<div class="se-media__body"><h3>Heading</h3><p>Text.</p><ul><li><p>item</p></li></ul></div></div>',
  mediaRightLarge:
    '<div class="se-media se-media--right se-media--lg"><figure class="se-media__image"><img src="https://cdn.example.com/b.png" alt="B" loading="lazy"></figure>' +
    '<div class="se-media__body"><p>Text.</p></div></div>',
  mediaMedium:
    '<div class="se-media se-media--left se-media--md"><figure class="se-media__image"><img src="/img/a.png" alt="" loading="lazy"></figure>' +
    '<div class="se-media__body"><p>Body only.</p></div></div>',
  // Text-free blocks: still saved (the editor's isEmpty ignores attributes such as the image).
  mediaEmptyBody:
    '<div class="se-media se-media--left se-media--md"><figure class="se-media__image"><img src="/img/a.png" alt="A" loading="lazy"></figure>' +
    '<div class="se-media__body"><h3></h3></div></div>',
  calloutEmpty: '<aside class="se-callout se-callout--info" data-variant="info"><p></p></aside>',
  stepsEmpty: '<ol class="se-steps"><li class="se-step"><div class="se-step__title"></div><p></p></li></ol>',
  // Media in media: each block keeps its own image (an outer block without one must not take the inner one's).
  mediaNestedInnerImage:
    '<div class="se-media se-media--left se-media--md"><div class="se-media__body"><p>Outer.</p>' +
    '<div class="se-media se-media--right se-media--sm"><figure class="se-media__image"><img src="/img/inner.png" alt="Inner" loading="lazy"></figure>' +
    '<div class="se-media__body"><p>Inner.</p></div></div></div></div>',
  mediaNestedBothImages:
    '<div class="se-media se-media--left se-media--lg"><figure class="se-media__image"><img src="/img/outer.png" alt="Outer" loading="lazy"></figure>' +
    '<div class="se-media__body"><p>Outer.</p>' +
    '<div class="se-media se-media--right se-media--sm"><figure class="se-media__image"><img src="/img/inner.png" alt="Inner" loading="lazy"></figure>' +
    '<div class="se-media__body"><p>Inner.</p></div></div></div></div>',
  table:
    '<table class="se-table" style="min-width: 50px;"><colgroup><col style="min-width: 25px;"><col style="min-width: 25px;"></colgroup>' +
    '<tbody><tr><th><p>Head</p></th><th><p>Head 2</p></th></tr><tr><td><p>Cell</p></td><td><p>Cell 2</p></td></tr></tbody></table>',
  tableSpans:
    '<table class="se-table" style="min-width: 50px;"><colgroup><col style="min-width: 25px;"><col style="min-width: 25px;"></colgroup>' +
    '<tbody><tr><th colspan="2"><p>Wide</p></th></tr><tr><td rowspan="2"><p>Tall</p></td><td><p>x</p></td></tr>' +
    '<tr><td><p>y</p></td></tr></tbody></table>',
  // Column layout, 1 row × 3 columns, no header: in each cell an image, a badge line under it, then a list.
  tableLayout:
    '<table class="se-table se-table--layout" style="min-width: 75px;"><colgroup><col style="min-width: 25px;"><col style="min-width: 25px;"><col style="min-width: 25px;"></colgroup>' +
    '<tbody><tr>' +
    layoutCell('/img/good.png', 'Good beans', 'success', 'Good', ['Clean fruit aroma', 'Bright acidity', 'No vinegar smell', 'Steady 18–25 °C']) +
    layoutCell('/img/bad.png', 'Faulty beans', 'danger', 'Faulty', ['Vinegar smell', 'Harsh bitterness', 'Mouldy smell', 'Too long, too hot']) +
    layoutCell('https://cdn.example.com/c.png', 'Other beans', 'neutral', 'Other', ['One', 'Two', 'Three', 'Four']) +
    '</tr></tbody></table>',
  tableLayoutHeader:
    '<table class="se-table se-table--layout" style="min-width: 50px;"><colgroup><col style="min-width: 25px;"><col style="min-width: 25px;"></colgroup>' +
    '<tbody><tr><th><p>Left</p></th><th><p>Right</p></th></tr><tr><td><p>One</p></td><td><p>Two</p></td></tr></tbody></table>',
  // A data table inside a layout cell keeps its own look (child combinators).
  tableLayoutNested:
    '<table class="se-table se-table--layout" style="min-width: 50px;"><colgroup><col style="min-width: 25px;"><col style="min-width: 25px;"></colgroup>' +
    '<tbody><tr><td><table class="se-table" style="min-width: 50px;"><colgroup><col style="min-width: 25px;"><col style="min-width: 25px;"></colgroup>' +
    '<tbody><tr><th><p>Head</p></th><th><p>Head 2</p></th></tr><tr><td><p>Cell</p></td><td><p>Cell 2</p></td></tr></tbody></table></td>' +
    '<td><p>Beside</p></td></tr></tbody></table>',
};

/** A layout-table cell: a one-column image grid, a badge on its own line, then a bullet list. */
function layoutCell(src, alt, variant, label, items) {
  return (
    `<td><div class="se-image-grid se-image-grid--cols-1" data-columns="1"><figure class="se-figure"><img src="${src}" alt="${alt}" loading="lazy"></figure></div>` +
    `<p><span class="se-badge se-badge--${variant}" data-variant="${variant}">${label}</span></p>` +
    `<ul>${items.map((t) => `<li><p>${t}</p></li>`).join('')}</ul></td>`
  );
}

/**
 * The demo document: the C# raw string literal `Html = """ ... """` in SampleContent.cs.
 * Like C#, removes the closing delimiter's indentation from every line.
 */
export function sampleHtml() {
  const cs = readFileSync(new URL('samples/SmoothEditor.Demo/Components/SampleContent.cs', repo), 'utf8');
  const m = cs.match(/Html\s*=\s*"""\r?\n([\s\S]*?)\r?\n([ \t]*)"""/);
  if (!m) throw new Error('SampleContent.cs: could not find the Html raw string literal');
  const indent = m[2];
  return m[1]
    .split(/\r?\n/)
    .map((line) => (line.startsWith(indent) ? line.slice(indent.length) : line.trimStart()))
    .join('\n');
}
