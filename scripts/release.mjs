// Release tooling, run at the repository root (the functions are in scripts/lib/release.mjs):
//   npm run bump -- X.Y.Z                  set the version of every package, the NuGet package, the samples and the
//                                          lockfiles (then date the CHANGELOG by hand)
//   npm run release:check                  every version agrees, the CHANGELOG starts with [Unreleased]
//   npm run release:check -- vX.Y.Z        also: the tag is v + the version, the CHANGELOG has a dated [X.Y.Z] section,
//                                          and a tag that exists is on origin/main (--require-tag-ref: it must exist)
//   node scripts/release.mjs version       print the version
//   node scripts/release.mjs notes [X.Y.Z] [--dry-run]
//                                          print the CHANGELOG section of a version (default: the current one);
//                                          --dry-run falls back to [Unreleased] when the release is not dated yet
//   node scripts/release.mjs verify-artifacts <dir> [--commit <sha>]
//                                          check the npm tarballs and the .nupkg that the release workflow packed in <dir>
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bump, check, notes, verifyArtifacts } from './lib/release.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const [command, ...rest] = process.argv.slice(2);
const flags = new Set(rest.filter((a) => a.startsWith('--')));
const positional = rest.filter((a) => !a.startsWith('--'));
const coreVersion = () => JSON.parse(fs.readFileSync(path.join(repo, 'packages', 'core', 'package.json'), 'utf8')).version;

const fail = (message) => {
  console.error(message);
  process.exit(1);
};
const usage = () =>
  fail(
    'usage: node scripts/release.mjs bump <X.Y.Z> | check [vX.Y.Z] [--require-tag-ref] | version | notes [X.Y.Z] [--dry-run] | verify-artifacts <dir> [--commit <sha>]',
  );

try {
  switch (command) {
    case 'bump': {
      if (positional.length !== 1) usage();
      const changed = bump(repo, positional[0]);
      console.log(changed.length ? `Version ${positional[0]} written to:\n  ${changed.join('\n  ')}` : `Every place already has ${positional[0]}.`);
      console.log(`Now move "## [Unreleased]" of CHANGELOG.md to "## [${positional[0]}] - YYYY-MM-DD" when you release it.`);
      const problems = check(repo);
      if (problems.length) fail(`The versions still disagree:\n  ${problems.join('\n  ')}`);
      break;
    }
    case 'check': {
      const tag = positional[0] ?? '';
      const problems = check(repo, tag, { requireTagRef: flags.has('--require-tag-ref') });
      if (problems.length) fail(`release:check found ${problems.length} problem(s):\n  ${problems.join('\n  ')}`);
      console.log(`Version ${coreVersion()}: every place agrees${tag ? `; tag ${tag} is fine` : ''}.`);
      break;
    }
    case 'version':
      console.log(coreVersion());
      break;
    case 'notes':
      console.log(notes(repo, positional[0] ?? coreVersion(), { unreleasedOk: flags.has('--dry-run') }));
      break;
    case 'verify-artifacts': {
      if (positional.length < 1) usage();
      const at = rest.indexOf('--commit');
      const commit = at >= 0 ? rest[at + 1] : undefined;
      const dir = positional.find((p) => p !== commit) ?? positional[0];
      const problems = verifyArtifacts(repo, path.resolve(dir), { commit });
      if (problems.length) fail(`The packed artifacts have ${problems.length} problem(s):\n  ${problems.join('\n  ')}`);
      console.log('The npm tarballs and the .nupkg hold the expected files.');
      break;
    }
    default:
      usage();
  }
} catch (e) {
  fail(e.message);
}
