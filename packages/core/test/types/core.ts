// The main entry: createEditor, its options and instance, onOpenDialog narrowing, and the other exports.
import {
  createEditor,
  defineSmoothEditor,
  locales,
  safeUrl,
  safeLinkUrl,
  contentPolicy,
  DEFAULT_THEME,
  themeToCssVariables,
  type BlockName,
  type CommandName,
  type CreateEditorOptions,
  type DialogAttrsMap,
  type DialogContext,
  type DialogType,
  type EditorSetOptions,
  type ImageWidth,
  type LocaleCode,
  type OnOpenDialog,
  type PartialTheme,
  type SmoothEditorElementConstructor,
  type SmoothEditorInstance,
  type SmoothEditorLabels,
  type SmoothTheme,
  type TableEditAttrs,
} from '@hnanh90/smooth-editor';

const root = document.createElement('div');
const toolbar = document.createElement('div');

const theme: PartialTheme = { accent: '#b45309', variants: { info: { bg: '#eef' }, brand: { fg: '#123' } } };

const options: CreateEditorOptions = {
  html: '<p>Hello</p>',
  outputMode: 'inline',
  blocks: ['badge', 'table'],
  placeholder: 'Write…',
  theme,
  labels: 'vi',
  readOnly: false,
  minHeight: 320,
  changeDelay: 0,
  toolbar,
  dialogContainer: document.body,
  requireAltText: false,
  maxUploadBytes: 1024,
  uploadImage: async (file, { signal }) => (signal.aborted ? null : `/uploads/${file.name}`),
  onChange: (html) => {
    const value: string = html;
    void value;
  },
  onDirty() {},
  onFocus() {},
  onBlur() {},
};

const editor: SmoothEditorInstance = createEditor(root, options);
createEditor(root, { labels: { ...locales.vi, save: 'Lưu' }, toolbar: false });
createEditor(root, { labels: { bold: 'B' }, toolbar: 'builtin', minHeight: '20rem', uploadImage: () => null });
createEditor(root);

const html: string = editor.getHtml();
editor.setHtml(html);
editor.setHtml(null);
const live: EditorSetOptions = { outputMode: 'classes', theme: null, labels: 'en', blocks: null, uploadImage: null, readOnly: true };
editor.setOptions(live);
const ran: boolean = editor.run('heading', 3);
editor.run('callout', 'none');
const opened: boolean = editor.openDialog('table');
editor.focus();
editor.destroy();
void ran;
void opened;

// @ts-expect-error an unknown option
createEditor(root, { nope: true });
// @ts-expect-error toolbar: 'builtin', an element, false or null
createEditor(root, { toolbar: 'none' });
// @ts-expect-error an unknown block
createEditor(root, { blocks: ['nope'] });
// @ts-expect-error an unknown locale code
createEditor(root, { labels: 'fr' });
// @ts-expect-error an unknown label key
createEditor(root, { labels: { nope: 'x' } });
// @ts-expect-error the toolbar is fixed at create
editor.setOptions({ toolbar: false });
// @ts-expect-error an unknown command
editor.run('nope');
// @ts-expect-error an unknown dialog type
editor.openDialog('nope');
// @ts-expect-error createEditor needs an Element
createEditor('#editor');

// onOpenDialog: `type` narrows `attrs` and `ctx`; for tables, `'columns' in attrs` tells an insert from an edit.
const onOpenDialog: OnOpenDialog = (type, attrs, ctx) => {
  ctx.signal.addEventListener('abort', () => {});
  const pos: number | null = ctx.pos;
  const isEdit: boolean = ctx.isEdit;
  void [pos, isEdit];
  if (type === 'link') {
    const href: string = attrs.href;
    return ctx.apply({ href: safeLinkUrl(href), text: 'Example' });
  }
  if (type === 'table') {
    // @ts-expect-error a table edit has no columns, so the union has none
    void attrs.columns;
    if ('columns' in attrs) {
      const cells: number = attrs.columns * attrs.rows;
      void cells;
      ctx.apply({ ...attrs, header: false });
    } else {
      const edit: TableEditAttrs = attrs;
      // @ts-expect-error a table edit has no rows (they change through the context buttons)
      void attrs.rows;
      ctx.apply({ layout: !edit.layout });
    }
    return true;
  }
  if (type === 'imageGrid') {
    const width: ImageWidth = attrs.width;
    const first: string | undefined = attrs.items[0]?.src;
    void width;
    void first;
    // @ts-expect-error width is one of the image widths
    ctx.apply({ ...attrs, width: 33 });
  }
  if (type === 'badge') {
    // @ts-expect-error variant is a badge variant
    ctx.apply({ text: 'New', variant: 'nope' });
    ctx.remove();
  }
  if (type === 'media') {
    ctx.apply({ src: safeUrl(attrs.src), alt: attrs.alt, side: 'right', size: 'lg' });
  }
  if (type === 'slider') {
    // @ts-expect-error ratio is one of the slider ratios
    ctx.apply({ ...attrs, ratio: '21/9' });
  }
  ctx.cancel();
  return false;
};
createEditor(root, { onOpenDialog });

/** A handler for one dialog type, typed through the map. */
function openLink(attrs: DialogAttrsMap['link'], ctx: DialogContext<'link'>): boolean {
  return ctx.apply({ href: attrs.href });
}
void openLink;

const types: DialogType[] = ['link', 'badge', 'imageGrid', 'slider', 'media', 'table'];
const commands: CommandName[] = ['bold', 'heading', 'deleteTable'];
const blocks: BlockName[] = ['badge', 'callout', 'steps', 'imageGrid', 'slider', 'table', 'media'];
void types;
void commands;
void blocks;

// Labels, theme, policy and the element constructor.
const code: LocaleCode = 'vi';
const bold: string = locales[code].bold;
const labels: SmoothEditorLabels = locales.en;
// @ts-expect-error the built-in labels are read-only
locales.en.bold = 'x';
const accent: string = DEFAULT_THEME.accent;
const full: SmoothTheme = { ...DEFAULT_THEME, variants: { ...DEFAULT_THEME.variants } };
const css: string = themeToCssVariables({ accent: 'red' });
themeToCssVariables(null);
const tags: readonly string[] = contentPolicy.tags;
const url: string = safeUrl(42);
const Ctor: SmoothEditorElementConstructor | null = defineSmoothEditor();
void [bold, labels, accent, full, css, tags, url, Ctor];
