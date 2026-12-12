# Changelog

All notable changes to SmoothEditor are documented here: the `SmoothEditor` NuGet package and the
`@hnanh90/smooth-editor` and `@hnanh90/smooth-editor-react` npm packages share one version and one changelog.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project follows
[Semantic Versioning](https://semver.org/spec/v2.0.0.html). Changes are grouped under Added, Changed, Fixed, Removed,
Security and, for a change that breaks the public surface, Breaking (with the old and the new form). An entry starts
with its area when it is not general: **Blazor**, **JS**, **React**, **Element** or **Policy**.

Add a line under `## [Unreleased]` with every user-visible change. A release moves that section to
`## [X.Y.Z] - YYYY-MM-DD` (`npm run bump -- X.Y.Z` sets the versions); the text of the section becomes the notes of the
GitHub release.

## [Unreleased]

## [0.1.0] - 2026-12-12

First public release.

### Added

- Blocks: badge, callout, steps, image grid, slider, media (image and text) and table (a data table, or a layout table
  of columns that stack on phones), next to headings (H2 to H4), bold, italic, underline, strike, inline code, links,
  lists, quotes and dividers.
- Two output modes: clean HTML with `se-*` classes (styled by `smooth-content.css`), or the styles inlined for places
  that cannot load the stylesheet. Loading the editor's HTML and reading it back gives identical HTML, in both
  modes. A theme customizes both.
- A built-in toolbar and dialogs for links and for each block with settings (image grid, slider, badge, media, table), in English and
  Vietnamese, also for a host that brings its own toolbar markup (`data-se-*` attributes) or its own dialogs
  (`onOpenDialog`).
- **Blazor:** `<SmoothEditor>` (`@bind-Value`, output mode, theme, the blocks to offer, image upload through `InputFile`) and
  `<SmoothContent>` to display saved content, with a slider script for public pages, for Blazor Server and Blazor Web
  Apps with server render modes on .NET 10. The package has no NuGet dependencies.
- **JS:** `createEditor()` in `@hnanh90/smooth-editor`: the same editor without a framework, as an ES module, a standalone
  build for plain HTML pages and CDNs, and `enhanceSliders()` for pages that show content. Type declarations are
  included.
- **Element:** `<smooth-editor>`, a form-associated custom element (`value`, `name`, `input` and `change` events, form
  posting and reset), for plain HTML, Vue (with `v-model` and typed templates from `@hnanh90/smooth-editor/vue`) and
  Angular (a documented `ControlValueAccessor` directive).
- **React:** `@hnanh90/smooth-editor-react`, a `<SmoothEditor>` component over `createEditor()` for React 18 and 19,
  controlled or uncontrolled, in client and server-rendered apps.
- **Policy:** the sanitizer allow-list as data (`@hnanh90/smooth-editor/policy`, `SmoothContentPolicy` in C#) and the shared
  URL rule: only `http`, `https`, `mailto` and `tel` links, only `http` and `https` images, no `javascript:`, `data:` or
  protocol-relative URLs. `toSanitizeHtmlOptions()` and `installDomPurifyHooks()` configure sanitize-html and DOMPurify
  to keep exactly what the editor writes.
- Apache-2.0 license; the bundled third-party software (Tiptap, ProseMirror and others, MIT) is listed in
  `THIRD-PARTY-NOTICES.md`.

[Unreleased]: https://github.com/hnanh90/smooth-editor/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/hnanh90/smooth-editor/releases/tag/v0.1.0
