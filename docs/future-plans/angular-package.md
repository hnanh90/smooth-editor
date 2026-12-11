# Future plan: publish `@hnanh90/smooth-editor-angular` with ng-packagr

**Status:** not planned. Revisit when a trigger below happens.

## Context

Phase 5 gives Angular users a documented `ControlValueAccessor` directive (about 30 lines) over `<smooth-editor>` in the README, plus a sample app `samples/web/angular` (Angular 22, zoneless) with its own `package.json` and lockfile, built by a separate workflow. Users copy the directive into their app. There is no Angular package and no automated test of the directive.

## Why consider it later

- Installable with `npm install`, with types and editor hints, and findable on npm.
- One place to fix bugs: users upgrade instead of copying code again.
- The directive can be tested automatically with Angular's test runner.
- Room for extras: a wrapper component, `ng add`, form validators.

## Triggers

Do it when one of these is true:

- Several Angular users ask for a package.
- Copied directives drift from the sample and cause support work.
- The project accepts to follow Angular's release cadence (a major version about every six months).

## Suggested approach

1. **Name and scope.** Use the npm scope chosen in Phase 6, `@hnanh90`, and the name `@hnanh90/smooth-editor-angular`, next to `@hnanh90/smooth-editor` (core) and `@hnanh90/smooth-editor-react`.
2. **Create `packages/angular`** as a workspace, or as a separate project with its own lockfile (see the cost below; the recommendation is a separate project).
3. **Move the directive from the README into the package.** Keep it a standalone directive with `ControlValueAccessor`. Map:
   - `writeValue` → `value`;
   - `input` → `onChange`;
   - touched on `change` or `focusout` (the host never receives `blur`);
   - `setDisabledState` → `disabled`.
   Add `CUSTOM_ELEMENTS_SCHEMA` guidance, typed inputs for `theme`, `labels` and `uploadImage`, and a guard for SSR (register the element only in the browser).
4. **Build with ng-packagr** in partial-compilation mode, so apps compile it with their own Angular version. Set `peerDependencies` to the supported Angular range, and `@hnanh90/smooth-editor` as a peer or dependency.
5. **Tests.** Directive tests with the Angular test runner (`writeValue`, change events, touched, disabled, no echo into the editor), plus a type test. Reuse `samples/web/angular` as the integration app.
6. **CI.** A separate workflow that runs on changes to the package, the sample or the element, and on a schedule to catch new Angular releases. Do not add the Angular toolchain to the main CI job.
7. **Release.** Version it together with core. Add a compatibility table (Angular version ↔ package version) to the README and a note in `CONTRIBUTING.md`.

## Cost and risks

- **Toolchain:** about 245 npm packages, with CC-BY-4.0, BlueOak-1.0.0 and MPL-2.0 licences (all build-time only) and three native install scripts (`lmdb`, `msgpackr-extract`, `@parcel/watcher`). Each needs the user's approval. Keep them out of the main workspace if possible, and turn off the CLI cache and those scripts in CI.
- **TypeScript:** Angular 22 needs `>=6.0 <6.1`, which also limits the TypeScript version used by core.
- **Maintenance:** each Angular major release needs a check, and the supported range may need to change. Dropping support for an old Angular version is a breaking change after the first release in use (see "No backward compatibility yet" in `CLAUDE.md`).
- **Support:** a package brings issues about Angular versions, SSR and zone setups.
- The directive is small, so the value is mostly install experience and trust, not code reuse.
