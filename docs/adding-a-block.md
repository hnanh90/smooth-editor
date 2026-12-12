# Adding a block

Each block is a Tiptap node that lives in `packages/core/src/blocks/`, plus a few entries in the shared JSON (`packages/core/spec/`, `packages/core/locales/`) and on the C# side. Run every `npm` command at the repository root. Blocks come in three kinds:

- **Content blocks** hold editable text (Callout, Steps). The user types inside them.
- **Dialog blocks** are atoms edited through a dialog (built into the core, in `packages/core/src/ui/dialogs/`): Image grid, Slider, Badge. Their data lives in node attributes.
- **Content blocks with a dialog** mix the two (Media, Table). Their data lives in node attributes set through the dialog, and the user types the text inside them. They are not atoms.

Copy the closest existing block and change it:

| New block is like… | Copy |
|---|---|
| A box or wrapper around paragraphs | `callout.js` |
| A structured list with its own child nodes | `steps.js` |
| A set of images or other items chosen in a form | `slider.js` / `image-grid.js` |
| An inline label | `badge.js` |
| Text the user types, next to data chosen in a form | `media.js` |

## Checklist

### 1. JS node: `packages/core/src/blocks/<name>.js`

- Use the class prefix `se-` for every class it writes, plus BEM-style parts (`se-quote__author`) and modifiers (`se-quote--large`).
- `parseHTML`: match its own class (`tag: 'figure.se-quote'`) and set **`priority: 1000`**. Without that, StarterKit's generic rules for `p`, `li`, `ol` and so on take the element first.
- Store data in attributes with `rendered: false`, and write them out explicitly in `renderHTML` (as `data-*` when the value must survive a round trip). Never write JSON into the HTML.
- Pass every URL through `safeUrl()` from `util.js`. Pass every variant name through `pickVariant()`. Value lists (variants, sizes, ratios, …) come from `src/enums.js`; a new list goes into `spec/enums.json` and needs a few lines in `scripts/lib/dotnet-gen.mjs` (its C# class) and a type name in `ENUM_TYPES` in `packages/core/types-gen.mjs` (its TypeScript union). That is the only place to name it: the build fails without the name, and `test/types.test.js` reads `ENUM_TYPES` to compare each generated union with its list.
- `renderHTML` must be deterministic: loading the HTML it wrote and writing it again has to produce the same HTML.
- For a dialog block, set `atom: true`, use `addNodeView() { return dialogNodeView('xEmpty') }` (`xEmpty` is the label key of the empty-block hint; its `{0}` is filled with the Edit label), and export `xDialog = { defaults(), clean(attrs) }`.
- For a content block with a dialog:
  - Do not set `atom`. Write its own node view with a `contentDOM` for the text, and keep the dialog-controlled part `contentEditable = false` (see `stopEvent` and `ignoreMutation` in `media.js`). Its Edit button calls `editor.storage.smooth.openDialog`. Read its text (`editor.storage.smooth.labels.edit`) and its visibility (hidden unless `editor.isEditable` and `editor.storage.smooth.canOpenDialog(name)`) when the view renders, and again on every transaction with the `smooth:ui` meta (see `media.js`).
  - Export `xDialog = { defaults(), clean(attrs), content() }`. `content()` gives the initial content of a freshly inserted block; the cursor is put in its first line.
  - Add a command to leave the block (like `exitMedia`), bound to `Mod-Enter`, and make Enter on an empty last line leave it too.
- Dialog specs of either kind:
  - `defaults(where)` receives `{ inTableCell }` (true when the block is inserted into a table cell), so a block can start smaller there (the image grid starts with 1 column).
  - Two optional hooks for a block whose dialog changes its structure (see `blocks/table.js`): `read(node)` gives the dialog values of an existing block (default: `node.attrs`), and `apply(editor, pos, attrs)` inserts (`pos` null) or updates the block itself and returns a boolean. Without `apply`, the editor inserts at the selection (after a selected block or badge, never over it) or sets the node's attributes.

### 2. Register it: `packages/core/src/blocks/index.js`

- Add `name: { extensions: [...], dialog?: xDialog }` to `BLOCKS`.
- For an atom dialog block, also add the node name to `DIALOG_NODES`, so that double-clicking it opens the dialog. Do not add a content block with a dialog: double-clicking inside its text must select words. Its dialog button opens the dialog from anywhere inside the block (`openDialogForSelection` in `packages/core/src/editor.js`).
- If the toolbar needs new commands, add them to `COMMANDS` in `packages/core/src/commands.js`, and map each command to its block in `COMMAND_BLOCKS` (so `run()` refuses it when the block is not loaded). Add any new active state in `activeStates()`. Add each new command to `CommandName` in `packages/core/types/index.d.ts` too (`test/types.test.js` compares it with `COMMANDS`).

### 3. Styles, in three places that must stay in sync

- `packages/core/styles/smooth-content.css`: class-mode styles, scoped under `.se-content`. Add any new theme variable to the `:root` block. (The build copies it to `src/SmoothEditor/wwwroot`; never edit that copy.)
- `packages/core/src/inline.js`: the same look as `[selector, css]` rules for inline mode. Use only plain CSS here: no media queries, no `::before`.
- Selectors for a block's own children use child combinators (`>`) when the block can nest (tables), in both places, so an inner block keeps its own look.
- `packages/core/src/theme.js`: only if you added a theme value. Add it to `DEFAULT_THEME` and `THEME_VARIABLES`, mirror it in `SmoothTheme.cs` and in `ToCssVariables()`, and add it to `spec/theme-vectors.json` (`test/theme.test.js` compares the defaults with the CSS).

Then run `npm run build`.

### 4. Shared JSON and the C# side

- `packages/core/spec/enums.json`: add the block name at the **end** of `blocks` (its position is the flag bit) and run `npm run gen`. That creates the `SmoothBlocks` flag and the name mapping in `src/SmoothEditor/Generated/SmoothEnums.g.cs`. The name must equal the key in `BLOCKS` (`test/enums.test.js` checks it).
- Toolbar: add the descriptor to `TOOLBAR` in `packages/core/src/ui/toolbar.js` (`block: 'name'`), at the place where the button should appear. The core renders it for every host (Blazor included); `test/toolbar.test.js` checks the rendered markup against the descriptors.
  - Command: `cmd: 'name'` (and optionally `arg`).
  - Dialog block (either kind): `dialog: 'name'`.
  - Highlight while the cursor is inside: `active: 'name'`.
  - Context controls: a group with `when: 'name'`. A content block with a dialog puts its leave-block button here (`cmd: 'exitMedia'`).
  - A new icon goes into `packages/core/src/ui/icons.js` only (`test/icons.test.js` checks that every icon is used and every used icon exists).
- Labels: add every new text to `packages/core/locales/en.json` and `vi.json` only (camelCase keys, same keys in both; `test/labels.test.js` checks them), then run `npm run gen` (`SmoothEditorLabels` is generated).
- Dialog blocks (either kind):
  - Add `packages/core/src/ui/dialogs/<name>.js`: copy the closest one (`badge.js`, `media.js`, `image-grid.js`, `slider.js`). Build the DOM with `textContent` and `setAttribute` only (`fields.js` has the builders), and bind every text with `bind.js` so a language change relabels the open dialog.
  - Register it in `packages/core/src/ui/dialogs/index.js`.
  - Add its `fromAttrs`/`toAttrs` in `ui/dialogs/state.js` and its rules in `ui/dialogs/validate.js` (errors are label keys).
  - Add a dialog test (see `test/badge-dialog.test.js`) and a fixture, which `test/dialogs-roundtrip.test.js` then opens and saves unchanged. That test also fails when a block with a `dialog` has no built-in dialog.
  - Types: add the block's dialog values to `DialogAttrsMap` in `packages/core/types/index.d.ts` (an interface like `MediaDialogAttrs`, using the generated value-list types from `enums.d.ts`). `test/types.test.js` fails when a built-in dialog is missing there, and `test/types/core.ts` is the place for a typed `onOpenDialog` case.
- C#: only the block name in `spec/enums.json` (above) and `npm run gen`. Blazor uses the core's toolbar and dialogs.
- `packages/core/spec/content-policy.json`: add any new tag, attribute (including `data-*`) or inline CSS property, then run `npm run gen` (it writes the `SmoothContentPolicy` sets).

### 5. Tests, demo and checks

- Add the block's canonical class-mode HTML to `FIXTURES` in `packages/core/test/fixtures.js` (one entry per variant that writes different HTML). The round-trip tests then load it on both load paths and in both output modes, and the policy tests check its output against `SmoothContentPolicy`.
- Run `npm test` and `npm run gen` (no diff) at the repository root.
- Add an example of the block to `samples/SmoothEditor.Demo/Components/SampleContent.cs`.
- Run the demo, and the vanilla sample (`npm run serve`) for the block's dialog, and check all of the following:
  - Insert, edit and delete the block.
  - Undo and redo.
  - Copy and paste it.
  - Save and reload: the HTML must be identical.
  - Switch to **Inline styles** and check how it looks.
  - Check the preview at a phone width (around 390 px).
- Add a line to the block table in `README.md`.
- Add a line under `## [Unreleased]` in `CHANGELOG.md` (`### Added`, prefixed with the area when it is not general, for example `- **JS:** …`).

## Changing a block's HTML

Content saved by an earlier release must still load and round-trip, so the HTML a released block wrote is data you cannot drop. When you change what an existing block writes (a class, an attribute, the element structure):

- Keep the previous output as a fixture that must still load. Add it to `packages/core/test/fixtures.js` next to the new canonical HTML, with a test that loads it and checks that the editor reads it back as the new output (or as itself, when the old form is still valid).
- Keep (or add) a `parseHTML` rule for the old form, still with `priority: 1000`, and make the policy keep accepting its tags, attributes and CSS properties in `spec/content-policy.json`.
- List the change under `### Breaking` in `CHANGELOG.md` when the output of existing content changes, and bump the minor version (while 0.x) at the next release.

## Example: a content block in about 30 lines

```js
// packages/core/src/blocks/quote-card.js
import { Node, mergeAttributes } from '@tiptap/core';

export const QuoteCard = Node.create({
  name: 'quoteCard',
  group: 'block',
  content: 'paragraph+',
  defining: true,
  parseHTML: () => [{ tag: 'figure.se-quote', priority: 1000 }],
  renderHTML: ({ HTMLAttributes }) => ['figure', mergeAttributes(HTMLAttributes, { class: 'se-quote' }), 0],
  addCommands() {
    return {
      toggleQuoteCard: () => ({ commands }) => commands.toggleWrap(this.name),
    };
  },
});
```

```js
// blocks/index.js
quoteCard: { extensions: [QuoteCard] },
// commands.js → COMMANDS
quoteCard: (c) => c.toggleQuoteCard(),
// commands.js → COMMAND_BLOCKS
quoteCard: 'quoteCard',
```

```ts
// types/index.d.ts → CommandName
| 'quoteCard'
```

```jsonc
// spec/enums.json → at the end of "blocks"
"blocks": ["badge", "callout", "steps", "imageGrid", "slider", "table", "media", "quoteCard"],
// locales/en.json and vi.json
"quoteCard": "Quote card",
// then, at the repository root: npm run gen (SmoothBlocks.QuoteCard and L.QuoteCard now exist)
```

```js
// ui/toolbar.js → TOOLBAR, blocks group, at the place where the button should appear
{ cmd: 'quoteCard', active: 'quoteCard', label: 'quoteCard', icon: 'quoteCard', span: true, titleOnly: true, block: 'quoteCard' },
// ui/icons.js → ICONS: add the 'quoteCard' icon
```
