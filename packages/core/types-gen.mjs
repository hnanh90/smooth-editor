// Text helpers and names of the generated declarations (dist/types/labels.d.ts, content-labels.d.ts, enums.d.ts),
// used by build.mjs. A module of its own, so test/types.test.js can use them without running the build.

/**
 * spec/enums.json list → type name in dist/types/enums.d.ts. A new list must be named here: the build fails without
 * a name, and test/types.test.js compares each generated union with its list.
 */
export const ENUM_TYPES = Object.freeze({
  blocks: 'BlockName',
  variants: 'VariantName',
  badgeVariants: 'BadgeVariant',
  calloutVariants: 'CalloutVariant',
  sliderRatios: 'SliderRatio',
  mediaSides: 'MediaSide',
  mediaSizes: 'MediaSize',
  imageWidths: 'ImageWidth',
  imageAligns: 'ImageAlign',
});

/** A union type of string or number literals ('never' when empty). */
export const union = (values) => (values.length ? values.map((v) => JSON.stringify(v)).join(' | ') : 'never');

/** A property name: bare when it is an identifier, quoted otherwise. */
export const propName = (key) => (/^[A-Za-z_$][\w$]*$/.test(key) ? key : JSON.stringify(key));

// Text for a one-line doc comment: whitespace runs become one space, and every star-slash pair becomes `*\/`, so the
// text cannot close the comment early.
export const docText = (text) => String(text).replace(/\s+/g, ' ').replace(/\*\//g, '*\\/');

/** `export interface name { readonly key: string; … }`, each key documented with its English text. */
export function labelsInterface(name, doc, english) {
  const lines = Object.entries(english).map(
    ([key, text]) => `  /** English: ${docText(JSON.stringify(text))} */\n  readonly ${propName(key)}: string;`,
  );
  return `/** ${docText(doc)} */\nexport interface ${name} {\n${lines.join('\n')}\n}\n`;
}
