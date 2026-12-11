// <SmoothEditor>: its props (live, fixed at mount, the wrapper div's), the ref handle and onOpenDialog narrowing.
import { useRef, useState } from 'react';
import { locales, type OnOpenDialog } from '@hnanh90/smooth-editor';
import { SmoothEditor, type SmoothEditorHandle, type SmoothEditorProps, type SmoothEditorToolbar } from '@hnanh90/smooth-editor-react';

export function Controlled() {
  const [html, setHtml] = useState('<p>Hello</p>');
  const ref = useRef<SmoothEditorHandle>(null);
  const toolbar = useRef<HTMLDivElement>(null);
  const container = useRef<HTMLDivElement>(null);
  const onOpenDialog: OnOpenDialog = (type, attrs, ctx) => {
    if (type !== 'link') return false;
    ctx.apply({ href: attrs.href });
    return true;
  };
  const text: string = ref.current?.getHtml() ?? '';
  const ran: boolean = ref.current?.run('heading', 2) ?? false;
  const opened: boolean = ref.current?.openDialog('table') ?? false;
  ref.current?.focus();
  void [text, ran, opened];
  return (
    <>
      <div ref={toolbar} className="se-toolbar" />
      <SmoothEditor
        ref={ref}
        value={html}
        onChange={setHtml}
        toolbar={toolbar}
        outputMode="inline"
        theme={{ accent: '#b45309', variants: { info: { bg: '#eef' } } }}
        labels={{ ...locales.vi, save: 'Lưu' }}
        placeholder="Write…"
        readOnly={false}
        blocks={['badge', 'table']}
        minHeight={320}
        changeDelay={0}
        dialogContainer={container.current}
        requireAltText={false}
        maxUploadBytes={1024}
        uploadImage={async (file, { signal }) => (signal.aborted ? null : `/uploads/${file.name}`)}
        onOpenDialog={onOpenDialog}
        onDirty={() => {}}
        onFocus={() => {}}
        onBlur={() => {}}
        id="body"
        className="mine"
        style={{ color: 'red' }}
      />
      <div ref={container} />
    </>
  );
}

export function Uncontrolled() {
  return (
    <>
      <SmoothEditor defaultValue="<p>a</p>" toolbar={false} labels="en" minHeight="20rem" />
      <SmoothEditor toolbar="builtin" theme={null} blocks={null} uploadImage={null} />
      <SmoothEditor
        onOpenDialog={(type, attrs, ctx) => {
          if (type === 'table') {
            // Insert or edit: 'columns' in attrs tells them apart.
            if ('columns' in attrs) ctx.apply({ ...attrs, rows: attrs.rows + 1 });
            else ctx.apply({ layout: !attrs.layout });
            return true;
          }
          if (type === 'badge') return ctx.apply({ text: attrs.text, variant: 'info' });
          return false;
        }}
      />
    </>
  );
}

const toolbars: SmoothEditorToolbar[] = ['builtin', false, null, { current: null }, { current: document.createElement('div') }];
const props: SmoothEditorProps = { value: '', outputMode: 'classes' };
void [toolbars, props];

export function Errors() {
  const ref = useRef<SmoothEditorHandle>(null);
  // @ts-expect-error an unknown command
  ref.current?.run('nope');
  // @ts-expect-error an unknown dialog type
  ref.current?.openDialog('nope');
  return (
    <>
      {/* @ts-expect-error outputMode: 'classes' or 'inline' */}
      <SmoothEditor outputMode="fancy" />
      {/* @ts-expect-error the HTML is value or defaultValue, not html */}
      <SmoothEditor html="<p>a</p>" />
      {/* @ts-expect-error value is a string */}
      <SmoothEditor value={1} />
      {/* @ts-expect-error an unknown block */}
      <SmoothEditor blocks={['nope']} />
      {/* @ts-expect-error toolbar: a ref to the element, not the element */}
      <SmoothEditor toolbar={document.createElement('div')} />
      {/* @ts-expect-error onChange receives the HTML string, not an event */}
      <SmoothEditor onChange={(e: Event) => void e} />
      {/* @ts-expect-error the ref is a SmoothEditorHandle, not an element */}
      <SmoothEditor ref={useRef<HTMLDivElement>(null)} />
      <SmoothEditor
        onOpenDialog={(type, attrs, ctx) => {
          void ctx;
          // @ts-expect-error columns exists only on a table insert
          if (type === 'table') return attrs.columns > 1;
          return false;
        }}
      />
    </>
  );
}
