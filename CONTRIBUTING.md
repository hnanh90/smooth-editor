# Contributing to SmoothEditor

Thanks for helping. Bug reports, block ideas, documentation fixes and pull requests are all welcome. You can write issues in English or Vietnamese.

## Before you start

- **Bugs**: open an issue with steps to reproduce, what you expected, what happened, your browser and .NET version, and, when possible, the smallest piece of editor HTML that shows the problem.
- **New blocks or larger changes**: open an issue first to describe the idea. That way we agree on the HTML output and the API before you spend time on code.
- **Small fixes** (typos, docs, obvious bugs): send a pull request directly.
- **Security problems**: do **not** open a public issue. Use **Security → Report a vulnerability** on the GitHub repository, so the report stays private until a fix is released. See [SECURITY.md](SECURITY.md) for the supported versions and what to include.

## Set up

You need:

- [.NET 10 SDK](https://dotnet.microsoft.com/download)
- [Node.js](https://nodejs.org) 22.22.2+, 24.15+ or 26+ (what jsdom, used by the tests, needs), only if you change files in `packages/core/` (the JSON in `locales/` and `spec/` included)

```bash
git clone https://github.com/<your-account>/smooth-editor.git
cd smooth-editor
npm install && npm run build && npm test             # at the repository root
dotnet build SmoothEditor.slnx
dotnet run --project tests/SmoothEditor.Conformance   # C# URL rule and theme variables against packages/core/spec
dotnet run --project samples/SmoothEditor.Demo        # http://localhost:5180
```

`npm run watch` rebuilds the editor core on every save; `npm run test:watch -w packages/core` reruns the tests.
`npm run serve` serves the vanilla samples on http://localhost:5181: `index.html` (`createEditor`) and `element.html` (`<smooth-editor>` in a form). Run `npm run build` first.
`npm run dev:vue` starts the Vue sample (`samples/web/vue`, Vite) on http://localhost:5182 and `npm run dev:react` the React sample (`samples/web/react`) on http://localhost:5183; `npm run build:samples` builds both (the React one after a `tsc` check). They need `npm run build` first, because the samples import the built core through its `exports` map, as an app would. `npm test` runs the tests of every workspace: the core's, the React wrapper's (`packages/react`: `<SmoothEditor>`, React 19 with the element, and `tsc` checks of its `index.d.ts`) and the Vue sample's (Vue against the real element, and a `vue-tsc` check of the templates).
The Angular sample (`samples/web/angular`) is not a workspace: it has its own `package.json` and lockfile, so its toolchain stays out of the root install and out of `npm test`. After `npm run build`, run `npm --prefix samples/web/angular install`, then `npm --prefix samples/web/angular start` (http://localhost:5184) or `npm --prefix samples/web/angular run build`. Its `.npmrc` turns off dependency install scripts (the build does not need them). The [Angular sample workflow](.github/workflows/angular-sample.yml) builds it when a pull request touches the sample or what its build reads from the core (`src/element.js`, `src/element-auto.js`, `types/`, `package.json`, `build.mjs`, `styles/`), or when started by hand.
Run every `npm` command at the repository root (an npm workspace); `-w packages/core` runs a script of the core package, and `--prefix samples/web/angular` one of the Angular sample.

See [README.md](README.md#develop) for how the project is laid out.

## Making changes

1. Fork the repository and create a branch from `main`, for example `feat/video-block` or `fix/slider-autoplay`.
2. Keep each pull request to one topic. Several small PRs are easier to review than one large one.
3. Follow the rules in [CLAUDE.md](CLAUDE.md#rules). The most important ones:
   - Every class the editor writes starts with `se-`, and every block's `parseHTML` rule uses `priority: 1000`.
   - The output must round-trip: when the editor loads HTML it wrote and writes it again, the result must be identical, in both output modes.
   - Keep styles in sync in `packages/core/styles/smooth-content.css` (class mode) and `packages/core/src/inline.js` (inline mode).
   - URLs go through `safeUrl()` (JS) and `SmoothContentPolicy.IsAllowedImageSrc` (C#); link hrefs through `safeLinkUrl()` and `IsAllowedLinkHref`. Both sides must pass `packages/core/spec/url-vectors.json`; change the vectors first.
   - What C# and JS share lives in JSON, and `npm run gen` writes the C# side (`src/SmoothEditor/Generated`, never edit it by hand):
     - New tags, attributes or inline CSS properties go into `packages/core/spec/content-policy.json`.
     - Every UI text goes into `packages/core/locales/en.json` **and** `vi.json` (`SmoothEditorLabels` is generated from them).
     - Value lists (variants, ratios, sizes, block names, …) go into `packages/core/spec/enums.json`.
   - Don't add NuGet packages to the library.
   - A change to the public JS API (exports, `createEditor` options, the instance, `<smooth-editor>` members or events, dialog values, commands) updates `packages/core/types/*.d.ts` in the same commit. `npm test` compares them with the runtime. Label and value-list types are generated from the JSON by `npm run build`; never write them by hand.
   - A new `createEditor` option also needs a `<SmoothEditor>` prop in `packages/react` (`index.js` and `index.d.ts`; a live option goes into its `LIVE` list). Its type tests fail until it has one.
4. **Adding a block?** Follow the checklist in [docs/adding-a-block.md](docs/adding-a-block.md).
5. **Changing npm dependencies?** Only use packages whose license is compatible with Apache-2.0 (MIT, BSD, ISC, Apache-2.0). Run `npm run notices` at the repository root and commit the regenerated `THIRD-PARTY-NOTICES.md`.
6. **Commit the built and generated files.** If you changed anything in `packages/core/`, run `npm run build` and `npm run gen` and commit what changed under `src/SmoothEditor/wwwroot` and `src/SmoothEditor/Generated/*.g.cs`, so that people who only use the C# side never need Node.

Write commit messages as a short sentence in the imperative mood: `Add video block`, `Fix slider autoplay on hidden tabs`.

## Before opening a pull request

- [ ] `npm run build` (if `packages/core/` changed) and `dotnet build SmoothEditor.slnx` succeed with no new warnings
- [ ] `npm run gen` leaves no diff
- [ ] `npm test` and `dotnet run --project tests/SmoothEditor.Conformance` pass
- [ ] New or changed behaviour has a test (a block: a fixture in `packages/core/test/fixtures.js`)
- [ ] A public API change is in `packages/core/types/*.d.ts`, with a case in `packages/core/test/types/*.ts`
- [ ] In the demo **and** the vanilla samples (`npm run serve`: `index.html`, and `element.html` when you change the element or form behaviour), you inserted, edited and deleted what you changed, including its dialog (both languages), and checked undo/redo and copy/paste
- [ ] If you changed the element, `createEditor` options or the dialogs: the Vue sample (`npm run dev:vue`) still works, both the `<smooth-editor>` part and the `createEditor()` part, and so does the React sample (`npm run dev:react`); if you changed the element: the Angular sample's forms too (typing marks dirty, focus leaving marks touched, disable, reset, `updateOn: 'blur'`, `ngModel`)
- [ ] If you changed the Angular directive: `README.md` has the same code (`npm test` compares them)
- [ ] Saving and reloading gives identical HTML
- [ ] It looks right with **Output: Inline styles** and at phone width (about 390 px)
- [ ] `README.md` and `docs/` describe any new parameter or block

CI runs the same builds and tests on every pull request, and checks that the committed bundles and generated C# match their sources. It must be green before a pull request is merged.

In the pull request, describe what changed and why. Link the issue it closes, and add screenshots for anything visible.

## Review

The maintainer reviews every pull request and may ask for changes. Once it is approved, it is merged with a squash commit. Please be patient: this is a side project.

## License

SmoothEditor is licensed under the [Apache License 2.0](LICENSE). By submitting a contribution, you agree that it is licensed under the same terms (Apache-2.0, section 5). Only submit code that you wrote yourself, or that you have the right to submit under that license.

## Be kind

Be respectful and constructive in issues, reviews and discussions. Everyone here is volunteering their time.
