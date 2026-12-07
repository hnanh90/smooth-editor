import { test } from 'node:test';
import assert from 'node:assert/strict';
import { locales } from '../src/index.js';
import { BADGE_VARIANTS } from '../src/enums.js';
import { variantLabel } from '../src/labels.js';
import { FIXTURES } from './fixtures.js';
import { backdrop, button, doubleClick, errors, footer, positions, type, withEditor } from './dialog-helpers.js';

const en = locales.en;
const vi = locales.vi;

const parts = () => {
  const b = backdrop();
  return {
    text: b.querySelector('input[type=text]'),
    group: b.querySelector('.se-variants'),
    radios: [...b.querySelectorAll('input[type=radio]')],
    previews: [...b.querySelectorAll('.se-variants .se-badge')].map((s) => s.textContent),
  };
};

test('structure and labels; the text field is focused; insert footer', async () => {
  await withEditor({ html: '<p>Status</p>' }, ({ toolbarButton }) => {
    toolbarButton('badge').click();
    const b = backdrop();
    assert.equal(b.querySelector('.se-dialog__title').textContent, en.badge);
    const { text, group, radios, previews } = parts();
    assert.equal(document.activeElement, text);
    assert.equal(text.getAttribute('maxlength'), '60');
    assert.equal(text.value, '');
    assert.equal(text.closest('label.se-field').querySelector('span').textContent, en.badgeText);
    assert.equal(group.className, 'se-variants se-content');
    assert.equal(group.getAttribute('role'), 'radiogroup');
    assert.equal(group.getAttribute('aria-label'), en.color);
    assert.equal(group.closest('div.se-field').querySelector(':scope > span').textContent, en.color);
    assert.deepEqual(radios.map((r) => r.value), [...BADGE_VARIANTS]);
    assert.ok(radios.every((r) => r.name === radios[0].name && r.name.endsWith('-variant')));
    assert.deepEqual(radios.filter((r) => r.checked).map((r) => r.value), ['success']);
    assert.deepEqual(previews, BADGE_VARIANTS.map((v) => variantLabel(en, v)));
    const classes = [...b.querySelectorAll('.se-variants .se-badge')].map((s) => s.className);
    assert.deepEqual(classes, BADGE_VARIANTS.map((v) => `se-badge se-badge--${v}`));
    assert.deepEqual(footer(), [
      ['span', 'se-spacer', ''],
      ['button', 'se-btn', en.cancel],
      ['button', 'se-btn se-btn--primary', en.insert],
    ]);
  });
});

test('the preview shows the typed text (trimmed), or the variant names while blank', async () => {
  await withEditor({ html: '<p>x</p>' }, ({ toolbarButton }) => {
    toolbarButton('badge').click();
    type(parts().text, '  New  ');
    assert.deepEqual(parts().previews, BADGE_VARIANTS.map(() => 'New'));
    type(parts().text, '   ');
    assert.deepEqual(parts().previews, BADGE_VARIANTS.map((v) => variantLabel(en, v)));
  });
});

test('insert with the default variant, and with a picked one', async () => {
  await withEditor({ html: '<p>Status:</p>' }, ({ editor, tt, toolbarButton }) => {
    tt.commands.setTextSelection(8);
    toolbarButton('badge').click();
    type(parts().text, ' Done ');
    button(en.insert).click();
    assert.equal(backdrop(), null);
    assert.equal(editor.getHtml(), '<p>Status:<span class="se-badge se-badge--success" data-variant="success">Done</span></p>');

    tt.commands.setTextSelection(1);
    toolbarButton('badge').click();
    type(parts().text, 'Hot');
    parts().radios.find((r) => r.value === 'danger').click();
    button(en.insert).click();
    assert.match(editor.getHtml(), /^<p><span class="se-badge se-badge--danger" data-variant="danger">Hot<\/span>Status:/);
  });
});

test('insert with blank text shows the error and inserts nothing', async () => {
  await withEditor({ html: '<p>x</p>' }, ({ editor, toolbarButton }) => {
    toolbarButton('badge').click();
    type(parts().text, '  ');
    button(en.insert).click();
    assert.deepEqual(errors(), [en.errorBadgeText]);
    assert.equal(editor.getHtml(), '<p>x</p>');
    // Relabeling translates the error and keeps the value.
    editor.setOptions({ labels: 'vi' });
    assert.deepEqual(errors(), [vi.errorBadgeText]);
    assert.equal(parts().text.value, '  ');
  });
});

