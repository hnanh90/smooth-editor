# @hnanh90/smooth-editor

A block-based rich text editor for the web, without a framework: badges, callouts, steps, image grids, sliders, media (image and text) and tables, next to headings, lists, links and quotes. It writes clean HTML, with `se-*` classes or with the styles inlined, and loading that HTML back gives the same HTML again. The editing core is [Tiptap](https://tiptap.dev).

This package is the core: `createEditor()`, the `<smooth-editor>` custom element, standalone builds for plain HTML and CDNs, TypeScript types, and the sanitizer allow-list. For React see [`@hnanh90/smooth-editor-react`](https://www.npmjs.com/package/@hnanh90/smooth-editor-react); for Blazor, the `SmoothEditor` package on [NuGet](https://www.nuget.org/packages/SmoothEditor).

```bash
npm i @hnanh90/smooth-editor
```

## `createEditor`

```js
import '@hnanh90/smooth-editor/styles/smooth-content.css';
import '@hnanh90/smooth-editor/styles/smooth-editor.css';
import { createEditor } from '@hnanh90/smooth-editor';

const editor = createEditor(document.querySelector('#editor'), {
  html: '<p>Hello</p>',
  onChange: (html) => console.log(html),
});
```

## `<smooth-editor>`

A form-associated custom element: it posts its HTML under `name`, and works with Vue (`v-model`), Angular (a `ControlValueAccessor` directive) and any framework that binds DOM properties and events.

```js
import '@hnanh90/smooth-editor/element';   // registers the tag
```

```html
<form method="post">
  <smooth-editor name="body" value="&lt;p&gt;Hello&lt;/p&gt;"></smooth-editor>
</form>
```

## From a CDN

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@hnanh90/smooth-editor@0.1.0/dist/styles/smooth-content.css">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@hnanh90/smooth-editor@0.1.0/dist/styles/smooth-editor.css">
<script type="module" src="https://cdn.jsdelivr.net/npm/@hnanh90/smooth-editor@0.1.0/dist/standalone/element.js"></script>
```

## Entries

| Entry | What it gives you |
|---|---|
| `@hnanh90/smooth-editor` | `createEditor()`, `defineSmoothEditor()`, `locales`, `DEFAULT_THEME`, `themeToCssVariables()`, `contentPolicy`, `safeUrl()`, `safeLinkUrl()` |
| `@hnanh90/smooth-editor/element` | Registers `<smooth-editor>` on import |
| `@hnanh90/smooth-editor/standalone` | The main entry as one self-contained file |
| `@hnanh90/smooth-editor/standalone/element` | Registers `<smooth-editor>` from the standalone build |
| `@hnanh90/smooth-editor/policy` | The sanitizer allow-list and the sanitize-html and DOMPurify adapters (no DOM) |
| `@hnanh90/smooth-editor/content` | `enhanceSliders()`, for pages that show content |
| `@hnanh90/smooth-editor/locales/en`, `/locales/vi` | The built-in UI texts |
| `@hnanh90/smooth-editor/styles/smooth-content.css`, `/styles/smooth-editor.css` | The stylesheets |
| `@hnanh90/smooth-editor/vue` | Types only, for typed Vue templates |

## Documentation

The full documentation is in the [README on GitHub](https://github.com/hnanh90/smooth-editor#readme):

- [JavaScript](https://github.com/hnanh90/smooth-editor#javascript): options, the editor instance, your own toolbar and dialogs, CDN use, and showing content
- [Web Component](https://github.com/hnanh90/smooth-editor#web-component), [TypeScript](https://github.com/hnanh90/smooth-editor#typescript), [Vue](https://github.com/hnanh90/smooth-editor#vue), [React](https://github.com/hnanh90/smooth-editor#react) and [Angular](https://github.com/hnanh90/smooth-editor#angular)
- [Output modes](https://github.com/hnanh90/smooth-editor#output-modes) and [Theming](https://github.com/hnanh90/smooth-editor#theming)
- [Sanitizing](https://github.com/hnanh90/smooth-editor#sanitizing-net--node): sanitize the HTML on your server before you store it
- [Browser support](https://github.com/hnanh90/smooth-editor#browser-support), and the [CHANGELOG](https://github.com/hnanh90/smooth-editor/blob/main/CHANGELOG.md)

## License

[Apache License 2.0](https://github.com/hnanh90/smooth-editor/blob/main/LICENSE). The standalone builds bundle Tiptap, ProseMirror and a few small libraries (MIT); their notices are in `dist/THIRD-PARTY-NOTICES.md` in this package.
