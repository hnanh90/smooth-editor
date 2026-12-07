// Toolbar commands and the states the toolbar highlights.

/** Command name → Tiptap chain call. `arg` comes from data-se-arg or a <select>'s value. */
export const COMMANDS = {
  bold: (c) => c.toggleBold(),
  italic: (c) => c.toggleItalic(),
  underline: (c) => c.toggleUnderline(),
  strike: (c) => c.toggleStrike(),
  code: (c) => c.toggleCode(),
  paragraph: (c) => c.setParagraph(),
  heading: (c, level) => c.toggleHeading({ level: Number(level) || 2 }),
  bulletList: (c) => c.toggleBulletList(),
  orderedList: (c) => c.toggleOrderedList(),
  blockquote: (c) => c.toggleBlockquote(),
  hr: (c) => c.setHorizontalRule(),
  unlink: (c) => c.extendMarkRange('link').unsetLink(),
  clear: (c) => c.unsetAllMarks().clearNodes(),
  undo: (c) => c.undo(),
  redo: (c) => c.redo(),
  callout: (c, variant) => (variant === 'none' ? c.unsetCallout() : c.setCallout(variant)),
  steps: (c) => c.insertSteps(3),
  exitMedia: (c) => c.exitMedia(),
  addStep: (c) => c.addStep(),
  removeStep: (c) => c.removeStep(),
  addRow: (c) => c.addRowAfter(),
  addColumn: (c) => c.addColumnAfter(),
  deleteRow: (c) => c.deleteRow(),
  deleteColumn: (c) => c.deleteColumn(),
  headerRow: (c) => c.toggleTableHeaderRow(),
  deleteTable: (c) => c.deleteTable(),
};

/** Command → the block it needs. Commands not listed here only need the StarterKit. */
export const COMMAND_BLOCKS = {
  callout: 'callout',
  steps: 'steps',
  addStep: 'steps',
  removeStep: 'steps',
  exitMedia: 'media',
  addRow: 'table',
  addColumn: 'table',
  deleteRow: 'table',
  deleteColumn: 'table',
  headerRow: 'table',
  deleteTable: 'table',
};

/** State name (data-se-active / data-se-when) → whether it is on at the selection. */
export function activeStates(editor) {
  return {
    bold: editor.isActive('bold'),
    italic: editor.isActive('italic'),
    underline: editor.isActive('underline'),
    strike: editor.isActive('strike'),
    code: editor.isActive('code'),
    h2: editor.isActive('heading', { level: 2 }),
    h3: editor.isActive('heading', { level: 3 }),
    h4: editor.isActive('heading', { level: 4 }),
    bulletList: editor.isActive('bulletList'),
    orderedList: editor.isActive('orderedList'),
    blockquote: editor.isActive('blockquote'),
    link: editor.isActive('link'),
    callout: editor.isActive('callout'),
    steps: editor.isActive('steps'),
    table: editor.isActive('table'),
    badge: editor.isActive('badge'),
    imageGrid: editor.isActive('imageGrid'),
    slider: editor.isActive('slider'),
    media: editor.isActive('media'),
  };
}

/**
 * Runs `cmd` on the editor (focused first). Returns false, without throwing, when the command is unknown
 * or needs a block that is not loaded (`loaded`: Set of block names).
 */
export function runCommand(editor, cmd, arg, loaded) {
  if (!Object.prototype.hasOwnProperty.call(COMMANDS, cmd)) return false;
  const block = COMMAND_BLOCKS[cmd];
  if (block && !loaded?.has(block)) return false;
  return COMMANDS[cmd](editor.chain().focus(), arg).run();
}
