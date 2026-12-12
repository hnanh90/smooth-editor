# @hnanh90/smooth-editor-react

`<SmoothEditor>`: a React component over [`@hnanh90/smooth-editor`](https://www.npmjs.com/package/@hnanh90/smooth-editor), a block-based rich text editor that writes clean HTML (badges, callouts, steps, image grids, sliders, media, tables). It works with React 18 and 19, under `StrictMode` and in server-rendered apps (a Client Component in Next.js).

`react`, `react-dom` and `@hnanh90/smooth-editor` are peer dependencies, so install all of them:

```bash
npm i @hnanh90/smooth-editor-react @hnanh90/smooth-editor
```

```tsx
import '@hnanh90/smooth-editor/styles/smooth-content.css';
import '@hnanh90/smooth-editor/styles/smooth-editor.css';
import { useState } from 'react';
import { SmoothEditor } from '@hnanh90/smooth-editor-react';

export function ArticleBody() {
  const [html, setHtml] = useState('<p>Hello</p>');
  return <SmoothEditor value={html} onChange={setHtml} labels="en" placeholder="Start writing…" minHeight={320} />;
}
```

`onChange` receives the HTML once the user pauses typing. Sanitize it on your server before you store it.

## Documentation

The full documentation is in the [README on GitHub](https://github.com/hnanh90/smooth-editor#readme):

- [React](https://github.com/hnanh90/smooth-editor#react): the value, the props, your own toolbar and dialogs, SSR and Next.js, and using `<smooth-editor>` directly in React 19
- [JavaScript](https://github.com/hnanh90/smooth-editor#javascript) and [TypeScript](https://github.com/hnanh90/smooth-editor#typescript): the options and types of the core
- [Output modes](https://github.com/hnanh90/smooth-editor#output-modes) and [Theming](https://github.com/hnanh90/smooth-editor#theming)
- [Sanitizing](https://github.com/hnanh90/smooth-editor#sanitizing-net--node) and [Browser support](https://github.com/hnanh90/smooth-editor#browser-support)
- The [CHANGELOG](https://github.com/hnanh90/smooth-editor/blob/main/CHANGELOG.md)

## License

[Apache License 2.0](https://github.com/hnanh90/smooth-editor/blob/main/LICENSE). See the `NOTICE` file in this package.
