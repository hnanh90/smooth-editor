import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEditor, locales } from '../src/index.js';
import { TOOLBAR, renderToolbar } from '../src/ui/toolbar.js';
import { BLOCKS } from '../src/blocks/index.js';
import { CALLOUT_VARIANTS } from '../src/enums.js';
import { variantLabel } from '../src/labels.js';
import { SVG_ATTRS } from '../src/ui/icons.js';

function jsTree(labels, blocks = Object.keys(BLOCKS), canOpenDialog = () => true) {
  const el = document.createElement('div');
  renderToolbar(el, { labels, blocks: new Set(blocks), readOnly: false, canOpenDialog });
  return { el };
}

/** The attributes an item's element must have, from its descriptor. */
function expectedAttributes(item, labels) {
  const label = labels[item.label];
  if (item.select) return { 'data-se-cmd': item.select, title: label, 'aria-label': label };
  const attrs = { type: 'button' };
  if (item.ctx) attrs.class = 'se-ctx';
  for (const [key, name] of [['cmd', 'data-se-cmd'], ['dialog', 'data-se-dialog'], ['arg', 'data-se-arg'], ['active', 'data-se-active'], ['when', 'data-se-when']]) {
    if (item[key] != null) attrs[name] = item[key];
  }
  if (item.ctx) {
    if (item.titleLabel) attrs.title = labels[item.titleLabel];
  } else {
    attrs.title = label;
    if (!item.titleOnly) attrs['aria-label'] = label;
  }
  return attrs;
}

for (const code of ['en', 'vi']) {
  test(`shape (${code}): 8 groups with every block; each item matches its descriptor`, () => {
    const labels = locales[code];
    const { el } = jsTree(labels);
    assert.equal(el.className, 'se-toolbar');
    assert.equal(el.getAttribute('role'), 'toolbar');
    assert.equal(el.getAttribute('aria-label'), labels.toolbar);
    assert.equal(el.hidden, false);
    const groups = [...el.children];
    assert.equal(groups.length, 8);
    assert.equal(TOOLBAR.length, 8);
    TOOLBAR.forEach((group, g) => {
      const div = groups[g];
      assert.equal(div.className, 'se-toolbar__group');
      assert.equal(div.dataset.seWhen, group.when);
      assert.equal(div.hidden, !!group.when);
      assert.equal(div.children.length, group.items.length);
      group.items.forEach((item, i) => {
        const node = div.children[i];
        assert.equal(node.localName, item.select ? 'select' : 'button');
        const attrs = Object.fromEntries(node.getAttributeNames().map((n) => [n, node.getAttribute(n)]));
        assert.deepEqual(attrs, expectedAttributes(item, labels), `${item.cmd ?? item.dialog ?? item.select}`);
        const svg = node.querySelector('svg');
        assert.equal(!!svg, !!item.icon);
        if (svg) {
          assert.equal(svg.namespaceURI, 'http://www.w3.org/2000/svg');
          for (const [k, v] of Object.entries(SVG_ATTRS)) assert.equal(svg.getAttribute(k), v);
        }
        if (item.span) assert.equal(node.querySelector('span').textContent, labels[item.label]);
        if (item.ctx) assert.equal(node.textContent, labels[item.label]);
        if (item.tag) assert.equal(node.querySelector(item.tag).textContent, item.text);
        else if (item.text != null) assert.equal(node.textContent, item.text);
      });
    });
  });
}

test('callout options: none, then every variant with its label', () => {
  const { el } = jsTree(locales.vi);
  const options = [...el.querySelectorAll('select[data-se-cmd="callout"] option')].map((o) => [o.value, o.textContent]);
  assert.deepEqual(options, [['none', locales.vi.calloutNone], ...CALLOUT_VARIANTS.map((v) => [v, variantLabel(locales.vi, v)])]);
});

// --- Filtering, read-only and labels through createEditor ------------------------------------------------

function withRoot(options, fn) {
  const root = document.createElement('div');
  document.body.append(root);
  const editor = createEditor(root, options);
  try {
    fn(editor, root.querySelector('.se-toolbar'), root);
  } finally {
    editor.destroy();
    root.remove();
  }
}

const commands = (toolbar) => [...toolbar.querySelectorAll('[data-se-cmd], [data-se-dialog]')].map((b) => b.dataset.seCmd ?? `dialog:${b.dataset.seDialog}`);

test("blocks: ['table'] shows only the table button and the table context group", () => {
  withRoot({ blocks: ['table'], onOpenDialog: () => true }, (editor, toolbar) => {
    const groups = toolbar.querySelectorAll(':scope > .se-toolbar__group');
    assert.equal(groups.length, 6);
    assert.deepEqual(commands(groups[4]), ['dialog:table']);
    assert.equal(groups[5].dataset.seWhen, 'table');
    assert.equal(toolbar.querySelector('[data-se-when="steps"], [data-se-when="media"]'), null);
  });
});

test('blocks: [] leaves out the blocks group and the context groups', () => {
  withRoot({ blocks: [], onOpenDialog: () => true }, (editor, toolbar) => {
    assert.equal(toolbar.querySelectorAll(':scope > .se-toolbar__group').length, 4);
  });
});

test('every dialog block has a built-in dialog; all dialog buttons show, with or without onOpenDialog', () => {
  withRoot({}, (editor, toolbar) => {
    const all = commands(toolbar);
    for (const type of ['link', 'badge', 'imageGrid', 'slider', 'media', 'table']) assert.ok(all.includes(`dialog:${type}`), type);
    assert.ok(all.includes('steps') && all.includes('callout'));
  });
  withRoot({ onOpenDialog: () => true }, (editor, toolbar) => {
    const all = commands(toolbar);
    for (const type of ['badge', 'imageGrid', 'slider', 'media', 'table', 'link']) assert.ok(all.includes(`dialog:${type}`), type);
  });
});