test('edit: double-click opens it with the values; Save without changes keeps the HTML', async () => {
  await withEditor({ html: FIXTURES.badge }, ({ editor, tt }) => {
    const [, second] = positions(tt, 'badge');
    assert.equal(doubleClick(tt, second), true);
    const { text, radios } = parts();
    assert.equal(text.value, 'Draft');
    assert.deepEqual(radios.filter((r) => r.checked).map((r) => r.value), ['neutral']);
    assert.deepEqual(parts().previews, BADGE_VARIANTS.map(() => 'Draft'));
    assert.deepEqual(footer(), [
      ['button', 'se-btn se-btn--danger', en.remove],
      ['span', 'se-spacer', ''],
      ['button', 'se-btn', en.cancel],
      ['button', 'se-btn se-btn--primary', en.save],
    ]);
    button(en.save).click();
    assert.equal(backdrop(), null);
    assert.equal(editor.getHtml(), FIXTURES.badge);
  });
});

test('edit: changing the text and variant updates the badge; blank text deletes it', async () => {
  await withEditor({ html: FIXTURES.badge }, ({ editor, tt, toolbarButton }) => {
    const [first] = positions(tt, 'badge');
    tt.commands.setNodeSelection(first);
    toolbarButton('badge').click();
    type(parts().text, 'Shipped');
    parts().radios.find((r) => r.value === 'info').click();
    button(en.save).click();
    assert.match(editor.getHtml(), /<span class="se-badge se-badge--info" data-variant="info">Shipped<\/span>/);

    tt.commands.setNodeSelection(positions(tt, 'badge')[0]);
    toolbarButton('badge').click();
    type(parts().text, ' ');
    button(en.save).click();
    assert.equal(backdrop(), null);
    assert.equal(positions(tt, 'badge').length, 1);
    assert.doesNotMatch(editor.getHtml(), /Shipped/);
  });
});

test('Remove deletes the badge being edited', async () => {
  await withEditor({ html: FIXTURES.badge }, ({ editor, tt }) => {
    doubleClick(tt, positions(tt, 'badge')[0]);
    button(en.remove).click();
    assert.equal(backdrop(), null);
    assert.equal(
      editor.getHtml(),
      '<p>Status  and <span class="se-badge se-badge--neutral" data-variant="neutral">Draft</span></p>',
    );
  });
});

test("relabel to vi keeps the typed text and the checked radio; labels are text, never markup", async () => {
  await withEditor({ html: '<p>x</p>' }, ({ editor, toolbarButton }) => {
    toolbarButton('badge').click();
    type(parts().text, '');
    parts().radios.find((r) => r.value === 'warning').click();
    parts().text.focus();
    editor.setOptions({ labels: 'vi' });
    const { text, radios, previews, group } = parts();
    assert.equal(document.activeElement, text);
    assert.deepEqual(radios.filter((r) => r.checked).map((r) => r.value), ['warning']);
    assert.deepEqual(previews, BADGE_VARIANTS.map((v) => variantLabel(vi, v)));
    assert.equal(group.getAttribute('aria-label'), vi.color);
    assert.equal(backdrop().querySelector('.se-dialog__title').textContent, vi.badge);
    assert.ok(button(vi.insert) && button(vi.cancel));
  });
  const hostile = '<img src=x onerror=alert(1)>';
  await withEditor({ html: '<p>x</p>', labels: { badge: hostile, variantInfo: hostile, color: hostile } }, ({ toolbarButton }) => {
    toolbarButton('badge').click();
    const b = backdrop();
    assert.equal(b.querySelector('img'), null);
    assert.equal(b.querySelector('.se-dialog__title').textContent, hostile);
    assert.equal(b.querySelector('.se-badge--info').textContent, hostile);
  });
});

test('radio names are unique across two editors', async () => {
  await withEditor({ html: '<p>a</p>' }, async (a) => {
    await withEditor({ html: '<p>b</p>' }, async (b) => {
      a.toolbarButton('badge').click();
      const first = parts().radios[0].name;
      b.toolbarButton('badge').click();
      assert.equal(document.querySelectorAll('.se-dialog-backdrop').length, 2);
      assert.notEqual(parts().radios[0].name, first);
    });
  });
});
