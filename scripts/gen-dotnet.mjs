// Writes the C# that mirrors the JSON sources of the editor core into src/SmoothEditor/Generated/*.g.cs.
// The generated files are committed, so .NET-only builds never need Node. Run at the repository root:
//   npm run gen               → write the files that changed, delete any other *.g.cs in that folder
//   npm run gen -- --check    → write nothing; exit 1 and list the stale files
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { OUTPUT_DIR, generate } from './lib/dotnet-gen.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(repo, OUTPUT_DIR);
const check = process.argv.includes('--check');

let files;
try {
  files = generate({ coreDir: path.join(repo, 'packages', 'core') });
} catch (e) {
  console.error(e.message);
  process.exit(1);
}

const existing = fs.existsSync(outDir) ? fs.readdirSync(outDir).filter((f) => f.endsWith('.g.cs')) : [];
const stale = [];

for (const [name, content] of files) {
  const target = path.join(outDir, name);
  const current = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : null;
  if (current === content) {
    if (!check) console.log(`unchanged ${OUTPUT_DIR}/${name}`);
    continue;
  }
  stale.push(`${OUTPUT_DIR}/${name}`);
  if (!check) {
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(target, content);
    console.log(`wrote     ${OUTPUT_DIR}/${name}`);
  }
}

for (const name of existing.filter((f) => !files.has(f))) {
  stale.push(`${OUTPUT_DIR}/${name} (not generated any more)`);
  if (!check) {
    fs.rmSync(path.join(outDir, name));
    console.log(`deleted   ${OUTPUT_DIR}/${name}`);
  }
}

if (check) {
  if (stale.length) {
    console.error(`Stale generated C# (run \`npm run gen\` at the repository root):\n  ${stale.join('\n  ')}`);
    process.exit(1);
  }
  console.log('Generated C# is up to date.');
}
