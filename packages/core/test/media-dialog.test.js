import { test } from 'node:test';
import assert from 'node:assert/strict';
import { locales } from '../src/index.js';
import { formatLabel } from '../src/labels.js';
import { FIXTURES } from './fixtures.js';
import { backdrop, button, choose, errors, footer, positions, type, withEditor } from './dialog-helpers.js';

const en = locales.en;
const vi = locales.vi;

const parts = () => {
  const b = backdrop();
  const [side, size] = b.querySelectorAll('select');
  return {
    item: b.querySelector('.se-item'),
    thumb: b.querySelector('.se-item__thumb'),
    src: b.querySelector('input[type=url]'),
    alt: b.querySelector('.se-item__fields input[type=text]'),
    side,
    size,
    hint: b.querySelector('small.se-hint'),
  };
};
const options = (select) => [...select.options].map((o) => [o.value, o.textContent]);

test('structure and labels; the URL field is focused; insert footer, no hint', async () => {
  await withEditor({ html: '<p>x</p>' }, ({ toolbarButton }) => {
    toolbarButton('media').click();
    const b = backdrop();
    assert.equal(b.querySelector('.se-dialog__title').textContent, en.media);
    const { item, thumb, src, alt, side, size, hint } = parts();
    assert.equal(document.activeElement, src);
    assert.deepEqual([...item.children].map((c) => c.className), ['se-item__thumb', 'se-item__fields']);
    assert.equal(thumb.localName, 'div');
    assert.equal(src.getAttribute('placeholder'), en.imageUrl);
    assert.equal(src.getAttribute('aria-label'), en.imageUrl);
    assert.equal(alt.getAttribute('placeholder'), en.altText);
    assert.equal(alt.getAttribute('aria-label'), en.altText);
    const fields = [...b.querySelectorAll('.se-row > label.se-field > span')].map((s) => s.textContent);
    assert.deepEqual(fields, [en.imageSide, en.imageSize]);
    assert.equal(side.value, 'left');
    assert.equal(size.value, 'md');
    assert.equal(hint, null);
    assert.deepEqual(footer(), [
      ['span', 'se-spacer', ''],
      ['button', 'se-btn', en.cancel],
      ['button', 'se-btn se-btn--primary', en.insert],
    ]);
  });
});

test('side and size options in label order, in English and Vietnamese', async () => {
  for (const [code, l] of [['en', en], ['vi', vi]]) {
    await withEditor({ html: '<p>x</p>', labels: code }, ({ toolbarButton }) => {
      toolbarButton('media').click();
      const { side, size } = parts();
      assert.deepEqual(options(side), [['left', l.sideLeft], ['right', l.sideRight]]);
      assert.deepEqual(options(size), [['sm', l.sizeSmall], ['md', l.sizeMedium], ['lg', l.sizeLarge]]);
    });
  }
});

test('the thumbnail is an <img> only for a URL that passes safeUrl', async () => {
  await withEditor({ html: '<p>x</p>' }, ({ toolbarButton }) => {
    toolbarButton('media').click();
    type(parts().src, ' /img/a.png ');
    assert.equal(parts().thumb.localName, 'img');
    assert.equal(parts().thumb.getAttribute('src'), '/img/a.png');
    assert.equal(parts().thumb.getAttribute('alt'), '');
    type(parts().src, 'javascript:alert(1)');
    assert.equal(parts().thumb.localName, 'div');
    type(parts().src, '//evil.example/x.png');
    assert.equal(parts().thumb.localName, 'div');
  });
});

test('insert: the block is added and the cursor sits in its new heading', async () => {
  await withEditor({ html: '<p>x</p>' }, ({ editor, tt, toolbarButton }) => {
    tt.commands.setTextSelection(2);
    toolbarButton('media').click();
    type(parts().src, '/img/a.png');
    type(parts().alt, ' A ');
    choose(parts().side, 'right');
    choose(parts().size, 'lg');
    button(en.insert).click();
    assert.equal(backdrop(), null);
    assert.equal(
      editor.getHtml(),
      '<p>x</p><div class="se-media se-media--right se-media--lg"><figure class="se-media__image">' +
        '<img src="/img/a.png" alt="A" loading="lazy"></figure><div class="se-media__body"><h3></h3></div></div>',
    );
    const { $from } = tt.state.selection;
    assert.equal($from.parent.type.name, 'heading');
    assert.equal($from.node($from.depth - 1).type.name, 'media');
  });
});

