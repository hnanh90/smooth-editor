# SmoothEditor

A block-based rich text editor for the web, with first-class support for Blazor. The editing core is [Tiptap](https://tiptap.dev) (MIT). The NuGet package and the standalone builds bundle it, so a Blazor app needs no npm.

It writes clean, predictable HTML, either with `se-*` classes or with the styles inlined, and it comes with these blocks:

| Block | Output |
|---|---|
| Badge | `<span class="se-badge se-badge--success">…</span>` (inline pill) |
| Callout | `<aside class="se-callout se-callout--info">…</aside>` |
| Steps | `<ol class="se-steps"><li class="se-step"><div class="se-step__title">…</div><p>…</p></li></ol>` |
| Image grid | `<div class="se-image-grid se-image-grid--cols-3"><figure class="se-figure">…</figure></div>` |
| Slider | `<div class="se-slider" data-ratio="16/9" data-autoplay="5000"><div class="se-slider__track"><figure class="se-slide">…` |
| Media (image + text) | `<div class="se-media se-media--left se-media--md"><figure class="se-media__image"><img …></figure><div class="se-media__body">…</div></div>` |
| Table | `<table class="se-table">…</table>` (data), or `<table class="se-table se-table--layout">…</table>` (columns: no borders, stacked on phones) |

Headings (H2–H4), bold, italic, underline, strike, inline code, links, lists, quotes and dividers are built in.

## Packages

| Package | What it is | Install |
|---|---|---|
| [`SmoothEditor`](https://www.nuget.org/packages/SmoothEditor) (NuGet) | `<SmoothEditor>` and `<SmoothContent>` for Blazor Server and Blazor Web Apps, and the sanitizer allow-list for C#. See [Blazor](#blazor). | `dotnet add package SmoothEditor` |
| [`@hnanh90/smooth-editor`](https://www.npmjs.com/package/@hnanh90/smooth-editor) (npm) | The framework-free core: `createEditor()`, the `<smooth-editor>` custom element, standalone and CDN builds, TypeScript types, the sanitizer allow-list and adapters (`/policy`), and the slider script for public pages (`/content`). See [JavaScript](#javascript), [Web Component](#web-component) and [TypeScript](#typescript). | `npm i @hnanh90/smooth-editor` |
| [`@hnanh90/smooth-editor-react`](https://www.npmjs.com/package/@hnanh90/smooth-editor-react) (npm) | `<SmoothEditor>`, a React component over `createEditor()`. See [React](#react). | `npm i @hnanh90/smooth-editor-react @hnanh90/smooth-editor` |

Vue and Angular have no package of their own: they use `<smooth-editor>` directly. See [Vue](#vue) (with `v-model`) and [Angular](#angular) (with a `ControlValueAccessor` directive you copy). To sanitize what the editor saves, see [Sanitizing (.NET / Node)](#sanitizing-net--node).

All three packages share one version number. While it is 0.x, a minor release may still change the public API (see [Versioning and releases](#versioning-and-releases)).

> **Not published yet.** 0.1.0 is the first release and is not on NuGet or npm yet, so the install commands above work only after it is out. Until then, build the packages from this repository: [Try an unreleased build](CONTRIBUTING.md#try-an-unreleased-build) in CONTRIBUTING shows how.

## Blazor

The editor targets Blazor Server and Blazor Web Apps that use server rendering, on .NET 10. The package bundles the editor, so your app needs no npm.

### Install

```powershell
dotnet add package SmoothEditor
```

The package has no NuGet dependencies: it uses the ASP.NET Core shared framework that your app already references.

### Set up

In `App.razor` (or your layout), add:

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

`smooth-content.js` labels the slider buttons for screen readers in the language of the nearest `lang` attribute: Vietnamese for `vi` or `vi-*`, English otherwise.

In `_Imports.razor`, add:

```razor
@using Smooth
```

### Write

The editor needs an interactive render mode:

```razor
@rendermode InteractiveServer

<SmoothEditor @ref="_editor"
              @bind-Value="_article.Body"
              Labels="SmoothEditorLabels.Vietnamese"
              Placeholder="Bắt đầu viết…"
              OnUploadImage="UploadAsync" />

<button @onclick="SaveAsync">Save</button>

@code {
    private SmoothEditor? _editor;

    private async Task SaveAsync()
    {
        // Value updates 300 ms after typing stops and on blur. Flush before saving:
        _article.Body = await _editor!.GetHtmlAsync();
        _article.Body = _sanitizer.Sanitize(_article.Body);   // always sanitize on the server, see Sanitizing
        …
    }

    private async Task<string?> UploadAsync(IBrowserFile file)
    {
        // Optional: resize large photos in the browser before they are sent (GIFs would lose their animation).
        if (file.ContentType is "image/jpeg" or "image/png" or "image/webp")
            file = await file.RequestImageFileAsync(file.ContentType, 1600, 1600);
        // Store the file and return its public URL (https://… or /path); return null if it failed.
        …
    }
}
```

`MaxUploadBytes` applies to the file the user picked, before your handler runs (so before any resizing). Raise it if you resize large photos, and pass your own limit to `OpenReadStream`.

| Parameter | Default | |
|---|---|---|
| `Value` / `ValueChanged` | | Supports `@bind-Value`. Works inside `EditForm`. |
| `OutputMode` | `Classes` | `Classes` or `Inline`, see [Output modes](#output-modes). |
| `Blocks` | `SmoothBlocks.All` | For example `SmoothBlocks.Badge \| SmoothBlocks.Steps`. |
| `Theme` | `null` | A `SmoothTheme`, see [Theming](#theming). |
| `Labels` | English | `SmoothEditorLabels.Vietnamese`, or your own: `SmoothEditorLabels.English with { Badge = "Tag" }`. |
| `Placeholder` | | |
| `ReadOnly` | `false` | |
| `MinHeight` | `240px` | |
| `ChangeDelay` | `300` | Milliseconds after the last keystroke before `ValueChanged` fires. |
| `OnUploadImage` | `null` | Turns on **Upload** in the image grid, slider and media dialogs; the handler gets a real `IBrowserFile` (so `RequestImageFileAsync` works). |
| `MaxUploadBytes` | 10 MB | Checked on the picked file, before your handler. |
| `RequireAltText` | `true` | The image dialogs refuse images that have no alt text. |
| `MaxHtmlBytes` | 2 MB | The HTML is read back as a stream, so large articles never hit the SignalR message limit. |
| `Class` | | Goes on the wrapper `div.se-editor-root` (with any other attribute you add); the editor frame inside is `.se-editor`. |

Keyboard and editing notes:

- **Steps:** press Enter at the end of a step title to move to its description. **Ctrl/Cmd + Enter** adds a new step. The toolbar shows **+ Step** and **− Step** while the cursor is in a step.
- **Image grid, slider and badge:** double-click the block, or use its **Edit** button, to open the dialog.
- **Media (image + text):** the image sits on the left by default (right is a dialog option) and stacks above the text on narrow screens. Edit the image with the block's **Edit** button, or press the toolbar button while the cursor is inside the block. The text beside the image is normal content (headings, paragraphs, lists). To leave the block and keep writing (or insert a second one), press **Enter** on an empty last line, press **Ctrl/Cmd + Enter**, or use **Write below** in the toolbar. The dialog's **Remove** deletes the image and its text.
- **Resizing one image:** set the image grid to **1 column** and pick a width (100, 75, 50 or 25 %) and an alignment (left, centered, right) in its dialog. On phones it is always full width. For an image beside text, use Media, which has three sizes.
- **Table:** the **Table** button opens a dialog:
  - style (**Table** or **Columns**), columns, rows and header row;
  - **Columns** has no borders, cells of equal width side by side, stacked on phones;
  - for an image with a label and a list, put an Image grid (it starts with 1 column in a cell), a Badge and a list in each cell;
  - inside a table, the same button changes the style and the header row;
  - the toolbar also shows row and column controls while the cursor is in a table.
- **Inserting next to a block:** when a block (an image grid, a slider) or a badge is selected, a block inserted from a dialog goes after it instead of replacing it (after a badge, the paragraph is split there). A new image grid or slider at the end of a table cell (or of the article) gets an empty line under it, with the cursor there.
- **Dialogs:** Enter in a text field saves, Esc cancels. Editing an existing link shows **Remove** to unlink it.

### Display

```razor
<SmoothContent Html="@article.Body" />
```

`SmoothContent` works in every render mode, including static SSR. It does **not** sanitize the HTML; pass HTML that you sanitized when you saved it.

### Limitations

- The editor runs only in an interactive server render mode. Blazor WebAssembly is not supported by the package. To try it, reference the project instead of the NuGet package (see [Try an unreleased build](CONTRIBUTING.md#try-an-unreleased-build)) and replace the `FrameworkReference` in `SmoothEditor.csproj` with a `Microsoft.AspNetCore.Components.Web` package reference; a NuGet package cannot be changed that way.
- `Blocks` changes after start only narrow the toolbar; blocks that were not loaded at start stay unavailable.
- `ChangeDelay` is read at start.
- If a dialog closes while an upload runs, the upload already in your handler finishes and its file may stay stored unused.
- Images are referenced by URL. Where files are stored is up to your `OnUploadImage`.
- Column tables (**Columns** style): in **Inline** output they wrap by width (each column at least 180px) instead of stacking at a fixed phone width; they ignore merged cells (each cell takes one equal column); image-grid breakpoints follow the screen width, not the cell; screen readers still announce them as tables. A table inside a table only comes from pasted HTML. Tab in the last cell adds a row.
- Image and link URLs must use an ASCII host name: write internationalised domain names in their `xn--` form (`https://xn--bcher-kva.example/`, not `https://bücher.example/`). In pasted or loaded HTML, a link whose URL does not follow this rule becomes plain text, and an image with such a URL is removed.

## Output modes

- **`Classes`** (recommended): smallest HTML. The page that shows the content loads `smooth-content.css`, so changing that file (or the theme) restyles every article at once.
- **`Inline`**: each element also gets a `style` attribute, so the HTML keeps its look where your CSS is not loaded (another site, a newsletter, a CMS). It keeps the classes too, so the HTML can still be edited. Some details are simplified because inline styles cannot use media queries or `::before`: steps fall back to plain numbers, and slider buttons need `smooth-content.js`. A theme change only affects content saved after the change.

In JavaScript, pass `outputMode: 'classes'` or `'inline'` to `createEditor()` (or set the `output-mode` attribute of `<smooth-editor>`); `setOptions({ outputMode })` switches a running editor, and `getHtml()` then returns the other mode.

## Theming

```csharp
var theme = new SmoothTheme
{
    Text = "#2b1d14",
    Accent = "#8a4b20",
    Radius = "6px",
    Font = "'Be Vietnam Pro', sans-serif",
    Variants = new()
    {
        ["success"] = new() { Bg = "#e7efe1", Fg = "#2c4a34", Border = "#c8d9bd" },
    },
};
```

```razor
<SmoothEditor Theme="theme" … />
<SmoothContent Theme="theme" … />
```

Leave a value `null` to keep the default. In class mode, the theme becomes `--se-*` CSS variables. You can also set those variables in your own CSS, on `.se-content` or on any parent element:

```css
.article-body { --se-accent: #8a4b20; --se-radius: 6px; }
```

The variant names are `neutral`, `note`, `info`, `success`, `warning`, `danger` and `accent`. Badges use all of them except `note`; callouts use `info`, `success`, `warning`, `danger` and `note`.

The Blazor editor applies `Theme` to its editor frame (`.se-editor`) inside the wrapper.

To restyle the editor chrome (toolbar and dialogs), override the `--se-ui-*` variables (and `--se-*` for the content) on `.se-editor` or any parent element, such as the Blazor wrapper through `Class`. The defaults are declared on `:root`, so values on `body`, `.se-editor` or the wrapper always win. An override on `:root` itself has the same specificity, so it must come after `smooth-editor.css` (the later rule wins; an `html { … }` rule always loses). Dialogs are added to `document.body`, outside the editor, so they copy the values the editor resolves when they open; the badge preview in the dialog follows the theme too. To restyle the dialogs only, set the variables on `.se-dialog`. Set `--se-ui-z` (default `2000`) on `:root`, a parent or `.se-editor` when the dialog must appear above your own modals.

Selectors that go through a parent (`.dark .se-dialog-backdrop`) do not reach a dialog on `document.body`. JavaScript hosts can pass `dialogContainer` to mount dialogs inside their own scope.

In JavaScript, the same theme is a plain object (every key optional; a value that is unsafe in CSS, such as one with `;` or `{`, is ignored):

```js
const theme = {
  text: '#2b1d14',
  accent: '#8a4b20',
  radius: '6px',
  font: "'Be Vietnam Pro', sans-serif",
  variants: { success: { bg: '#e7efe1', fg: '#2c4a34', border: '#c8d9bd' } },
};

createEditor(element, { theme });       // or the `theme` property of <smooth-editor>
```

`themeToCssVariables(theme)` returns the same `--se-*` variables as a `style` string, for a page of your own that shows content: `<div class="se-content" style="…">`. The keys are `text`, `muted`, `border`, `borderStrong`, `surface`, `surfaceAlt`, `accent`, `radius`, `font`, `monoFont`, `gap` and `variants`; `DEFAULT_THEME` holds the defaults.

## JavaScript

`@hnanh90/smooth-editor` is the editor without Blazor: the same blocks, toolbar, dialogs and HTML output, behind `createEditor(element, options)`. It is plain ES modules and needs no framework. The [Web Component](#web-component), [React](#react), [Vue](#vue) and [Angular](#angular) sections build on it.

### Install and styles

```bash
npm i @hnanh90/smooth-editor
```

```js
import '@hnanh90/smooth-editor/styles/smooth-content.css';  // the look of the content: every page that shows or edits it
import '@hnanh90/smooth-editor/styles/smooth-editor.css';   // the toolbar, the dialogs and the frame: pages with the editor
import { createEditor } from '@hnanh90/smooth-editor';
```

Importing a module touches no DOM, so it is safe in server-rendered code; the editor builds its DOM when you create it. The package has these entries (each with TypeScript types):

| Entry | What it gives you |
|---|---|
| `@hnanh90/smooth-editor` | `createEditor()`, `defineSmoothEditor()`, `locales`, `DEFAULT_THEME`, `themeToCssVariables()`, `contentPolicy`, `safeUrl()`, `safeLinkUrl()` |
| `@hnanh90/smooth-editor/element` | Registers `<smooth-editor>` on import (see [Web Component](#web-component)) |
| `@hnanh90/smooth-editor/standalone` | The same as the main entry, as one self-contained file (Tiptap included) |
| `@hnanh90/smooth-editor/standalone/element` | Registers `<smooth-editor>` from the standalone build |
| `@hnanh90/smooth-editor/policy` | The sanitizer allow-list and the adapters for sanitize-html and DOMPurify, with no DOM and no Tiptap (see [Sanitizing](#sanitizing-net--node)) |
| `@hnanh90/smooth-editor/content` | `enhanceSliders()` and `contentLocales`, for pages that show content |
| `@hnanh90/smooth-editor/locales/en`, `/locales/vi` | One built-in set of UI texts each |
| `@hnanh90/smooth-editor/styles/smooth-content.css`, `/styles/smooth-editor.css` | The two stylesheets |
| `@hnanh90/smooth-editor/vue` | Types only, for typed Vue templates (see [Vue](#vue)) |

### Create an editor

```js
import { createEditor } from '@hnanh90/smooth-editor';

const editor = createEditor(document.querySelector('#editor'), {
  html: storedHtml,                       // the initial content
  labels: 'vi',                           // 'en' (default) or 'vi', or your own texts
  placeholder: 'Start writing…',
  minHeight: 320,
  onChange: (html) => saveDraft(html),    // after the user pauses for changeDelay, and on blur
});

const html = editor.getHtml();            // the current HTML, in the chosen output mode
editor.destroy();                         // removes the editor from the element
```

`createEditor` throws when the element is not an `Element` or already hosts an editor. Sanitize the HTML on your server before you store it (see [Sanitizing](#sanitizing-net--node)). `samples/web/vanilla/index.html` is a complete page.

### Options

| Option | Default | |
|---|---|---|
| `html` | empty | The initial HTML. |
| `outputMode` | `'classes'` | `'classes'` or `'inline'`, see [Output modes](#output-modes). |
| `blocks` | every block | An array of `badge`, `callout`, `steps`, `imageGrid`, `slider`, `table`, `media`. Unknown names are dropped. The blocks load at start; later changes only narrow the toolbar. |
| `placeholder` | none | |
| `theme` | default theme | A partial theme, see [Theming](#theming). |
| `labels` | `'en'` | `'en'`, `'vi'`, or an object of texts merged over English (`{ ...locales.vi, save: 'Lưu' }`). |
| `readOnly` | `false` | |
| `minHeight` | none | Built-in toolbar only: a number (px) or a CSS length, set as `--se-min-height` on the frame. A value that fails the theme's safety rule is ignored. |
| `changeDelay` | `300` | Milliseconds between the last edit and `onChange`. |
| `toolbar` | `'builtin'` | `'builtin'`, `false` (no toolbar) or your own toolbar element (see below). Fixed at start. |
| `dialogContainer` | `document.body` | Where the built-in dialogs mount. Mount them inside your own scope to reach them with selectors such as `.dark .se-dialog-backdrop`. |
| `uploadImage` | none | `(file, { signal }) => url`. Turns on **Upload** in the image grid, slider and media dialogs. Return a URL (`https://…` or `/path`) or `null` when it failed; `signal` aborts when the dialog closes. |
| `requireAltText` | `true` | The image dialogs refuse images that have no alt text. |
| `maxUploadBytes` | 10 MB | Checked on the picked file, before `uploadImage`. |
| `onOpenDialog` | none | Shows your own dialogs, see below. Fixed at start. |
| `onChange(html)`, `onDirty()`, `onFocus()`, `onBlur()` | none | `onDirty` runs just before `onChange`. Neither runs for `setHtml()`. Fixed at start. |

`setOptions()` changes `outputMode`, `theme`, `readOnly`, `labels`, `placeholder`, `blocks`, `minHeight`, `changeDelay` (from the next edit), `dialogContainer` (from the next dialog), `requireAltText`, `maxUploadBytes` and `uploadImage` on a running editor. Other keys are ignored.

### The editor instance

| Method | |
|---|---|
| `getHtml()` | The current HTML (`''` for an empty document). |
| `setHtml(html)` | Replaces the content. It fires no `onChange`, drops a pending change and closes an open dialog. |
| `setOptions(options)` | See above. |
| `run(command, arg)` | Runs a toolbar command (`'bold'`, `'heading'` with `2`, `3` or `4`, `'undo'`, …). Returns `false` when it did not apply. |
| `openDialog(type)` | Opens the dialog for `link`, `badge`, `imageGrid`, `slider`, `media` or `table`, as the toolbar button does. Tables are inserted this way. |
| `focus()` | |
| `destroy()` | Idempotent. After it, every method does nothing (or returns `''` or `false`). |

### Your own toolbar and dialogs

**Toolbar.** Pass `toolbar: element` to adopt markup you render yourself (a framework template, for example): buttons with `data-se-cmd` (a command) or `data-se-dialog` (a dialog type), `data-se-arg`, `data-se-active` (the state that sets `is-active` and `aria-pressed`) and `data-se-when` (the state that shows the element). The editor wires the clicks and keeps `is-active`, `aria-pressed` and `hidden` up to date, so do not set those yourself. With an adopted toolbar there is no built-in frame: wrap the toolbar and the editor element in your own `div.se-editor`. The [React](#react) and [Vue](#vue) sections show it in a framework, and `samples/web/react/src/Toolbar.tsx` has the full list of buttons.

**Dialogs.** `onOpenDialog(type, attrs, ctx)` receives each dialog before the built-in one opens. Return `true` when you show your own; any other return opens the built-in dialog. Call `ctx.apply(values)`, `ctx.remove()` or `ctx.cancel()`, and close your dialog when `ctx.signal` aborts:

```js
createEditor(element, {
  onOpenDialog(type, attrs, ctx) {
    if (type !== 'link') return false;   // the other types open the built-in dialogs
    openMyLinkDialog(attrs.href, (href) => ctx.apply({ href }), () => ctx.cancel(), ctx.signal);
    return true;
  },
});
```

The types are `link`, `badge`, `imageGrid`, `slider`, `media` and `table`. A `table` dialog receives `{ layout, columns, rows, header }` when inserting, and `{ layout, header }` when editing (where `header` may be left out to keep the first row as it is). A link `href` has to pass `safeLinkUrl()` or the link is removed, and image URLs have to pass `safeUrl()`. [TypeScript](#typescript) shows the typed form.

### CDN and plain HTML

Without a bundler, load the standalone build from a CDN or from your own server. These files are self-contained, so one script tag is enough:

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@hnanh90/smooth-editor@0.1.0/dist/styles/smooth-content.css">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@hnanh90/smooth-editor@0.1.0/dist/styles/smooth-editor.css">

<div id="editor"></div>
<script type="module">
  import { createEditor } from 'https://cdn.jsdelivr.net/npm/@hnanh90/smooth-editor@0.1.0/dist/standalone/smooth-editor.js';
  createEditor(document.querySelector('#editor'), { html: '<p>Hello</p>' });
</script>
```

For a `<smooth-editor>` tag instead, load `dist/standalone/element.js` (see [Web Component](#web-component)). Pin the version, as above: a CDN URL without a version always serves the newest release.

### Display content

A page that only shows saved content loads `smooth-content.css` and wraps the HTML in `.se-content`. This is what `<SmoothContent>` does in Blazor. Sanitize the HTML when you save it; the page does not.

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@hnanh90/smooth-editor@0.1.0/dist/styles/smooth-content.css">
<script src="https://cdn.jsdelivr.net/npm/@hnanh90/smooth-editor@0.1.0/dist/standalone/smooth-content.js" defer></script>

<article class="se-content">…the saved HTML…</article>
```

Sliders are swipeable strips without JavaScript. `smooth-content.js` is optional: it adds previous and next buttons, dots and autoplay to every `.se-slider`, labelled in the language of the nearest `lang` attribute (Vietnamese for `vi` and `vi-*`, English otherwise), and it follows content that is added later. With a bundler, import `enhanceSliders` instead:

```js
import { enhanceSliders } from '@hnanh90/smooth-editor/content';
enhanceSliders();                       // the whole document, or enhanceSliders(element)
```

`enhanceSliders()` runs once, when you call it; it does not watch the page, unlike `smooth-content.js`. Call it again (with the element that holds the new content) after you add content later: a slider that is already enhanced is skipped, so calling it twice is safe.

In inline mode the content needs no stylesheet, but slider buttons still need this script.

## Web Component

`<smooth-editor>` is a custom element over `createEditor()`, for plain HTML pages, server-rendered forms (any backend) and frameworks that bind to DOM properties and events. It uses light DOM: the toolbar and the editing surface are its own children, so your stylesheets and `--se-*` / `--se-ui-*` overrides reach them. It leaves children you put in it alone, but removes the dead `.se-editor` frames that `cloneNode()` copies from a live editor (a page snapshot cache does this), so a clone shows one editor. Custom elements have no cloning hook, so a clone starts from its `value` attribute, not from the original's current value. See `samples/web/vanilla/element.html`.

Load it in one of three ways:
- **Plain HTML:** the two stylesheets plus `<script type="module" src=".../standalone/element.js"></script>`. That file imports the standalone build next to it.
- **Bundlers:** `import '@hnanh90/smooth-editor/element'`. It imports the package's main entry, so the page has one copy of the core.
- **Manually:** `defineSmoothEditor()` from the main entry registers the tag and returns its constructor. It is safe to call more than once, and it does nothing (returns `null`) where there is no `customElements`, as under SSR. Importing the main entry never registers anything.

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@hnanh90/smooth-editor@0.1.0/dist/styles/smooth-content.css">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@hnanh90/smooth-editor@0.1.0/dist/styles/smooth-editor.css">
<script type="module" src="https://cdn.jsdelivr.net/npm/@hnanh90/smooth-editor@0.1.0/dist/standalone/element.js"></script>

<form method="post" action="/articles/42">
  <smooth-editor name="body" locale="en" min-height="320px" placeholder="Start writing…"
                 value="&lt;h2&gt;Title&lt;/h2&gt;&lt;p&gt;Stored HTML, attribute-escaped by your template.&lt;/p&gt;"></smooth-editor>
  <button>Save</button>
</form>
```

| Attribute | Property | Notes |
|---|---|---|
| `name` | `name` | The form field name. |
| `value` | `defaultValue` | The initial value and the value a form reset returns to (HTML, attribute-escaped). After start it replaces the content only until the user edits it or a script sets `value`, as with `<input>`. |
| `output-mode` | `outputMode` | `classes` (default) or `inline`. |
| `blocks` | `blocks` | Block names separated by spaces or commas; absent means every block, `""` none. The property also takes an array. |
| `placeholder` | `placeholder` | |
| `locale` | `locale` | `en` or `vi` (`vi-VN` counts as `vi`; unknown codes give English). Without it, the nearest `lang` attribute decides. |
| `readonly` | `readOnly` | Still posted. |
| `disabled` | `disabled` | Read-only and not posted; a disabled `<fieldset>` does the same. |
| `min-height` | `minHeight` | A CSS length; a bare number is in px. |
| `change-delay` | `changeDelay` | Milliseconds before `input` fires (default 300). |

Every attribute applies live except `blocks`, which loads the blocks at the first start; later changes only narrow the toolbar. JavaScript-only properties: `value` (the current HTML; setting it fires no event, and setting the value the element last reported changes nothing, so a framework echoing it back keeps the cursor), `theme` (a partial theme object), `labels` (partial UI texts over the locale's own), `uploadImage(file, { signal })`, `requireAltText` (default `true`), `maxUploadBytes` (default 10 MB), `dialogContainer` and the read-only `form`. Methods: `focus()`, `run(command, arg)` and `openDialog(type)`.

Events, both `CustomEvent`s with `detail.html` (the same as `value`):
- `input` after a change, once the user pauses for `change-delay`.
- `change` when the editor loses focus, if the user changed the HTML since it got focus. Opening a dialog moves focus out of the editor, so `change` can fire then.

Setting `value` and a form reset fire no event. Changing `output-mode`, or `theme` in inline mode, re-serialises the HTML: that fires one `input` with the new HTML (so a bound model follows), but no `change` on the next blur unless the user edits.

Native `input` and `change` events from inside the editor (the editing surface, the toolbar `<select>`) stop at the element, so listeners on it or on its form see only its own events: listen on `<smooth-editor>`. Listeners in the capture phase on a parent still see them.

**Forms.** The editor HTML, in the chosen output mode, is posted under `name`; an empty editor posts an empty value. Reset returns to the `value` attribute (or empty), and the browser restores the value when the user comes back to the page where it supports form state restore. The form value updates after each change, on blur, and in the form's `submit` event, so a submit button, Enter or `form.requestSubmit()` while the user types includes the last keystrokes. `form.submit()` fires no `submit` event, and a script that builds `new FormData(form)` outside a submit, can miss up to `change-delay` ms of typing: call `form.requestSubmit()` instead of `form.submit()`, or read `el.value`. **Sanitize the posted HTML on the server**, as described in [Sanitizing](#sanitizing-net--node).

**Styling.** `smooth-editor.css` makes the tag a block and, until the script defines it, reserves the editor's height. Set `--se-min-height` on the element (not only `min-height`) for an exact reserve. `--se-*` and `--se-ui-*` work on the element or any parent; `theme` sets the content variables on the editor frame. Dialogs are added to `document.body` unless you set `dialogContainer` (keep it outside the form: the badge dialog has named radio buttons). In a shadow root, load both stylesheets in that shadow root, and in the document too for the dialogs (or use `dialogContainer`).

Limitations:
- Form posting needs form-associated custom elements: Chrome, Edge, Firefox, and Safari 16.4 or later. In older browsers the editor works but posts nothing.
- `blocks` is fixed at the first start (later changes only narrow the toolbar).
- A removed element is torn down at the first microtask after the removal: an open dialog closes, a running upload is cancelled, and a change still waiting for `change-delay` fires as `input`. Adding it back rebuilds the editor with the same content, attributes and properties, but without the undo history. Moving it keeps everything: in one DOM operation, with `moveBefore()`, or with `remove()` then `append()` synchronously (before any `await`; `el.remove(); await x; parent.append(el)` rebuilds).
- `labels` is the object of UI texts, not the list of associated `<label>` elements.
- A `<label for>` focuses the editor when clicked, but its text does not reach the editing surface as an accessible name yet.
- No `required` or validation yet; check the value in your `submit` handler.

## TypeScript

The package ships its own declarations: every entry has a `types` condition, so there is nothing else to install.

Requirements: TypeScript 5.1 or later (the declarations use `export type *`, from 5.0, and getter/setter pairs with unrelated types, from 5.1; the repository tests them with TypeScript 6.0), and `moduleResolution` set to `bundler`, `node16` or `nodenext`. With the legacy `node` (`node10`) setting only the main entry resolves: subpaths such as `/element`, `/policy` or `/locales/vi` get no types, because the package has no `typesVersions`.

```ts
import { createEditor, type OnOpenDialog, type SmoothEditorLabels } from '@hnanh90/smooth-editor';
import '@hnanh90/smooth-editor/element'; // registers <smooth-editor> and types it
import vi from '@hnanh90/smooth-editor/locales/vi';

const el = document.querySelector('smooth-editor')!; // SmoothEditorElement
el.addEventListener('input', (e) => saveDraft(e.detail.html)); // e: CustomEvent<{ html: string }>

const labels: SmoothEditorLabels = { ...vi, save: 'Lưu bài' };

const onOpenDialog: OnOpenDialog = (type, attrs, ctx) => {
  if (type !== 'link') return false; // other types open the built-in dialogs
  openMyLinkDialog(attrs.href, (href) => ctx.apply({ href }), () => ctx.cancel());
  return true;
};
createEditor(document.querySelector('#editor')!, { labels, onOpenDialog });
```

- **The element.** Importing `@hnanh90/smooth-editor/element` (or `/standalone/element`) types the tag: `document.createElement('smooth-editor')` and `querySelector('smooth-editor')` give a `SmoothEditorElement`, with every attribute property, `value`, `theme`, `labels`, `uploadImage`, … and `run()`/`openDialog()`. Its `input` and `change` listeners receive a `SmoothEditorChangeEvent` (`CustomEvent<{ html: string }>`); other events keep their DOM types. The main entry's types (`@hnanh90/smooth-editor` and `/standalone`) include the tag typing too, but importing those entries does not register the element: `/element` does (or `defineSmoothEditor()`). If you register the element another way, `import type {} from '@hnanh90/smooth-editor/element'` brings the tag typing only.
- **Dialogs.** In `onOpenDialog`, checking `type` narrows `attrs` and `ctx.apply()` to that dialog's values (`DialogAttrsMap` lists them: `link`, `badge`, `imageGrid`, `slider`, `media`, `table`). For `table`, `'columns' in attrs` tells an insert (`{ layout, columns, rows, header }`) from an edit (`{ layout, header }`).
- **Labels.** `SmoothEditorLabels` has every label key, each documented with its English text, so a `labels` object autocompletes. `@hnanh90/smooth-editor/locales/en` and `/locales/vi` give one built-in label set each (a frozen object) as a starting point. The main entry imports the same modules, so a page that uses both has one copy of the texts.
- **Generated types.** The label types (`SmoothEditorLabels`, `LocaleCode`, and `ContentLabels` and `ContentLocaleCode` of `/content`) and the value lists (`BlockName`, `VariantName`, `BadgeVariant`, `CalloutVariant`, `SliderRatio`, `MediaSide`, `MediaSize`, `ImageWidth`, `ImageAlign`) are generated from the same JSON as the C# side, so they always match the runtime.
- **Stylesheets.** `import '@hnanh90/smooth-editor/styles/smooth-editor.css'` has no types. TypeScript 6 checks side-effect imports by default (`noUncheckedSideEffectImports`), so add `/// <reference types="vite/client" />` with Vite, or a `declare module '*.css';` file.

## React

`@hnanh90/smooth-editor-react` is a React component over `createEditor()`: `<SmoothEditor>`, with the built-in toolbar and dialogs, or your own. It works with React 18 and 19 (the repository's tests run React 19; the sample was also checked with React 18.3), under `StrictMode` and in server-rendered apps. See `samples/web/react` (`npm run dev:react`).

`react`, `react-dom` (18 or later) and `@hnanh90/smooth-editor` are peer dependencies: install all of them, and import the stylesheets, `locales` and the core's types from `@hnanh90/smooth-editor`.

```tsx
import '@hnanh90/smooth-editor/styles/smooth-content.css';
import '@hnanh90/smooth-editor/styles/smooth-editor.css';
import { useRef, useState } from 'react';
import { SmoothEditor, type SmoothEditorHandle } from '@hnanh90/smooth-editor-react';

export function ArticleBody() {
  const [html, setHtml] = useState('<p>Hello</p>');
  const editor = useRef<SmoothEditorHandle>(null);
  return (
    <>
      <SmoothEditor ref={editor} value={html} onChange={setHtml} labels="vi" placeholder="Start writing…" minHeight={320} />
      <button type="button" onClick={() => editor.current?.focus()}>Edit</button>
    </>
  );
}
```

**The value.** Use `value` with `onChange` (controlled), or `defaultValue` (read at mount). `onChange` receives the HTML once the user pauses for `changeDelay` (300 ms by default; flushed on blur), and once after an `outputMode` or `theme` change re-serializes it. Setting `value` to the HTML `onChange` last reported changes nothing, so a parent that re-renders while the user types keeps the content and the cursor; any other value replaces the content, without an `onChange`. As with a controlled `<input>`, a parent that does not store the reported HTML and re-renders puts its own `value` back: if you only read the HTML (from `onChange` or the ref), use `defaultValue`.

| Props | When they apply |
|---|---|
| `outputMode`, `theme`, `labels`, `placeholder`, `readOnly`, `blocks`, `minHeight`, `changeDelay`, `dialogContainer`, `requireAltText`, `maxUploadBytes`, `uploadImage` | Live: the props that changed go to `setOptions()`. Objects and arrays (`theme`, `labels`, `blocks`) count as changed only when their values change, so a `theme={{ … }}` literal is fine; functions and elements count by identity. `blocks` loads the blocks at mount; a later value only narrows the toolbar. |
| `toolbar` | Fixed at mount: `'builtin'` (default), `false` (or `null`) for none, or a ref to your own toolbar element. |
| `onOpenDialog` | Whether it is given is fixed at mount; each call goes to the latest function. |
| `onChange`, `onDirty`, `onFocus`, `onBlur` | Always the latest function. |
| `id`, `className`, `style` | On the wrapper `div.se-editor-root`. `minHeight` and the theme's `--se-*` variables are added to its `style`. |

The ref (`SmoothEditorHandle`) has `getHtml()`, `focus()`, `run(command, arg)` and `openDialog(type)`; while there is no editor (before it starts, after unmount) they return `''` or `false`, or do nothing.

**Your own toolbar.** Pass `toolbar={ref}` with a ref to your toolbar element: static markup with `data-se-cmd`, `data-se-arg`, `data-se-dialog`, `data-se-active` and `data-se-when`, as in adopt mode. The editor wires the clicks and sets `is-active`, `aria-pressed` and `hidden` on those buttons, so do not set `className`, `aria-pressed` or `hidden` on them yourself (titles and texts may change). Pass a ref object (`useRef`), not the element or a callback ref. Render the toolbar in the same commit as `<SmoothEditor>`, before or after it in the tree; a ref still empty once that commit is done throws. With an adopted toolbar there is no built-in frame: wrap the toolbar and `<SmoothEditor className="se-editor__host">` in your own `div.se-editor` (see `samples/web/react/src/App.tsx`). The theme's variables are on the wrapper div in every toolbar mode, so they still reach the content and the dialogs. Until the editor starts (and on the server), `smooth-editor.css` draws a reserve box on the empty mount element (`.se-editor-root__mount:empty`): it has a border and adds 79px for the built-in toolbar to `--se-min-height`, which is too tall with `toolbar={false}` or an adopted toolbar. Override it for those editors, as the sample's `app.css` does: `.my-editor .se-editor-root__mount:empty { min-height: inherit; border: 0; background: none; }`.

**Your own dialogs.** `onOpenDialog(type, attrs, ctx)` returns `true` for the types you render; the others open the built-in dialogs. Call `ctx.apply(values)`, `ctx.remove()` or `ctx.cancel()`, and close your dialog when `ctx.signal` aborts (the editor got a new value, became read-only, opened another dialog or unmounted). `samples/web/react/src/LinkDialog.tsx` is a Link dialog in a portal, with the core's labels and `safeLinkUrl()` validation.

**SSR and Next.js.** The module starts with `'use client'` and touches no DOM when imported or rendered, so it is a Client Component in the App Router; pass the callbacks from a component of your own that is a Client Component too. The server renders the wrapper and an empty mount element (with `--se-min-height` and the theme variables), and `smooth-editor.css` reserves the editor's height until it starts in an effect after hydration. Import the two stylesheets once, for example in the root layout.

**Mounting.** `StrictMode` in development mounts every component twice: the editor is created, destroyed and created again, with the same content. A tree hidden by `<Activity mode="hidden">`, and a Suspense boundary that suspends again and shows its fallback, destroy the editor too; it is created again with its last HTML when the tree shows again, without the undo history. A restart keeps what the first start fixed: the toolbar, whether `onOpenDialog` is given and the blocks loaded (the toolbar still follows the current `blocks`), so content of a block narrowed away is not dropped. When the editor goes (unmount, hidden, suspended), an open dialog closes, the editor is destroyed, and then a change still waiting for `changeDelay` reaches `onDirty` and `onChange`; while there is no editor the ref methods return `''` or `false`.

**Forms.** `<SmoothEditor>` has no `name`: post the value from your state (a hidden input), or use the element below.

**React 19: `<smooth-editor>` directly.** React 19 sets the props of a defined custom element as properties and passes its events to `onInput`/`onChange`, so the element works without the wrapper and brings form association (`name`, form reset, `<form action>`):

```jsx
import '@hnanh90/smooth-editor/element'; // at the top of the client module, before the first render

<smooth-editor name="body" value={html} onInput={(e) => setHtml(e.target.value)} theme={theme} uploadImage={upload} />
```

`onInput` and `onChange` receive the element's `CustomEvent`s (`e.target.value`, or `e.nativeEvent.detail.html`). Register the element before the first render: if it registers later, React has already written objects as attributes (`theme="[object Object]"`) and dropped functions. React 18 sets every prop on a custom element as an attribute and does not attach these listeners, so it needs the wrapper. TypeScript has no JSX types for the tag yet; declare it in your app's `IntrinsicElements` if you use it from TSX.

## Vue

Vue 3 uses `<smooth-editor>` directly, with `v-model`; there is no wrapper package. See `samples/web/vue` (`npm run dev:vue`).

**1. Tell the template compiler the tag is a custom element.** This is a compile-time option. Without it, `v-model` compiles as a component `v-model` (a `modelValue` prop the element does not have) and silently does nothing.

```js
// vite.config.js
import vue from '@vitejs/plugin-vue';

export default {
  plugins: [vue({ template: { compilerOptions: { isCustomElement: (tag) => tag === 'smooth-editor' } } })],
};
```

Vue's in-browser template compiler detects defined custom elements on its own, so a template compiled at runtime can work without the option while the same template in a `.vue` file does not.

**2. Register the element before mounting the app**, so plain bindings find its properties and its guard against inner events runs first:

```js
// main.js
import '@hnanh90/smooth-editor/styles/smooth-content.css';
import '@hnanh90/smooth-editor/styles/smooth-editor.css';
import '@hnanh90/smooth-editor/element';
import { createApp } from 'vue';
import App from './App.vue';

createApp(App).mount('#app');
```

**3. Bind it:**

```vue
<smooth-editor name="body" v-model="html" :locale="lang" :output-mode="mode" :readonly="readOnly"
               .theme="theme" .uploadImage="upload" @change="saveDraft" />
```

`v-model` sets the element's `value` when it mounts and on every update of the component, and reads `value` on each `input` event. Setting the value the element last reported changes nothing, so a re-render while the user types keeps the content and the cursor. `input` fires once the user pauses for `change-delay` (300 ms by default), so `v-model` is already debounced; listen to `@change` (fired on blur after edits) to save a draft.

**No `v-model.lazy`, `.trim` or `.number`.** With `.lazy`, Vue writes the model back into `value` on any re-render of the component. Vue skips that only when the element itself has focus, but here the focused node is the editing surface inside it, so a re-render for an unrelated reason while the user types puts the old value back. `:value` with `@change` has the same problem. Use `v-model` and `@change`.

| Binding | How | Why |
|---|---|---|
| `name`, `placeholder`, `locale`, `output-mode`, `blocks`, `min-height`, `change-delay` | plain attributes, static or `:bound` | attributes; `:blocks` also takes an array |
| `readonly`, `disabled` | `:readonly="bool"`, `:disabled="bool"` | a boolean attribute and a reflecting property |
| `theme`, `labels`, `uploadImage`, `requireAltText`, `maxUploadBytes`, `dialogContainer` | `.theme="…"` (short for `:theme.prop`), in camelCase | objects and functions must be set as properties. A `.prop` key is not camelized: `:upload-image.prop` sets a property named `upload-image`, so write `.uploadImage` (or `:upload-image.prop.camel`). `.prop` bindings also work when the element registers after mount |
| the value | `v-model` (no modifiers) | see above |
| events | `@input`, `@change`: `$event.detail.html` | the element's own `CustomEvent`s; native events from inside it never get out |

**Typed templates.** For Volar and `vue-tsc`, add once, for example in `env.d.ts`:

```ts
/// <reference types="@hnanh90/smooth-editor/vue" />
```

or `import type {} from '@hnanh90/smooth-editor/vue'` in any module. Templates then check the bindings above (`output-mode="fancy"`, an unknown block name or `v-model` on a number are errors) and type `@input`/`@change` as `CustomEvent<{ html: string }>`. It is a separate entry, with types only, so apps without Vue are not affected. It needs Vue 3.5 or later (and Volar or `vue-tsc` from the same generation); `vue` is an optional peer dependency of any version, so apps on older Vue can still install the package and use `<smooth-editor>` or `createEditor()` without these types. Volar types `v-model` on the tag as a component `v-model`, so the entry declares `modelValue` for the type check only; at runtime the element has no such property. With `strictTemplates`, `vue-tsc` also rejects `data-*` attributes on native elements; a custom adopt-mode toolbar needs a declaration that allows them (see `samples/web/vue/src/escape-hatch/data-attributes.d.ts`).

**SSR and Nuxt.** On the server, `v-model` renders the HTML as an escaped `value` attribute, which the element reads as its default value; `.prop` bindings are left out and applied when the page hydrates. `smooth-editor.css` reserves the editor's height until the element starts, so no `<ClientOnly>` is needed. In Nuxt, set the compiler option in `nuxt.config.ts` and register the element in a client-only plugin, which runs before hydration (in Nuxt 3, `plugins/` is at the project root):

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  vue: { compilerOptions: { isCustomElement: (tag) => tag === 'smooth-editor' } },
  css: ['@hnanh90/smooth-editor/styles/smooth-content.css', '@hnanh90/smooth-editor/styles/smooth-editor.css'],
});

// app/plugins/smooth-editor.client.ts
import '@hnanh90/smooth-editor/element';
export default defineNuxtPlugin(() => {});
```

**Styling.** `<style scoped>` rules reach the `<smooth-editor>` tag itself, so `--se-*` and `--se-ui-*` set on it work; they do not reach the toolbar and the editing surface the element creates: use `:deep(.se-toolbar)` or global CSS. Dialogs are added to `document.body`: style them with the variables, global CSS, or `.dialogContainer`.

**`<KeepAlive>`, `v-if` and moves.** Deactivating a `<KeepAlive>` branch or removing the element with `v-if` detaches it, which tears the editor down: a change still waiting for `change-delay` reaches the model first. When the branch comes back, the editor is rebuilt with the same content but without its undo history. Moves (`<Teleport>`, reordered lists) keep the editor.

Reading `value` serializes the document, and Vue reads it on every update of the component that owns the element; the editor caches the HTML until the document, the output mode or the theme changes, so repeated reads cost nothing.

**Escape hatch: `createEditor()` in a Vue component.** When you need your own toolbar component or your own dialogs, `samples/web/vue/src/escape-hatch` shows `createEditor()` in a composable (`useSmoothEditor.ts`), a toolbar rendered by Vue in adopt mode (static buttons with `data-se-*` attributes; do not bind `class`, `aria-pressed` or `hidden` on them, the editor sets those) and a Link dialog rendered by Vue through `onOpenDialog`, with the built-in dialogs for the other types. The editor keeps its undo history under `<KeepAlive>`. What you take on: the echo guard between the model and the editor, watching the options and calling `setOptions`, emitting once after an output mode or theme change, and destroying the editor; the theme's CSS variables on your own frame (an adopted toolbar means no built-in frame, so bind `themeToCssVariables(theme)` as its `style`); there is no form association (`name`, reset), so post the HTML with a hidden input; the labels for your own UI come from `locales`; and `onOpenDialog` and the toolbar mode are fixed when the editor is created.

## Angular

Angular uses `<smooth-editor>` directly. For forms (`formControlName`, `formControl`, `[(ngModel)]`), copy the `ControlValueAccessor` directive below into your app; there is no Angular package. See `samples/web/angular` (Angular 22, standalone components, zoneless): it has its own install, described in [Develop](#develop).

**1. Register the element before the app starts, and load the stylesheets:**

```ts
// main.ts
import '@hnanh90/smooth-editor/element';
import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './app/app';

bootstrapApplication(App).catch((err) => console.error(err));
```

```css
/* styles.css (the global stylesheet in angular.json) */
@import '@hnanh90/smooth-editor/styles/smooth-content.css';
@import '@hnanh90/smooth-editor/styles/smooth-editor.css';
```

**2. Add the directive** (the same file as `samples/web/angular/src/app/smooth-editor-value-accessor.ts`):

```ts
// smooth-editor-value-accessor.ts: ControlValueAccessor for <smooth-editor> (formControl, formControlName, ngModel).
import { Directive, ElementRef, forwardRef, inject } from '@angular/core';
import { type ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import type { SmoothEditorChangeEvent, SmoothEditorElement } from '@hnanh90/smooth-editor';

@Directive({
  selector: 'smooth-editor[formControlName],smooth-editor[formControl],smooth-editor[ngModel]',
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => SmoothEditorValueAccessor), multi: true }],
  host: { '(input)': 'onInput($event)', '(focusout)': 'onFocusOut($event)' },
})
export class SmoothEditorValueAccessor implements ControlValueAccessor {
  private readonly el: SmoothEditorElement = inject(ElementRef).nativeElement;
  private onChange: (html: string) => void = () => {};
  private onTouched: () => void = () => {};

  /** Fires no event; the HTML the element last reported changes nothing, so the cursor stays. */
  writeValue(value: string | null): void {
    this.el.value = value ?? '';
  }

  registerOnChange(fn: (html: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  /** Disabled: read-only and left out of a posted form, like a disabled <input>. */
  setDisabledState(disabled: boolean): void {
    this.el.disabled = disabled;
  }

  /** The element's own `input`, after change-delay (the target check skips inner events if it registered late). */
  onInput(e: Event): void {
    if (e.target === this.el) this.onChange((e as SmoothEditorChangeEvent).detail.html);
  }

  /** The host never gets `blur`: focus leaving it (to the page or a dialog) marks the control touched. */
  onFocusOut(e: FocusEvent): void {
    if (!this.el.contains(e.relatedTarget as Node | null)) this.onTouched();
  }
}
```

**3. Use it.** `<smooth-editor>` is not an Angular component, so every component whose template uses it needs `CUSTOM_ELEMENTS_SCHEMA`:

```ts
import { Component, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { SmoothEditorValueAccessor } from './smooth-editor-value-accessor';

@Component({
  selector: 'app-article',
  imports: [ReactiveFormsModule, SmoothEditorValueAccessor],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `
    <form [formGroup]="form">
      <smooth-editor formControlName="body" min-height="320px" [locale]="lang" [theme]="theme"
                     [uploadImage]="upload" (change)="saveDraft($event.detail.html)"></smooth-editor>
    </form>`,
})
export class Article {
  readonly form = new FormGroup({ body: new FormControl('<p>Hello</p>', { nonNullable: true }) });
  // lang, theme, upload, saveDraft …
}
```

`[(ngModel)]="html"` (with `FormsModule`) works the same way. What the directive maps:
- **Value.** `writeValue` sets the element's `value`, which fires no event; setting the HTML the element last reported changes nothing, so Angular never moves the cursor. The element's `input` event (once the user pauses for `change-delay`, 300 ms by default) updates the control and marks it dirty.
- **Touched.** When focus leaves the element, to the page or to a dialog (the host itself never receives `blur`); focus moving inside it, to its toolbar, does not count. So `updateOn: 'blur'` updates the control when focus leaves the editor.
- **Disabled.** `disable()` sets `disabled`: read-only and left out of a posted form, like a disabled `<input>`. For read-only content that is still posted, bind `[readOnly]`.
- **Reset.** `form.reset()` writes the initial value back, with no event. Call it from a `type="button"` button, not a native `type="reset"` button inside the form: the browser resets form-associated elements after Angular has handled the `reset` event, so the element would go back to its `value` attribute (empty). A `reset()` or `setValue()` from a key handler while the user is still typing (within `change-delay` of the last keystroke), to the value the control already holds, is taken for an echo and ignored, and the pending typing then reaches the control; a button click is fine, because focus leaving the editor reports the pending change first.

| Binding | How |
|---|---|
| `name`, `placeholder`, `locale`, `output-mode`, `blocks`, `min-height`, `change-delay` | static attributes, or property bindings in camelCase: `[locale]="lang"`, `[outputMode]="mode"`, `[minHeight]="height"` (or `[attr.output-mode]`) |
| `readonly` | `[readOnly]="bool"` |
| `disabled` | through the form control: `disable()` / `enable()` |
| `theme`, `labels`, `uploadImage`, `requireAltText`, `maxUploadBytes`, `dialogContainer` | property bindings: `[theme]="theme"`, `[labels]="labels"`, `[uploadImage]="upload"`. They also work when the element registers after the component renders: the element picks up properties set before its upgrade |
| events | `(input)`, `(change)`: `$event.detail.html` |

Without a form directive, bind the element itself: `[value]="html" (input)="html = $event.detail.html"`. With `strictTemplates`, `$event` of `(input)` and `(change)` on the tag is typed `CustomEvent<{ html: string }>`, from the tag typing that `import '@hnanh90/smooth-editor/element'` brings (see [TypeScript](#typescript)); Angular does not type-check property bindings on custom elements.

**Zones.** Angular 21 and later are zoneless by default, and the editor needs nothing more. In an app that still uses zone.js, the element registers its listeners when Angular inserts it, inside the zone, so every keystroke and every editor timer runs change detection; `NgZone.runOutsideAngular()` cannot change that for the element. Use zoneless change detection, or keep the cost low with `OnPush` components; to keep the editor outside the zone, call `createEditor()` inside `runOutsideAngular()` in a component of your own.

**SSR.** `import '@hnanh90/smooth-editor/element'` does nothing where there is no `customElements` (on the server), so it is safe in shared code; `main.ts` is the simplest place, because only the browser runs it. On the server, `writeValue` only sets a JavaScript property, so the page has an empty `<smooth-editor>`; `smooth-editor.css` reserves the editor's height until the element starts in the browser, where the control's value is written again. The sample has no SSR, so this is not tested in this repository.

## Sanitizing (.NET / Node)

**Never trust HTML from the browser.** Sanitize it on save, on the server, and treat stored HTML as sanitized. The allow-list says exactly what the editor produces: `SmoothContentPolicy` in .NET and `@hnanh90/smooth-editor/policy` in JavaScript, both generated from `packages/core/spec/content-policy.json`. Each example below keeps the editor's tags and attributes, only its `se-*` classes, and only the URLs that pass the editor's URL rule: http(s) URLs and site-relative paths, plus `mailto:` and `tel:` for links. No `javascript:`, no `data:`, no protocol-relative URLs.

Sanitize in the output mode the editor uses:

- **Classes mode** removes every `style` attribute. The `min-width` styles that tables carry go too; the editor writes them back when it loads the HTML.
- **Inline mode** keeps the CSS properties of the policy. The JavaScript adapters also check the values: they keep only plain values, with no `url(`, `expression(`, escapes, comments or `!important`. The .NET example leaves value checks to HtmlSanitizer, which may keep a value such as `url(https://…)`. Inline mode still allows layout properties such as `position` and `display`, so for HTML from untrusted authors prefer classes mode.

### .NET: HtmlSanitizer

Here is an example with [Ganss.Xss HtmlSanitizer](https://github.com/mganss/HtmlSanitizer):

```csharp
using Ganss.Xss;
using Smooth;

var sanitizer = new HtmlSanitizer();
sanitizer.AllowedTags.Clear();
sanitizer.AllowedTags.UnionWith(SmoothContentPolicy.AllowedTags);
sanitizer.AllowedAttributes.Clear();
sanitizer.AllowedAttributes.UnionWith(SmoothContentPolicy.AllowedAttributes);
sanitizer.AllowedSchemes.Clear();
sanitizer.AllowedSchemes.UnionWith(SmoothContentPolicy.AllowedSchemes);
sanitizer.AllowedCssProperties.Clear();                       // Inline mode only;
sanitizer.AllowedCssProperties.UnionWith(SmoothContentPolicy.AllowedCssProperties); // in Classes mode, drop "style" from AllowedAttributes instead
sanitizer.AllowDataAttributes = false;                        // only the data-* listed in AllowedAttributes

// Keep only the editor's se-* classes. A non-empty AllowedClasses list switches class filtering on.
sanitizer.AllowedClasses.Add("se-content");
sanitizer.RemovingCssClass += (_, e) => e.Cancel = SmoothContentPolicy.IsAllowedClass(e.CssClass);

// Apply the editor's URL rule too. AllowedSchemes alone keeps relative URLs such as //evil.example/x.
sanitizer.FilterUrl += (_, e) =>
{
    var allowed = string.Equals(e.Tag?.TagName, "img", StringComparison.OrdinalIgnoreCase)
        ? SmoothContentPolicy.IsAllowedImageSrc(e.OriginalUrl)
        : SmoothContentPolicy.IsAllowedLinkHref(e.OriginalUrl);
    if (!allowed) e.SanitizedUrl = null;   // removes the attribute
};
```

> This snippet has not been compiled in this repository, because the build has no NuGet dependency. Check it against the HtmlSanitizer version you use.

### Node: sanitize-html

`toSanitizeHtmlOptions(options)` from `@hnanh90/smooth-editor/policy` returns options for [sanitize-html](https://github.com/apostrophecms/sanitize-html), a new object on each call:

```js
import sanitizeHtml from 'sanitize-html';
import { toSanitizeHtmlOptions } from '@hnanh90/smooth-editor/policy';

const options = toSanitizeHtmlOptions({ outputMode: 'inline' }); // toSanitizeHtmlOptions() for classes mode
const clean = sanitizeHtml(html, options);
```

Pass the options as they are. If you merge them into your own, keep `transformTags` (it applies the URL, class and CSS rules) and `parser` (entity decoding must stay on).

### DOMPurify

`installDomPurifyHooks(purify, options)` sets up a [DOMPurify](https://github.com/cure53/DOMPurify) instance with `setConfig` and two hooks (`uponSanitizeAttribute` and `afterSanitizeAttributes`), and returns the instance:

- Give it an instance of its own. The config and the hooks apply to every later `sanitize()` call of that instance, and `sanitize()` then ignores a per-call config: call `purify.sanitize(html)` with no second argument.
- Calling it again on the same instance replaces its config and hooks.
- Hooks you add before it run first. They cannot keep what it removes (attributes outside the allow-list, rejected values), even with `forceKeepAttr` or by rewriting `attrName`: the `afterSanitizeAttributes` hook checks every attribute again by its real name. Hooks you add after it run later and can undo its work.

In Node, DOMPurify needs a DOM, such as [jsdom](https://github.com/jsdom/jsdom):

```js
import createDOMPurify from 'dompurify';
import { JSDOM } from 'jsdom';
import { installDomPurifyHooks } from '@hnanh90/smooth-editor/policy';

const purify = installDomPurifyHooks(createDOMPurify(new JSDOM('').window), { outputMode: 'inline' });
const clean = purify.sanitize(html);
```

In the browser, create a dedicated instance with `createDOMPurify(window)`, for example to clean imported HTML before you show it. The server still sanitizes what it stores.

```js
import createDOMPurify from 'dompurify';
import { installDomPurifyHooks } from '@hnanh90/smooth-editor/policy';

const purify = installDomPurifyHooks(createDOMPurify(window)); // classes mode
const clean = purify.sanitize(html);
```

The adapters import neither library, so install the one you use. They are tested with sanitize-html 2.18 and DOMPurify 3.5: `packages/core/test/sanitizers.test.js` runs the editor's output (both modes) and a set of attacks through both. The two adapters and the .NET example apply the same rules to tags, attributes, classes and URLs; only the JavaScript adapters check CSS values. Their output can differ in details, such as the text left over from removed elements.

## Browser support

- Current Chrome, Edge and Firefox, and Safari 16.4 or later (iOS 16.4 or later). Older browsers are not tested.
- The JavaScript targets ES2020.
- `<smooth-editor>` posts its value with a form only where form-associated custom elements exist: Chrome, Edge, Firefox, and Safari 16.4 or later. In older browsers the editor works but posts nothing.
- One cosmetic rule in `smooth-content.css` uses `:has()` (it offsets the slider buttons when slides have captions); a browser without it just shows them without the offset.
- The Blazor editor runs in the browser too: the browsers above, with the interactive server render mode.

## Versioning and releases

SmoothEditor follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html), and while the version is 0.x a minor release may still change the public API. The `SmoothEditor` NuGet package and the npm packages `@hnanh90/smooth-editor` and `@hnanh90/smooth-editor-react` share one version number, released together from one tag. [CHANGELOG.md](CHANGELOG.md) lists what changed in each release; the GitHub release of a tag repeats its section. The release workflow publishes the packages (trusted publishing, no stored tokens) and, for the npm packages, with provenance, so a package page links to the commit and workflow run it was built from; a version published by hand has no provenance. How a release works is in [CONTRIBUTING.md](CONTRIBUTING.md#releasing).

## Develop

```
package.json            npm workspace root: run every npm command here
README.md               the full documentation (this file); the three package READMEs below stay short
CHANGELOG.md            one changelog for all packages (Keep a Changelog)
.github/workflows/      ci.yml (also run by release.yml), angular-sample.yml, release.yml (tag: publish npm and NuGet)
packages/core/          @hnanh90/smooth-editor: the editor core (Tiptap); `npm run build` writes into
                        src/SmoothEditor/wwwroot and packages/core/dist
  README.md             the short README shown on npm; links to this file
  src/editor.js         createEditor(): the framework-free editor (toolbar, dialogs, events)
  src/blazor-adapter.js create / getHtml / setHtml / setOptions / uploadResult (called from Blazor)
  src/index.js          public entry of the npm and standalone builds
  src/element.js        <smooth-editor>: defineSmoothEditor()
  src/element-auto.js   the ./element entries: registers <smooth-editor> on import
  src/commands.js       toolbar commands and active states
  src/ui/               toolbar, icons and every dialog (plain DOM)
  src/blocks/           one file per block + index.js registry
  src/enums.js          value lists (from spec/enums.json)
  src/policy.js         sanitizer allow-list for Node (from spec/content-policy.json; the ./policy export)
  src/sanitizers.js     toSanitizeHtmlOptions() and installDomPurifyHooks() (re-exported by policy.js only)
  src/theme.js          default theme (inline mode) and themeToCssVariables()
  src/inline.js         inline-style rules (inline mode)
  src/content.js        enhanceSliders() for public pages (the ./content export)
  src/content-auto.js   smooth-content.js: runs enhanceSliders() on the page
  locales/              UI labels (en.json, vi.json); locales/content/ for smooth-content.js
  spec/                 enums.json, content-policy.json, url-vectors.json, theme-vectors.json (shared with C#)
  styles/               smooth-content.css and smooth-editor.css (sources; the build copies them)
  types/                hand-written .d.ts of the public API (the build copies them to dist/types and
                        generates the label and enum types from the JSON)
  dist/                 standalone and library builds, the element entries, locales/ (one module per
                        locale) and types/ (not committed)
  test/                 JS tests (node:test + jsdom): `npm test`; test/types/ holds the TypeScript checks;
                        docs.test.js checks the links and examples of the READMEs
packages/react/         @hnanh90/smooth-editor-react: <SmoothEditor> over createEditor() (index.js, index.d.ts; no build);
                        README.md is the short README shown on npm; test/ holds its tests, React 19 with
                        <smooth-editor>, and the tsc checks of index.d.ts
scripts/                gen-dotnet.mjs (`npm run gen`), notices.mjs, serve.mjs, package-files.mjs (LICENSE and NOTICE
                        in the React tarball), release.mjs (`npm run bump`, `npm run release:check`)
src/SmoothEditor/       Razor Class Library (the NuGet package)
  README.md             the short README shown on nuget.org
  SmoothEditor.razor    wrapper, mount element and hidden upload inputs (+ the upload bridge in .razor.cs)
  SmoothContent.razor   display component
  Generated/            C# generated from packages/core/locales and spec (labels, policy sets, enums)
  wwwroot/              built JS + copied smooth-content.css and smooth-editor.css
samples/SmoothEditor.Demo   demo app (http://localhost:5180)
samples/web/vanilla     plain HTML samples of the standalone build: index.html (createEditor) and element.html
                        (<smooth-editor> in a form) (`npm run serve`, http://localhost:5181)
samples/web/vue         Vite + Vue 3 sample, an npm workspace: <smooth-editor> with v-model, and createEditor() in a
                        Vue component (`npm run dev:vue`, http://localhost:5182); test/ holds the Vue interop tests
samples/web/react       Vite + React 19 sample, an npm workspace: <SmoothEditor> with a React toolbar and a React Link
                        dialog (`npm run dev:react`, http://localhost:5183)
samples/web/angular     Angular 22 sample, not an npm workspace (its own package.json and lockfile): <smooth-editor> in
                        reactive and template-driven forms through the ControlValueAccessor directive
                        (http://localhost:5184); built by .github/workflows/angular-sample.yml
tests/SmoothEditor.Conformance   C# URL rule and theme variables against packages/core/spec
docs/adding-a-block.md      how to add a new block
```

```powershell
npm install; npm run build; npm test               # at the repository root, after changing anything in packages/core
                                                   # (npm test runs every workspace: the core, the React wrapper and the
                                                   # Vue interop tests)
npm run gen                                        # after editing packages/core/locales or spec
dotnet run --project tests/SmoothEditor.Conformance  # C# URL rule and theme variables against the same vectors
dotnet run --project samples/SmoothEditor.Demo
npm run serve                                      # vanilla samples: index.html and element.html (after npm run build)
npm run dev:vue                                    # Vue sample on http://localhost:5182 (after npm run build)
npm run dev:react                                  # React sample on http://localhost:5183 (after npm run build)
npm run dev:angular                                # Angular sample on http://localhost:5184 (after its install, below)
npm run build:samples                              # Vite builds of the Vue and React samples
npm run bump -- 0.3.0                              # set every version (npm, NuGet, samples, lockfiles), at a release
npm run release:check                              # every version agrees (CI also runs it through npm test)

# The Angular sample has its own install (not a workspace). Run these at the repository root too, after npm run build;
# its .npmrc turns off dependency install scripts, which the build does not need.
npm --prefix samples/web/angular install           # once; then `npm run dev:angular` starts the sample
npm --prefix samples/web/angular run build         # ng build, as its workflow runs it
```

The built `wwwroot` files and `Generated/*.g.cs` are committed, so people who only use the C# side never need Node.

## Contributing

Issues and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[Apache License 2.0](LICENSE). If you redistribute SmoothEditor (or a modified version), keep the `LICENSE` and `NOTICE` files and mark the files you changed.

SmoothEditor bundles Tiptap, ProseMirror and a few small libraries, all under the MIT license; their notices are in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md). After changing npm dependencies, run `npm run notices` at the repository root to regenerate that file.
