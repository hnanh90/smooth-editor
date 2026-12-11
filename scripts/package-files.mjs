// Puts the repository's licence files into a package folder for `npm pack` / `npm publish`, and takes them out again.
// packages/react runs it from its prepack and postpack scripts (npm runs them in the package folder):
//   node ../../scripts/package-files.mjs copy    copies LICENSE and NOTICE from the repository root
//   node ../../scripts/package-files.mjs clean   removes the copies (only files equal to the root's)
// It acts only in a folder directly under packages/ (compared by real path, so a junction or a differently-cased
// drive letter cannot point it at the root's own files). The copies are git-ignored, so a pack that fails between
// the two never leaves files to commit. packages/core needs no copy: build.mjs writes the licence files into dist/.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FILES = ['LICENSE', 'NOTICE'];
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const action = process.argv[2];

const fail = (message) => {
  console.error(`package-files: ${message}`);
  process.exit(1);
};
const realPath = (p) => fs.realpathSync.native(p);
const samePath = (a, b) => (process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b);

if (action !== 'copy' && action !== 'clean') fail('usage: node scripts/package-files.mjs copy|clean');

const packages = realPath(path.join(repo, 'packages'));
const target = realPath(process.cwd());
if (!samePath(path.dirname(target), packages) || !fs.existsSync(path.join(target, 'package.json'))) {
  fail(`run it in a package folder directly under ${packages} (from its prepack/postpack script), not in ${target}`);
}

for (const name of FILES) {
  const source = path.join(repo, name);
  const copy = path.join(target, name);
  if (action === 'copy') {
    fs.copyFileSync(source, copy);
  } else if (fs.existsSync(copy)) {
    // Remove only what `copy` wrote: a different file is someone's, not ours.
    if (!fs.readFileSync(copy).equals(fs.readFileSync(source))) fail(`${copy} differs from ${source}; left in place`);
    fs.rmSync(copy);
  }
}
