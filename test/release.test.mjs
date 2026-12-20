// The release tooling: a tag is the whole release. scripts/release/sync-version.mjs brings package.json, CHANGELOG.md and docs/TIMELINE.md to the tag's version
// with nobody typing anything. This test does it in a throw-away git repository (made here, with a few commits and a tag), never in the real one.
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, copyFileSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync, execFileSync } from 'node:child_process';
import { parseSubject, classify, groupCommits, renderSection, applySection, cmpVersion } from '../scripts/release/changelog.mjs';
import { releases, highlights, render } from '../scripts/release/timeline.mjs';
import { notes } from '../scripts/release/release-notes.mjs';
import { TAG, changelogSection } from '../scripts/release/sync-version.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/* 1. pure parts */
assert.deepEqual(parseSubject('feat(panels)!: show the Focus timer (#41)'), { type: 'feat', scope: 'panels', breaking: true, text: 'show the Focus timer', pr: 41 });
assert.equal(classify({ subject: 'fix: a pack with no sections' }), 'Fixed');
assert.equal(classify({ subject: 'Add a drawing kit' }), 'Added');
assert.equal(classify({ subject: 'Bump playwright from 1.49.0 to 1.50.0' }), 'Dependencies');
assert.equal(classify({ subject: 'chore(release): v1.5.0' }), null, 'a release commit is not news');
assert.equal(classify({ subject: 'Merge branch main into x' }), null);
assert.ok(cmpVersion('1.5.0', '1.4.0') > 0 && cmpVersion('v1.5.0-beta.1', '1.5.0') < 0 && cmpVersion('1.5.0', 'v1.5.0') === 0);
assert.ok(TAG.test('v1.5.0') && TAG.test('v1.5.0-beta.1') && !TAG.test('1.5.0') && !TAG.test('v1.5'));
const groups = groupCommits([{ subject: 'feat: Panels (#2)', body: '', author: 'a' }, { subject: 'fix: Wrong colour', body: '', author: 'a' }, { subject: 'chore(release): v1.4.0', body: '', author: 'a' }], 'o/r');
const sec = renderSection('1.5.0', groups);
assert.match(sec, /^## 1\.5\.0\n/); assert.match(sec, /\*\*Added\*\*\n- Panels \(\[#2\]\(https:\/\/github\.com\/o\/r\/pull\/2\)\)/); assert.match(sec, /\*\*Fixed\*\*\n- Wrong colour/);
const hand = '# Changelog\n\n## Unreleased\n\n**Added**\n- Written by a person\n\n## 1.4.0\n\n**Added**\n- Old\n';
const out = applySection(hand, '1.5.0', groups);
assert.match(out, /## 1\.5\.0\n\n\*\*Added\*\*\n- Written by a person/, 'an Unreleased section somebody wrote becomes the release section, untouched'); assert.ok(!/Unreleased/.test(out)); assert.ok(!/Panels/.test(out), 'and git does not add to it');
assert.equal(applySection(out, '1.5.0', groups), out, 'running it again changes nothing');
assert.equal(releases('# Changelog\n\n## 1.5.0\n\n- A\n\n## 1.4.0\n\n- B\n').map(r => r.version).join(), '1.5.0,1.4.0');
assert.deepEqual(highlights('- **Big thing.** more words\n- Another one. And more').shown, ['Big thing', 'Another one']);
assert.match(render('# Changelog\n\n## 1.5.0\n\n- **A thing**\n', '', { date: '2026-12-20', newest: '1.5.0' }), /## 1\.5\.0 · 2026-12-20/);
assert.throws(() => notes('v1.5.0', '# Changelog\n\n## 1.5.0\n\nTODO\n'), /no real notes/);
assert.match(notes('v1.5.0', '# Changelog\n\n## 1.5.0\n\n**Added**\n- A thing\n'), /- A thing[\s\S]*version 1\.5\.0/);
assert.equal(changelogSection('## 1.5.0\n\nx\n\n## 1.4.0\n\ny', '1.4.0'), 'y');

/* 2. the real thing, in a throw-away repository */
const dir = mkdtempSync(join(tmpdir(), 'packs-release-'));
try {
  const run = (...a) => execFileSync(a[0], a.slice(1), { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const git = (...a) => run('git', '-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false', ...a);
  mkdirSync(join(dir, 'scripts', 'release'), { recursive: true }); mkdirSync(join(dir, 'docs'));
  for (const f of ['changelog', 'timeline', 'sync-version', 'release-notes']) copyFileSync(join(ROOT, 'scripts/release', f + '.mjs'), join(dir, 'scripts/release', f + '.mjs'));
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'x', version: '1.4.0', type: 'module' }, null, 2) + '\n');
  writeFileSync(join(dir, 'CHANGELOG.md'), '# Changelog\n\n## 1.4.0\n\n**Added**\n- The first thing\n');
  git('init', '-q', '-b', 'main'); git('add', '-A'); git('commit', '-q', '-m', 'Initial commit'); git('tag', 'v1.4.0');
  writeFileSync(join(dir, 'a.txt'), 'a'); git('add', '-A'); git('commit', '-q', '-m', 'feat(panels): show the real Focus timer (#7)');
  writeFileSync(join(dir, 'b.txt'), 'b'); git('add', '-A'); git('commit', '-q', '-m', 'fix: a theme with no accent colour (#8)');
  const sync = (...a) => spawnSync('node', ['scripts/release/sync-version.mjs', ...a], { cwd: dir, encoding: 'utf8', env: { ...process.env, GITHUB_REPOSITORY: 'o/r', GITHUB_OUTPUT: '' } });
  assert.notEqual(sync('--tag', 'v1.5.0', '--check').status, 0, 'before the sync the files do not match the tag');
  const r = sync('--tag', 'v1.5.0', '--date', '2026-12-20'); assert.equal(r.status, 0, r.stdout + r.stderr);
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')), cl = readFileSync(join(dir, 'CHANGELOG.md'), 'utf8'), tl = readFileSync(join(dir, 'docs/TIMELINE.md'), 'utf8');
  assert.equal(pkg.version, '1.5.0'); assert.equal(pkg.name, 'x', 'nothing else in package.json changed');
  assert.match(cl, /## 1\.5\.0\n\n\*\*Added\*\*\n- \*\*Panels\*\* - Show the real Focus timer/); assert.match(cl, /\*\*Fixed\*\*\n- A theme with no accent colour/); assert.match(cl, /## 1\.4\.0\n\n\*\*Added\*\*\n- The first thing/, 'older sections are untouched');
  assert.match(tl, /## 1\.5\.0 · 2026-12-20/); assert.match(tl, /latest \*\*1\.5\.0\*\*/);
  assert.equal(sync('--tag', 'v1.5.0', '--check').status, 0, 'after the sync every file matches the tag');
  const again = sync('--tag', 'v1.5.0'); assert.equal(again.status, 0); assert.equal(readFileSync(join(dir, 'CHANGELOG.md'), 'utf8'), cl, 'a second run writes nothing new');
  const back = sync('--tag', 'v1.4.1'); assert.notEqual(back.status, 0); assert.match(back.stdout + back.stderr, /cannot go backwards/);
  const bad = sync('--tag', '1.5.0'); assert.notEqual(bad.status, 0);
  assert.equal(spawnSync('node', ['scripts/release/release-notes.mjs', '--tag', 'v1.5.0', '--check'], { cwd: dir, encoding: 'utf8' }).status, 0, 'the release has notes');
  // the real repository agrees with itself: the timeline is made from the changelog
  const real = spawnSync('node', [join(ROOT, 'scripts/release/timeline.mjs'), '--check'], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(real.status, 0, 'docs/TIMELINE.md is up to date: run node scripts/release/timeline.mjs\n' + real.stderr);
} finally { rmSync(dir, { recursive: true, force: true }); }
console.log('release tests passed (changelog from commits, version sync from a tag in a throw-away repository, a release cannot go backwards, notes, timeline)');
