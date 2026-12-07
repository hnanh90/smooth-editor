// Opening a block's edit dialog and saving it without changes keeps the HTML byte for byte, for every dialog
// fixture and both output modes. Also: every block that has a `dialog` has a built-in one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TextSelection } from '@tiptap/pm/state';
import { locales } from '../src/index.js';
import { BLOCKS } from '../src/blocks/index.js';
import { BUILTIN_DIALOGS } from '../src/ui/dialogs/index.js';
import { FIXTURES } from './fixtures.js';
import { backdrop, button, errors, positions, withEditor } from './dialog-helpers.js';

const en = locales.en;

test('BUILTIN_DIALOGS: the Link dialog and one per block with a dialog, nothing else', () => {
  const dialogBlocks = Object.keys(BLOCKS).filter((name) => BLOCKS[name].dialog);
  assert.deepEqual(Object.keys(BUILTIN_DIALOGS).sort(), ['link', ...dialogBlocks].sort());
  for (const open of Object.values(BUILTIN_DIALOGS)) assert.equal(typeof open, 'function');
});

/** The dialog types (and node names) a fixture contains. */
const DIALOG_TYPES = ['badge', 'imageGrid', 'slider', 'media', 'table'];

const fixtures = Object.entries(FIXTURES).filter(([name]) => DIALOG_TYPES.some((t) => name.startsWith(t)));

test('there are dialog fixtures for every dialog block', () => {
  for (const t of DIALOG_TYPES) assert.ok(fixtures.some(([name]) => name.startsWith(t)), t);
});

for (const mode of ['classes', 'inline']) {
  for (const [name, html] of fixtures) {
    test(`open and Save without changes keeps the HTML: ${name} (${mode})`, async () => {
      // requireAltText: false, so a fixture with an empty alt saves too.
      await withEditor({ html, outputMode: mode, requireAltText: false }, ({ editor, tt, toolbarButton }) => {
        const expected = editor.getHtml();
        const type = DIALOG_TYPES.find((t) => name.startsWith(t));
        const count = positions(tt, type).length;
        assert.ok(count > 0);
        for (let i = 0; i < count; i++) {
          const pos = positions(tt, type)[i];
          if (tt.state.doc.nodeAt(pos).isAtom) tt.commands.setNodeSelection(pos);
          // Inside the block: the media's first line, the table's first cell.
          else tt.view.dispatch(tt.state.tr.setSelection(TextSelection.near(tt.state.doc.resolve(pos + 1))));
          toolbarButton(type).click();
          assert.ok(backdrop(), `${name} #${i}: the dialog opened`);
          button(en.save).click();
          if (backdrop()) {
            // Only a media block without an image cannot be saved as it is.
            assert.equal(type, 'media');
            assert.equal(tt.state.doc.nodeAt(pos).attrs.src, '');
            assert.deepEqual(errors(), [en.errorNoImages]);
            button(en.cancel).click();
          }
          assert.equal(editor.getHtml(), expected, `${name} #${i}`);
        }
      });
    });
  }
}
