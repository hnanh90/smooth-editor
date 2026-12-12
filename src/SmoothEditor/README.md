# SmoothEditor

A block-based rich text editor for Blazor Server and Blazor Web Apps that use server rendering, on .NET 10. It writes clean, predictable HTML, either with `se-*` classes or with the styles inlined, and comes with badge, callout, steps, image grid, slider, media (image and text) and table blocks, next to headings, lists, links and quotes. The editing core is [Tiptap](https://tiptap.dev) (MIT), bundled into the package: your app needs no npm and no other NuGet package.

```powershell
dotnet add package SmoothEditor
```

## Set up

In `App.razor` (or your layout), add the two stylesheets, and optionally the slider script for pages that show content:

```html
<head>
  …
  <link rel="stylesheet" href="@Assets["_content/SmoothEditor/smooth-content.css"]" />  <!-- every page that shows content -->
  <link rel="stylesheet" href="@Assets["_content/SmoothEditor/smooth-editor.css"]" />   <!-- pages with the editor -->
  <ImportMap />
</head>
<body>
  …
  <script src="_framework/blazor.web.js"></script>
  <script src="@Assets["_content/SmoothEditor/smooth-content.js"]" defer></script>     <!-- optional: slider buttons, dots, autoplay -->
</body>
```

In `_Imports.razor`, add:

```razor
@using Smooth
```

## Write and display

The editor needs an interactive render mode:

```razor
@rendermode InteractiveServer

<SmoothEditor @ref="_editor" @bind-Value="_article.Body" Placeholder="Start writing…" />
<button @onclick="SaveAsync">Save</button>

@code {
    private SmoothEditor? _editor;

    private async Task SaveAsync()
    {
        // Value updates 300 ms after typing stops and on blur. Flush before saving:
        _article.Body = await _editor!.GetHtmlAsync();
        // Sanitize it on the server before you store it (see Sanitizing).
        …
    }
}
```

To show saved content, in any render mode, including static SSR:

```razor
<SmoothContent Html="@article.Body" />
```

`SmoothContent` does not sanitize the HTML: pass HTML that you sanitized when you saved it. `SmoothContentPolicy` holds the allow-list the editor produces, to configure your sanitizer.

## Documentation

The full documentation is in the [README on GitHub](https://github.com/hnanh90/smooth-editor#readme):

- [Blazor](https://github.com/hnanh90/smooth-editor#blazor): [Set up](https://github.com/hnanh90/smooth-editor#set-up), the [parameters and keyboard notes](https://github.com/hnanh90/smooth-editor#write) (image upload, labels, blocks, read-only), [Display](https://github.com/hnanh90/smooth-editor#display) and the [Limitations](https://github.com/hnanh90/smooth-editor#limitations)
- [Output modes](https://github.com/hnanh90/smooth-editor#output-modes): classes or inline styles
- [Theming](https://github.com/hnanh90/smooth-editor#theming): `SmoothTheme`, the `--se-*` variables and restyling the toolbar and dialogs
- [Sanitizing](https://github.com/hnanh90/smooth-editor#sanitizing-net--node): never trust HTML from the browser; an example with HtmlSanitizer
- [Browser support](https://github.com/hnanh90/smooth-editor#browser-support), and the [CHANGELOG](https://github.com/hnanh90/smooth-editor/blob/main/CHANGELOG.md)

The same editor is on npm for other platforms: `@hnanh90/smooth-editor` (JavaScript and Web Component, for Vue and Angular too) and `@hnanh90/smooth-editor-react`.

## License

[Apache License 2.0](https://github.com/hnanh90/smooth-editor/blob/main/LICENSE). The package bundles Tiptap, ProseMirror and a few small libraries (MIT); their notices are in `THIRD-PARTY-NOTICES.md` in this package.
