# CLAUDE.md

Guidance for Claude when working in this repository.

## What this is

**SmoothEditor**: a block-based rich text editor for the web. It ships on npm as `@hnanh90/smooth-editor` (the framework-free core, `<smooth-editor>`, the standalone builds, the sanitizer allow-list and adapters) and `@hnanh90/smooth-editor-react`, and on NuGet as `SmoothEditor` (a Razor Class Library for Blazor, `PackageId` SmoothEditor, C# namespace `Smooth`). `README.md` documents every platform. The editing core lives in `packages/core/` (npm workspace; Tiptap 3, MIT). The RCL bundles it with a Blazor adapter (`packages/core/src/blazor-adapter.js`) into `src/SmoothEditor/wwwroot/smooth-editor.js`. The core (`createEditor` in `packages/core/src/editor.js`) renders the toolbar and every dialog in plain DOM (`src/ui/`); hosts may adopt their own toolbar markup through `data-se-*` attributes or show their own dialogs through `onOpenDialog`. The Blazor component renders only a wrapper, an empty mount element and two hidden `InputFile`s for uploads. JS hosts can also use `<smooth-editor>` (`packages/core/src/element.js`): a light-DOM, form-associated custom element over `createEditor`. The RCL never registers it. Vue uses `<smooth-editor>` (v-model), with typed templates from the types-only `@hnanh90/smooth-editor/vue` entry. React uses `packages/react` (`@hnanh90/smooth-editor-react`, `<SmoothEditor>` over `createEditor`). Angular uses `<smooth-editor>` with a documented `ControlValueAccessor` directive (README, `samples/web/angular`); there is no Angular package.

It is a standalone library. It must not depend on, or mention, any particular site that uses it.

## Layout

- `package.json` (root): private npm workspace (`packages/*`, `samples/web/vue` and `samples/web/react`) with the repo-level scripts. Run every `npm` command at the repository root.
- `packages/core/`: the editor core, `@hnanh90/smooth-editor` on npm. `npm run build` writes `smooth-editor.js` (ESM) and `smooth-content.js` (IIFE) into `src/SmoothEditor/wwwroot`, and `packages/core/dist/` (library, standalone, `standalone/smooth-content.js` (the same IIFE, byte for byte), `element.js` and `standalone/element.js` (register `<smooth-editor>`), `policy.js`, `content.js`, `locales/<code>.js` (imported by the library build; the bundles inline them), `types/`; git-ignored).
  - `src/`: sources. `enums.js`, `policy.js` and `labels.js` read the JSON below. `sanitizers.js` holds the sanitizer adapters (`toSanitizeHtmlOptions`, `installDomPurifyHooks`), re-exported by `policy.js` (the `./policy` entry), never by `index.js`.
  - `locales/`: `en.json` and `vi.json`, the UI labels (camelCase names of the `SmoothEditorLabels` properties); `locales/content/`: the labels of `smooth-content.js` (public-page sliders).
  - `spec/`: `enums.json` (value lists), `content-policy.json` (sanitizer allow-list), `url-vectors.json` (the URL rule) and `theme-vectors.json` (`ToCssVariables`), shared by JS, the generated C# and the conformance app.
  - `styles/`: the CSS sources. The build copies them to `wwwroot` (with a banner) and `dist/styles`.
  - `types/`: the hand-written `.d.ts` of the public API (`npm run build` copies them to `dist/types/` and generates the label and enum types from the JSON).
  - `test/`: JS tests (`node:test` + jsdom) that drive the real editor module. `fixtures.js` holds the canonical HTML of every block; the round-trip and policy tests run over it.
- `README.md` is the full documentation (GitHub, one section per platform). `packages/core/README.md`, `packages/react/README.md` and `src/SmoothEditor/README.md` are the short READMEs that npm and nuget.org show (the NuGet package packs the last one, not the root README); they link to the root README with absolute GitHub URLs. `packages/core/test/docs.test.js` checks their anchors, links, imports and CDN versions.
- `packages/react/`: `@hnanh90/smooth-editor-react`, `<SmoothEditor>` over `createEditor` (plain JS, `'use client'`, no build; React and the core are peer dependencies; `index.d.ts` is hand-written). Its `test/` holds the wrapper tests, React 19's direct use of `<smooth-editor>` and the `tsc` checks of `index.d.ts` against the runtime. `npm pack` copies the root `LICENSE` and `NOTICE` into it (`prepack`, `scripts/package-files.mjs`) and removes them afterwards (`postpack`); `.gitignore` lists the copies, never commit them.
- `scripts/`: repo-level tools: `notices.mjs`, `serve.mjs`, `gen-dotnet.mjs` (+ `lib/dotnet-gen.mjs`), `package-files.mjs` (the licence files of the React tarball), `release.mjs` (+ `lib/release.mjs`): `npm run bump -- X.Y.Z` sets every version in lockstep (both npm packages and their internal specs, the samples, both lockfiles, `SmoothEditor.csproj`, the version strings of the README), `npm run release:check [-- vX.Y.Z]` checks them, the CHANGELOG and a tag, and the CLI also prints release notes and verifies the packed tarballs and `.nupkg`.
- `src/SmoothEditor/`: the RCL. `SmoothEditor.razor(.cs)` is the editor (wrapper, mount element, upload bridge), `SmoothContent.razor` displays content, `SmoothContentPolicy.cs` holds the policy methods and the URL rule.
  - `Generated/`: C# generated from `packages/core/locales` and `spec` (`SmoothEditorLabels`, the `SmoothContentPolicy` sets, `SmoothBlocks` and the value lists). Do not edit; `npm run gen`. Committed.
  - `wwwroot/`: built JS and copied CSS. Committed.
- `samples/SmoothEditor.Demo/`: demo Blazor Web App on http://localhost:5180.
- `samples/web/vanilla/`: plain HTML samples of the standalone build: `index.html` (`createEditor`) and `element.html` (`<smooth-editor>` in a form) (`npm run serve`, http://localhost:5181).
- `samples/web/vue/`: Vite + Vue 3 sample, an npm workspace (`npm run dev:vue` → http://localhost:5182; run `npm run build` first): `<smooth-editor>` with v-model, and `createEditor` in a Vue component (`src/escape-hatch/`). Its `test/` holds the Vue interop tests and the `vue-tsc` check of `@hnanh90/smooth-editor/vue`.
- `samples/web/react/`: Vite + React 19 sample, an npm workspace (`npm run dev:react` → http://localhost:5183; run `npm run build` first): `<SmoothEditor>` with a controlled value, a React toolbar in adopt mode and a React Link dialog. Its `build` type-checks with `tsc` first.
- `samples/web/angular/`: Angular 22 CLI sample (standalone, zoneless), **not a workspace**: its own `package.json` and lockfile, run at the repository root with `npm --prefix samples/web/angular install`, then `npm run dev:angular` (http://localhost:5184) or `npm --prefix samples/web/angular run build`, after `npm run build` (it imports the core from the root's `node_modules`). Its `.npmrc` turns off dependency install scripts and `angular.json` the CLI cache. `src/app/smooth-editor-value-accessor.ts` is the README's directive, character for character (`packages/core/test/angular-sample.test.js` compares them).
- `tests/SmoothEditor.Conformance/`: console app that checks the C# URL rule and theme variables against `packages/core/spec`.
- `CHANGELOG.md`: one changelog for all packages (Keep a Changelog, newest first, `## [Unreleased]` on top).
- `.github/workflows/ci.yml`: CI (also called by `release.yml`). Builds the JS, runs `npm test` (every workspace), `npm run build:samples` and `npm run gen`, fails if the committed bundles or generated C# are out of date, builds the solution and runs the conformance app.
- `.github/workflows/angular-sample.yml`: builds the Angular sample (`npm ci` without install scripts, then `ng build`), by hand or when a pull request touches the sample or what its build reads from the core (`src/element.js`, `src/element-auto.js`, `types/`, `package.json`, `build.mjs`, `styles/`).
- `.github/workflows/release.yml`: on a `vX.Y.Z` tag it runs `ci.yml`, packs the npm tarballs and the `.nupkg` once, checks their files, publishes npm (trusted publishing, provenance) and NuGet (trusted publishing) in the `release` environment after approval, and creates the GitHub release; `workflow_dispatch` is a dry run that publishes nothing.
- `docs/adding-a-block.md`: the checklist for new blocks. **Follow it whenever you add or change a block.**

## Commands

```bash
npm install && npm run build              # at the repository root, after any change in packages/core
npm test                                   # JS tests of every workspace (core, React wrapper, Vue interop), including the type checks (tsc, vue-tsc)
npm run build:samples                      # Vite builds of the Vue and React samples (after npm run build)
npm run gen                                # after editing packages/core/locales or spec (writes src/SmoothEditor/Generated)
npm run serve                              # vanilla sample on http://localhost:5181 (after npm run build)
npm run dev:vue                            # Vue sample on http://localhost:5182 (after npm run build)
npm run dev:react                          # React sample on http://localhost:5183 (after npm run build)
npm run dev:angular                        # Angular sample on http://localhost:5184 (after the install below)
npm --prefix samples/web/angular install   # Angular sample: its own lockfile, not a workspace (after npm run build)
npm run notices                            # after changing npm dependencies
npm run bump -- 0.3.0                      # set every version (npm, NuGet, samples, lockfiles); then date the CHANGELOG
npm run release:check                      # every version agrees (npm test runs it too); `-- vX.Y.Z` also checks a tag
dotnet build SmoothEditor.slnx
dotnet run --project tests/SmoothEditor.Conformance   # C# URL rule and theme variables against packages/core/spec
dotnet run --project samples/SmoothEditor.Demo
dotnet pack src/SmoothEditor -c Release -o artifacts
```

## Rules

- **Compatibility (since 0.1.0, the first public release).** `@hnanh90/smooth-editor`, `@hnanh90/smooth-editor-react` (npm) and `SmoothEditor` (NuGet) are public, so breaking changes need a migration path:
  - Public surface: the C# API, the JS exports and `.d.ts`, `<smooth-editor>` attributes, properties and events, the `onOpenDialog` values, CSS class names and `--se-*`/`--se-ui-*` variables, asset paths and package entries.
  - A breaking change goes under "Breaking" in `CHANGELOG.md` with before and after. Where it is cheap, keep the old form for one minor release: C# `[Obsolete("Use X")]`, JS a one-time `console.warn`.
  - While the version is 0.x, a breaking change bumps the minor version; a patch release never breaks. The three packages keep moving in lockstep.
  - HTML saved by an earlier version must still load and round-trip (or be upgraded on load): stored content is the users' data. Add the old HTML as a test fixture when the output changes.
  - Internal contracts may still change freely, because they ship together: `blazor-adapter.js` <-> C#, `Generated/*.g.cs`, `HOST_UPLOAD`, test helpers.
- License: Apache-2.0 (`LICENSE`, `NOTICE`). New source files need no per-file header. After adding, removing or upgrading an npm dependency, run `npm run notices` at the repository root and commit the regenerated `THIRD-PARTY-NOTICES.md`. Only bundle dependencies whose license is compatible with Apache-2.0 (MIT, BSD, ISC, Apache-2.0); ask before adding anything else.
- The RCL has **no NuGet dependencies** (it uses a `FrameworkReference` to Microsoft.AspNetCore.App). Do not add packages without asking.
- Every class the editor writes starts with `se-`. Every `parseHTML` rule of a block uses `priority: 1000`.
- Output must round-trip: loading the editor's HTML and reading it back gives identical HTML, in both output modes.
- Keep styles in sync in three places: `packages/core/styles/smooth-content.css` (class mode), `packages/core/src/inline.js` (inline mode), and `src/theme.js` + `SmoothTheme.cs` + `themeToCssVariables()` (theme values; tests compare the defaults with the CSS and both `ToCssVariables` against `spec/theme-vectors.json`).
- URLs go through `safeUrl()` (JS) and `SmoothContentPolicy.IsAllowedImageSrc` (C#); link hrefs go through `safeLinkUrl()` and `IsAllowedLinkHref`, which also allow `mailto:` and `tel:`. Both sides must pass `packages/core/spec/url-vectors.json`; to change the rule, change the vectors first. No `javascript:`, no `data:`, no protocol-relative URLs.
- New tags, attributes or inline CSS properties go into `packages/core/spec/content-policy.json`; run `npm run gen`.
- Every UI text goes in `packages/core/locales/en.json` and `vi.json` (texts of `smooth-content.js` in `locales/content/`), same keys in both (tests enforce it); run `npm run gen`. `SmoothEditorLabels` is generated. No hard-coded UI strings in JS or Razor.
- Value lists shared by JS and C# (variants, ratios, sides, sizes, widths, aligns, block names) live in `packages/core/spec/enums.json`; run `npm run gen`. Append new blocks at the end of `blocks`.
- `README.md` is the full documentation; the package READMEs stay short, link to it with absolute URLs only, and never repeat its details (`docs.test.js` checks anchors, relative links, imports, CDN versions and the NuGet README path). A change a user can see (an option, a parameter, a block, a command, an entry point) updates `README.md` in the same commit; the `homepage` anchors of the npm packages must stay headings of it.
- Public API changes update `packages/core/types/*.d.ts` in the same commit; `test/types.test.js` compares the declared exports, element members, dialog types and commands with the runtime. Label and enum types are generated, never hand-written.
- Framework packages (react, vue, @angular/*) are peerDependencies or sample dependencies, never dependencies of the core; wrappers bundle nothing. Build and test tools are dev-only and need approval like any other dependency.
- Built UI DOM uses `textContent` and `setAttribute` only (no `innerHTML` with labels or user input).
- Nothing touches `document`, `HTMLElement` or `customElements` at import time; DOM is built when an editor is created. Only `src/element-auto.js` (the `./element` entries) registers `<smooth-editor>` on import, and only when `customElements` exists.
- `<smooth-editor>` uses light DOM. It appends its `.se-editor` frame as its own child and removes it on teardown. It never sets its own attributes (only its reflecting properties do, when the host sets them) and never touches children it did not create, except that it removes stale `.se-editor` frames copied by cloning (`cloneNode`, page snapshot caches) before it creates its own.
- Content CSS (`packages/core/styles/smooth-content.css`) is mobile-first and scoped under `.se-content`. Editor chrome CSS lives in `packages/core/styles/smooth-editor.css` and uses `--se-ui-*`.
- HTML travels from JS to .NET as a stream (`IJSStreamReference`), never as a plain interop string, to stay under the SignalR message limit.
- JS owns only the contents of the Blazor mount element. It never adds nodes to, or changes attributes of, an element Blazor renders; it may only call `.click()` on the hidden `InputFile`s and listen to their events.
- Every block with a dialog has a built-in dialog in `packages/core/src/ui/dialogs/` (`test/dialogs-roundtrip.test.js` enforces it). Uploaded image URLs pass `IsAllowedImageSrc` (C# bridge) and `safeUrl()` (dialog).
- `src/sanitizers.js` (`toSanitizeHtmlOptions`, `installDomPurifyHooks`, in `./policy`) imports no sanitizer; sanitize-html and DOMPurify are test-only dev dependencies. The adapters follow `spec/content-policy.json` and the URL rule.
- npm and NuGet versions move in lockstep (`npm run bump`; `npm run release:check` and `test/workspace.test.js` catch a stray version). Every user-visible change adds a line under `## [Unreleased]` in `CHANGELOG.md`. Only the release workflow publishes; never publish from a machine, except the first-publish bootstrap of a new npm package.
