#!/usr/bin/env node
// The text of a GitHub Release: the CHANGELOG section of the tag, from CHANGELOG.md, with a line that says what the library is.
//
//   node scripts/release/release-notes.mjs --tag v1.5.0            print the notes
//   node scripts/release/release-notes.mjs --tag v1.5.0 --check    exit 1 when the tag has no real notes (the Release workflow stops before it publishes anything)
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { changelogSection, TAG } from './sync-version.mjs';
import { isStub } from './changelog.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export function notes(tag, changelog) {
  const m = TAG.exec(tag); if (!m) throw new Error(`"${tag}" is not a release tag like v1.2.3`);
  const body = changelogSection(changelog, m[1]);
  if (!body || isStub(body)) throw new Error(`CHANGELOG.md has no real notes for ${m[1]}`);
  const repo = process.env.GITHUB_REPOSITORY || 'JebbyCodes/OpenTick-Packs';
  return `${body}\n\n---\n\nThe pack library for OpenTick, version ${m[1]}. Early stage: updates may introduce breaking changes, so read the notes above. [All changes](https://github.com/${repo}/blob/${tag}/CHANGELOG.md) · [Timeline](https://github.com/${repo}/blob/${tag}/docs/TIMELINE.md)\n`;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf('--tag'), tag = i >= 0 ? process.argv[i + 1] : '';
  try {
    const text = notes(tag, existsSync(join(root, 'CHANGELOG.md')) ? readFileSync(join(root, 'CHANGELOG.md'), 'utf8') : '');
    if (process.argv.includes('--check')) console.log(`The notes for ${tag} are there (${text.split('\n').length} lines).`); else process.stdout.write(text);
  } catch (e) { console.error(`::error title=Release notes::${e.message}`); console.error(e.message); process.exit(1); }
}
