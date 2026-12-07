// Built-in dialogs, by type: the Link dialog and one per block that has a `dialog` (test/dialogs-roundtrip.test.js
// checks that none is missing). Each one is ({ ctx, attrs, labels, container, env }) => { relabel(labels), restyle(), hasFocus() }.
import { openLinkDialog } from './link.js';
import { openBadgeDialog } from './badge.js';
import { openImageGridDialog } from './image-grid.js';
import { openSliderDialog } from './slider.js';
import { openMediaDialog } from './media.js';
import { openTableDialog } from './table.js';

export const BUILTIN_DIALOGS = Object.freeze({
  link: openLinkDialog,
  badge: openBadgeDialog,
  imageGrid: openImageGridDialog,
  slider: openSliderDialog,
  media: openMediaDialog,
  table: openTableDialog,
});