test('edit through the Edit button and through the toolbar inside the block; the remove hint shows', async () => {
  await withEditor({ html: FIXTURES.mediaLeftSmall }, ({ editor, root, tt, toolbarButton }) => {
    root.querySelector('.se-node__edit').click();
    let p = parts();
    assert.equal(p.src.value, '/img/a.png');
    assert.equal(p.alt.value, 'A');
    assert.equal(p.side.value, 'left');
    assert.equal(p.size.value, 'sm');
    assert.equal(p.thumb.localName, 'img');
    assert.equal(p.hint.textContent, en.mediaRemoveHint);
    assert.deepEqual(footer()[0], ['button', 'se-btn se-btn--danger', en.remove]);
    assert.ok(button(en.save));
    choose(p.size, 'md');
    button(en.save).click();
    assert.equal(editor.getHtml(), FIXTURES.mediaLeftSmall.replace('se-media--sm', 'se-media--md'));

    // The cursor in the block's text: the toolbar button edits this block.
    tt.commands.setTextSelection(4);
    toolbarButton('media').click();
    p = parts();
    assert.equal(p.size.value, 'md');
    type(p.alt, 'Changed');
    button(en.save).click();
    assert.match(editor.getHtml(), /alt="Changed"/);
    assert.equal(positions(tt, 'media').length, 1);
  });
});

test('Remove deletes the image and its text', async () => {
  await withEditor({ html: '<p>before</p>' + FIXTURES.mediaRightLarge }, ({ editor, root }) => {
    root.querySelector('.se-node__edit').click();
    button(en.remove).click();
    assert.equal(backdrop(), null);
    assert.equal(editor.getHtml(), '<p>before</p>');
  });
});

test('errors: no image, a bad URL, a missing alt text; requireAltText is read when saving', async () => {
  await withEditor({ html: '<p>x</p>' }, ({ editor, toolbarButton }) => {
    toolbarButton('media').click();
    button(en.insert).click();
    assert.deepEqual(errors(), [en.errorNoImages]);
    type(parts().src, '//evil.example/a.png');
    button(en.insert).click();
    assert.deepEqual(errors(), [formatLabel(en.errorImageUrl, 1)]);
    type(parts().src, '/a.png');
    button(en.insert).click();
    assert.deepEqual(errors(), [formatLabel(en.errorAltText, 1)]);
    editor.setOptions({ labels: 'vi' });
    assert.deepEqual(errors(), [formatLabel(vi.errorAltText, 1)]);
    editor.setOptions({ requireAltText: false });
    button(vi.insert).click();
    assert.equal(backdrop(), null);
    assert.match(editor.getHtml(), /<img src="\/a.png" alt="" loading="lazy">/);
  });
  await withEditor({ html: '<p>x</p>', requireAltText: false }, ({ editor, toolbarButton }) => {
    toolbarButton('media').click();
    type(parts().src, '/b.png');
    button(en.insert).click();
    assert.match(editor.getHtml(), /src="\/b.png"/);
  });
});

test('relabel keeps the values and the focus; hostile input stays text', async () => {
  await withEditor({ html: '<p>x</p>' }, ({ editor, toolbarButton }) => {
    toolbarButton('media').click();
    type(parts().src, '"><img src=x onerror=alert(1)>');
    type(parts().alt, '<b>alt</b>');
    parts().alt.focus();
    editor.setOptions({ labels: 'vi' });
    const p = parts();
    assert.equal(document.activeElement, p.alt);
    assert.equal(p.src.value, '"><img src=x onerror=alert(1)>');
    assert.equal(p.alt.value, '<b>alt</b>');
    assert.equal(p.src.getAttribute('placeholder'), vi.imageUrl);
    assert.deepEqual(options(p.side), [['left', vi.sideLeft], ['right', vi.sideRight]]);
    assert.equal(backdrop().querySelectorAll('img').length, 0);
  });
});
