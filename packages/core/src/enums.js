// The value lists shared with C#. Single source: spec/enums.json (C#: src/SmoothEditor/Generated/SmoothEnums.g.cs,
// written by `npm run gen`). Defaults (the variant or ratio a new block gets) stay in the block files.
import enums from '../spec/enums.json' with { type: 'json' };

// Objects (C# constant name → value) become their values in JSON order; `$comment` keys are skipped, as in the generator.
const list = (v) =>
  Object.freeze(Array.isArray(v) ? [...v] : Object.entries(v).filter(([k]) => k !== '$comment').map(([, x]) => x));

/** Block names, in SmoothBlocks flag order. */
export const BLOCK_NAMES = list(enums.blocks);
/** Every variant name (Badge and Callout). */
export const VARIANTS = list(enums.variants);
export const BADGE_VARIANTS = list(enums.badgeVariants);
export const CALLOUT_VARIANTS = list(enums.calloutVariants);
export const SLIDER_RATIOS = list(enums.sliderRatios);
export const MEDIA_SIDES = list(enums.mediaSides);
export const MEDIA_SIZES = list(enums.mediaSizes);
/** Widths (percent) of a single-image grid. */
export const GRID_WIDTHS = list(enums.imageWidths);
export const GRID_ALIGNS = list(enums.imageAligns);

// Value → label key of the dialog options. The keys come from the C# constant names in enums.json:
// mediaSides { Left: 'left' } → { left: 'sideLeft' }, mediaSizes → size*, imageAligns → align*.
const labelKeys = (v, prefix) =>
  Object.freeze(Object.fromEntries(Object.entries(v).filter(([k]) => k !== '$comment').map(([k, x]) => [x, `${prefix}${k}`])));

/** Media side → label key (sideLeft, sideRight), in enums.json order. */
export const MEDIA_SIDE_LABELS = labelKeys(enums.mediaSides, 'side');
/** Media size → label key (sizeSmall, sizeMedium, sizeLarge), in enums.json order. */
export const MEDIA_SIZE_LABELS = labelKeys(enums.mediaSizes, 'size');
/** Single-image grid alignment → label key (alignLeft, alignCenter, alignRight), in enums.json order. */
export const GRID_ALIGN_LABELS = labelKeys(enums.imageAligns, 'align');
