// The React sample: <SmoothEditor> from @hnanh90/smooth-editor-react, a component over createEditor(). The page text is
// English, as in the vanilla samples; every editor UI text comes from the core locales.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { locales, type DialogContext, type OnOpenDialog, type OutputMode, type PartialTheme, type UploadImage } from '@hnanh90/smooth-editor';
import { SmoothEditor, type SmoothEditorHandle } from '@hnanh90/smooth-editor-react';
import { LinkDialog } from './LinkDialog';
import { Toolbar } from './Toolbar';
import { mockUpload, type UploadMode } from './upload';

type Lang = 'en' | 'vi';

const PLACEHOLDER: Record<Lang, string> = { en: 'Start writing…', vi: 'Bắt đầu viết…' };

// The same partial theme as the vanilla samples.
const THEMES: Record<'default' | 'coffee', PartialTheme | null> = {
  default: null,
  coffee: {
    text: '#2b1d14',
    muted: '#6b5a4e',
    border: '#e4d8cb',
    accent: '#8a4b20',
    radius: '6px',
    font: "Georgia, 'Times New Roman', serif",
    variants: {
      info: { bg: '#f1e9df', fg: '#5a3a1e', border: '#e0cfbb' },
      success: { bg: '#e7efe1', fg: '#2c4a34', border: '#c8d9bd' },
    },
  },
};

const INITIAL = '<h2>A note</h2><p>Edit me: the value below follows after the change delay (300 ms).</p>';

interface EditorOptions {
  lang: Lang;
  mode: OutputMode;
  readOnly: boolean;
  theme: PartialTheme | null;
  upload: UploadImage | null;
}

export function App() {
  const [lang, setLang] = useState<Lang>('en');
  const [mode, setMode] = useState<OutputMode>('classes');
  const [themeName, setThemeName] = useState<keyof typeof THEMES>('default');
  const [uploadMode, setUploadMode] = useState<UploadMode>('mock');
  const [readOnly, setReadOnly] = useState(false);
  const theme = THEMES[themeName];
  // One function per mode: a new function on every render would be applied again on every render.
  const upload = useMemo(() => mockUpload(uploadMode), [uploadMode]);
  const options: EditorOptions = { lang, mode, readOnly, theme, upload };

  // A clock that re-renders the page every second, so <SmoothEditor> gets value={html} again while you type. The
  // value it last reported changes nothing: the cursor stays and no keystroke is lost.
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const clock = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(clock);
  }, []);

  return (
    <main className="page">
      <h1>SmoothEditor, React</h1>
      <p className="intro">
        <code>&lt;SmoothEditor&gt;</code> from <code>@hnanh90/smooth-editor-react</code> with a controlled <code>value</code>. The clock
        re-renders the page every second: typing is never interrupted. The time is {now.toLocaleTimeString()}.
      </p>

      <div className="controls">
        <label>
          Language{' '}
          <select value={lang} onChange={(e) => setLang(e.target.value as Lang)}>
            <option value="en">English</option>
            <option value="vi">Tiếng Việt</option>
          </select>
        </label>
        <label>
          Output{' '}
          <select value={mode} onChange={(e) => setMode(e.target.value as OutputMode)}>
            <option value="classes">Classes</option>
            <option value="inline">Inline styles</option>
          </select>
        </label>
        <label>
          Theme{' '}
          <select value={themeName} onChange={(e) => setThemeName(e.target.value as keyof typeof THEMES)}>
            <option value="default">Default</option>
            <option value="coffee">Coffee</option>
          </select>
        </label>
        <label>
          Upload{' '}
          <select value={uploadMode} onChange={(e) => setUploadMode(e.target.value as UploadMode)}>
            <option value="off">Off</option>
            <option value="mock">Mock</option>
            <option value="fail">Mock that fails</option>
          </select>
        </label>
        <label>
          <input type="checkbox" checked={readOnly} onChange={(e) => setReadOnly(e.target.checked)} /> Read-only
        </label>
      </div>

      <BuiltinEditor {...options} />
      <CustomEditor {...options} />
    </main>
  );
}

/** <SmoothEditor> with the built-in toolbar and dialogs, a controlled value and the ref methods. */
function BuiltinEditor({ lang, mode, readOnly, theme, upload }: EditorOptions) {
  const [html, setHtml] = useState(INITIAL);
  const [status, setStatus] = useState('');
  const editor = useRef<SmoothEditorHandle>(null);

  return (
    <>
      <h2 className="label">&lt;SmoothEditor&gt; with the built-in toolbar</h2>
      <div className="card">
        <SmoothEditor
          ref={editor}
          id="body"
          value={html}
          onChange={setHtml}
          labels={lang}
          outputMode={mode}
          readOnly={readOnly}
          theme={theme}
          uploadImage={upload}
          placeholder={PLACEHOLDER[lang]}
          minHeight={240}
          onBlur={() => setStatus(`Blur at ${new Date().toLocaleTimeString()}`)}
        />
        <div className="actions">
          <button type="button" onClick={() => setStatus(`getHtml(): ${editor.current?.getHtml().length ?? 0} characters`)}>
            getHtml()
          </button>
          <button type="button" onClick={() => editor.current?.focus()}>
            focus()
          </button>
          {/* A new value replaces the content (no onChange follows). */}
          <button type="button" onClick={() => setHtml(INITIAL)}>
            Reset the value
          </button>
          <span className="status" role="status">
            {status}
          </span>
        </div>
      </div>
      <h2 className="label">The value (onChange)</h2>
      <pre className="output">{html}</pre>
    </>
  );
}

/**
 * A React toolbar in adopt mode (toolbar={ref}) and a React Link dialog through onOpenDialog; the other dialogs are
 * the built-in ones. The toolbar mode and whether onOpenDialog is given are fixed at mount.
 */
function CustomEditor({ lang, mode, readOnly, theme, upload }: EditorOptions) {
  const labels = locales[lang];
  const [html, setHtml] = useState('<p>A React toolbar and a React Link dialog. Select a word and press Link.</p>');
  const toolbar = useRef<HTMLDivElement>(null);
  const editor = useRef<SmoothEditorHandle>(null);
  const opened = useRef(0);
  const [link, setLink] = useState<{ id: number; href: string; ctx: DialogContext<'link'> } | null>(null);

  // Return true for the dialogs this component renders.
  const onOpenDialog: OnOpenDialog = (type, attrs, ctx) => {
    if (type !== 'link') return false;
    setLink({ id: ++opened.current, href: attrs.href, ctx });
    return true;
  };

  const closeLink = useCallback((restoreFocus: boolean) => {
    setLink(null);
    if (restoreFocus) editor.current?.focus();
  }, []);

  return (
    <>
      <h2 className="label">A React toolbar and a React Link dialog</h2>
      <div className="card custom-editor">
        {/* The frame is this component's (adopt mode has no built-in frame); <SmoothEditor> sets the theme's
            variables on its own wrapper, inside it. */}
        <div className="se-editor">
          <Toolbar toolbarRef={toolbar} labels={labels} hidden={readOnly} />
          <SmoothEditor
            ref={editor}
            className="se-editor__host"
            toolbar={toolbar}
            onOpenDialog={onOpenDialog}
            value={html}
            onChange={setHtml}
            labels={lang}
            outputMode={mode}
            readOnly={readOnly}
            theme={theme}
            uploadImage={upload}
          />
        </div>
      </div>
      {link && <LinkDialog key={link.id} href={link.href} ctx={link.ctx} labels={labels} onClose={closeLink} />}
      <pre className="output">{html}</pre>
    </>
  );
}
