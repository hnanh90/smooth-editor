// A toolbar rendered by React and adopted by the editor (<SmoothEditor toolbar={ref}>): static buttons with data-se-*
// attributes. The editor wires their clicks and keeps is-active, aria-pressed (data-se-active) and hidden
// (data-se-when) up to date. Do not set className, aria-pressed or hidden on these buttons: a re-render would undo
// what the editor set. Titles and texts may follow the locale; they come from the core labels. The ref comes in as
// `toolbarRef`, not `ref`: a plain `ref` prop on a function component needs React 19 (or forwardRef).
import type { Ref } from 'react';
import type { SmoothEditorLabels } from '@hnanh90/smooth-editor';

export interface ToolbarProps {
  toolbarRef: Ref<HTMLDivElement>;
  labels: Readonly<SmoothEditorLabels>;
  /** Hides the whole toolbar (read-only). */
  hidden: boolean;
}

export function Toolbar({ toolbarRef, labels, hidden }: ToolbarProps) {
  return (
    <div ref={toolbarRef} className="se-toolbar" role="toolbar" aria-label={labels.toolbar} hidden={hidden}>
      <div className="se-toolbar__group">
        <button type="button" data-se-cmd="undo" title={labels.undo}>{labels.undo}</button>
        <button type="button" data-se-cmd="redo" title={labels.redo}>{labels.redo}</button>
      </div>
      <div className="se-toolbar__group">
        <button type="button" data-se-cmd="heading" data-se-arg="2" data-se-active="h2" title={labels.heading2}>H2</button>
        <button type="button" data-se-cmd="heading" data-se-arg="3" data-se-active="h3" title={labels.heading3}>H3</button>
        <button type="button" data-se-cmd="bold" data-se-active="bold" title={labels.bold} aria-label={labels.bold}>
          <b>B</b>
        </button>
        <button type="button" data-se-cmd="italic" data-se-active="italic" title={labels.italic} aria-label={labels.italic}>
          <i>I</i>
        </button>
        <button type="button" data-se-dialog="link" data-se-active="link" title={labels.link}>{labels.link}</button>
        <button type="button" data-se-cmd="unlink" data-se-when="link" title={labels.unlink}>{labels.unlink}</button>
      </div>
      <div className="se-toolbar__group">
        <button type="button" data-se-cmd="bulletList" data-se-active="bulletList" title={labels.bulletList}>•</button>
        <button type="button" data-se-cmd="orderedList" data-se-active="orderedList" title={labels.orderedList}>1.</button>
        <button type="button" data-se-dialog="badge" data-se-active="badge" title={labels.badge}>{labels.badge}</button>
        <button type="button" data-se-dialog="table" data-se-active="table" title={labels.table}>{labels.table}</button>
        <button type="button" data-se-dialog="imageGrid" data-se-active="imageGrid" title={labels.imageGrid}>
          {labels.imageGrid}
        </button>
      </div>
    </div>
  );
}
