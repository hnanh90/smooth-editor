// Block registry. To add a block: create its file in this folder, then add one entry here.
// See docs/adding-a-block.md.
//
// name      — matches the SmoothBlocks flag name on the C# side (lower camel case)
// extensions — Tiptap extensions the block needs
// dialog    — present when the block is edited through a dialog (built-in or host):
//             { defaults(where?): attrs, clean?(attrs): attrs, content?(): initial content (blocks with editable content),
//               read?(node): the dialog values of an existing block (default: node.attrs),
//               apply?(editor, pos, attrs): boolean — inserts (pos null) or updates the block itself, for a block
//                                           whose dialog changes its structure (table) }
//             defaults() gets { inTableCell } (true when the block is inserted into a table cell)

import { Badge, badgeDialog } from './badge.js';
import { Callout } from './callout.js';
import { Steps, Step, StepTitle } from './steps.js';
import { ImageGrid, imageGridDialog } from './image-grid.js';
import { Slider, sliderDialog } from './slider.js';
import { Media, mediaDialog } from './media.js';
import { TableCell, TableHeader, TableRow } from '@tiptap/extension-table';
import { SmoothTable, tableDialog } from './table.js';

export const BLOCKS = {
  badge: { extensions: [Badge], dialog: badgeDialog },
  callout: { extensions: [Callout] },
  steps: { extensions: [Steps, Step, StepTitle] },
  imageGrid: { extensions: [ImageGrid], dialog: imageGridDialog },
  slider: { extensions: [Slider], dialog: sliderDialog },
  media: { extensions: [Media], dialog: mediaDialog },
  table: {
    extensions: [SmoothTable.configure({ HTMLAttributes: { class: 'se-table' }, resizable: false }), TableRow, TableHeader, TableCell],
    dialog: tableDialog,
  },
};

/** Node type name → block name, for dialog lookups. */
export const DIALOG_NODES = { badge: 'badge', imageGrid: 'imageGrid', slider: 'slider' };