test('setOptions({ blocks }) narrows the toolbar, never beyond the loaded blocks', () => {
  withRoot({ blocks: ['table', 'steps'] }, (editor, toolbar) => {
    editor.setOptions({ blocks: ['steps', 'callout'] });
    let all = commands(toolbar);
    assert.ok(all.includes('steps'));
    assert.ok(!all.includes('dialog:table') && !all.includes('callout'));
    editor.setOptions({ blocks: undefined });
    all = commands(toolbar);
    assert.ok(all.includes('steps') && all.includes('dialog:table') && !all.includes('callout'));
  });
});

test('read-only hides the built-in toolbar', () => {
  withRoot({ readOnly: true }, (editor, toolbar) => {
    assert.equal(toolbar.hidden, true);
    editor.setOptions({ readOnly: false });
    assert.equal(toolbar.hidden, false);
    editor.setOptions({ readOnly: true });
    assert.equal(toolbar.hidden, true);
    editor.setOptions({ labels: 'vi' });
    assert.equal(toolbar.hidden, true);
  });
});

test("setOptions({ labels: 'vi' }) relabels the built-in toolbar", () => {
  withRoot({}, (editor, toolbar) => {
    editor.setOptions({ labels: 'vi' });
    assert.equal(toolbar.getAttribute('aria-label'), 'Định dạng');
    assert.equal(toolbar.querySelector('[data-se-cmd="bold"]').getAttribute('title'), 'In đậm');
    assert.equal(toolbar.querySelector('[data-se-cmd="addRow"]').textContent, '+ Dòng');
  });
});

test('the steps and media context buttons take their title from shortcutCtrlEnter', () => {
  withRoot({}, (editor, toolbar) => {
    const titles = () => ['addStep', 'exitMedia'].map((c) => toolbar.querySelector(`[data-se-cmd="${c}"]`).getAttribute('title'));
    assert.deepEqual(titles(), [locales.en.shortcutCtrlEnter, locales.en.shortcutCtrlEnter]);
    editor.setOptions({ labels: { ...locales.vi, shortcutCtrlEnter: 'Ctrl + Enter' } });
    assert.deepEqual(titles(), ['Ctrl + Enter', 'Ctrl + Enter']);
    assert.equal(toolbar.querySelector('[data-se-cmd="removeStep"]').hasAttribute('title'), false);
  });
});

test('clicking a built-in button runs its command and syncs the state', () => {
  withRoot({ html: '<p>hello</p>' }, (editor, toolbar, root) => {
    root.querySelector('.ProseMirror').editor.commands.setTextSelection({ from: 1, to: 6 });
    const bold = toolbar.querySelector('[data-se-cmd="bold"]');
    bold.click();
    assert.equal(editor.getHtml(), '<p><strong>hello</strong></p>');
    assert.ok(bold.classList.contains('is-active'));
    assert.equal(bold.getAttribute('aria-pressed'), 'true');
  });
});

// --- Adopt mode ---------------------------------------------------------------------------------------

test('adopt mode: host markup (here from renderToolbar) is wired, synced, and never restructured', () => {
  const { el: toolbar } = jsTree(locales.en);
  const select = toolbar.querySelector('select[data-se-cmd="callout"]');
  const nodes = () => [...toolbar.querySelectorAll('*')];
  const before = nodes();

  const root = document.createElement('div');
  document.body.append(toolbar, root);
  const editor = createEditor(root, { toolbar, html: '<p>hello</p>' });
  try {
    const tt = root.querySelector('.ProseMirror').editor;
    tt.commands.setTextSelection({ from: 1, to: 6 });
    const bold = toolbar.querySelector('[data-se-cmd="bold"]');
    assert.equal(bold.getAttribute('aria-pressed'), 'false');
    bold.click();
    assert.equal(editor.getHtml(), '<p><strong>hello</strong></p>');
    assert.ok(bold.classList.contains('is-active'));
    assert.equal(bold.getAttribute('aria-pressed'), 'true');

    const tableGroup = toolbar.querySelector('[data-se-when="table"]');
    assert.equal(tableGroup.hidden, true);
    toolbar.querySelector('[data-se-dialog="table"]').click();
    const dialog = document.querySelector('.se-dialog-backdrop');
    [...dialog.querySelectorAll('button')].find((b) => b.textContent === locales.en.insert).click();
    assert.equal(dialog.isConnected, false);
    assert.equal(tableGroup.hidden, false);
    tt.commands.setTextSelection(1);
    assert.equal(tableGroup.hidden, true);

    select.value = 'warning';
    select.dispatchEvent(new window.Event('change', { bubbles: true }));
    assert.match(editor.getHtml(), /^<aside class="se-callout se-callout--warning"/);
    assert.equal(select.value, 'warning');
    tt.commands.setTextSelection(tt.state.doc.content.size - 1);
    assert.equal(select.value, 'none');

    select.setAttribute('data-se-reset', '');
    select.value = 'info';
    select.dispatchEvent(new window.Event('change', { bubbles: true }));
    assert.equal(select.selectedIndex, 0);

    // The core never touches the toolbar's own hidden attribute in adopt mode.
    toolbar.hidden = true;
    editor.setOptions({ readOnly: false, labels: 'vi' });
    assert.equal(toolbar.hidden, true);
    assert.equal(bold.getAttribute('title'), locales.en.bold);

    const after = nodes();
    assert.equal(after.length, before.length);
    after.forEach((n, i) => assert.equal(n, before[i]));
  } finally {
    editor.destroy();
    root.remove();
    toolbar.remove();
  }
});
