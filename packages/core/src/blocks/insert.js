import { NodeSelection } from '@tiptap/pm/state';

/**
 * Where a dialog insert goes: right after a node-selected block or inline atom (a badge), so an insert never
 * replaces it; else null (the selection). After an inline atom a block insert splits the paragraph there.
 * Shared by the editor's dialog inserts and the blocks whose dialog inserts by itself (table).
 */
export function insertionPoint(selection) {
  return selection instanceof NodeSelection && (selection.node.isBlock || selection.node.isAtom) ? selection.to : null;
}
