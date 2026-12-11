// Type-checks the sample with vue-tsc (tsconfig.json: strictTemplates): the app and test/types/*.vue, whose
// @vue-expect-error cases must fail. This is the automated check of @hnanh90/smooth-editor/vue
// (packages/core/types/vue.d.ts) and of how Volar types <smooth-editor>. Skipped until the core is built (the
// declarations live in its dist/).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const sample = fileURLToPath(new URL('../', import.meta.url));
const declarations = new URL('../../../../packages/core/dist/types/vue.d.ts', import.meta.url);
const skip = existsSync(fileURLToPath(declarations)) ? false : 'packages/core/dist is missing: run `npm run build` first';

test('vue-tsc passes on the sample and the template type cases', { skip }, () => {
  const bin = require.resolve('vue-tsc/bin/vue-tsc.js');
  const result = spawnSync(process.execPath, [bin, '--noEmit', '-p', 'tsconfig.json', '--pretty', 'false'], {
    cwd: sample,
    encoding: 'utf8',
  });
  assert.equal(result.status, 0, `${result.stdout}${result.stderr}`);
});
