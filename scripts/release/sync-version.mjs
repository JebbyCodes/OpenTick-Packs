#!/usr/bin/env node
// Pushing a tag is the whole release procedure. This is what makes that safe: given the tag, it brings every file in the repository to that
// version, so nobody has to edit a version number first and nothing can be forgotten.
//
//   node scripts/release/sync-version.mjs --tag v1.5.0            do it (the Release workflow runs this and commits the result)
//   node scripts/release/sync-version.mjs --tag v1.5.0 --check    change nothing; exit 1 when the files do not already match the tag
//
// What it does, in order:
//   1. checks the tag is a version (v1.2.3 or v1.2.3-beta.1) that is not older than package.json (a release cannot go backwards)
//   2. CHANGELOG.md: if there is no finished "## 1.2.3" section, writes one from the commits since the previous tag (changelog.mjs);
//      a "## Unreleased" section or a section somebody wrote by hand is kept exactly and becomes that version's section
//   3. package.json (the library's version: the one number that names a release; index.json reads it when the site is built)
//   4. docs/TIMELINE.md (timeline.mjs)
//   5. proves it worked: package.json says the version, the CHANGELOG has a section for it with real text, the timeline is up to date,
//      and no other tracked file still names the old version
// With GITHUB_OUTPUT set it reports `changed=true|false` and `version=`.
//
// A release of the library is not a release of OpenTick (their numbers are separate), and it is not a pack's `version` or a pack `format`:
// none of those change because of a tag here.
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync, appendFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { applySection, groupCommits, previousTag, commitsSince, cmpVersion, isStub } from './changelog.mjs';
import { build as buildTimeline, OUT as TIMELINE } from './timeline.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const P = f => join(root, f), rd = f => readFileSync(P(f), 'utf8');
const arg = n => { const i = process.argv.indexOf('--' + n); return i >= 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : ''; };
const fail = msg => { console.error(`::error title=Release version sync::${msg}`); console.error(msg); process.exit(1); };
export const TAG = /^v(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)$/;
export const FILES = { pkg: 'package.json', changelog: 'CHANGELOG.md' };

const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// the text of the "## 1.5.0" section (without its heading), or '' when there is none
export function changelogSection(text, v) { const m = new RegExp(`^## v?${esc(v)}\\b[^\\n]*\\n([\\s\\S]*?)(?=^## |(?![\\s\\S]))`, 'm').exec(text); return m ? m[1].trim() : ''; }
export const versions = () => ({ [FILES.pkg]: JSON.parse(rd(FILES.pkg)).version });
// anything that does not hold together, as sentences (empty = fine)
export function problems(v) {
  const out = [], cl = existsSync(P(FILES.changelog)) ? rd(FILES.changelog) : '', body = changelogSection(cl, v);
  if (!body) out.push(`${FILES.changelog} has no "## ${v}" section`); else if (isStub(body)) out.push(`the "## ${v}" section of ${FILES.changelog} has no bullet points`);
  return out;
}
// the version is written like the rest of package.json (two spaces, a final newline), changing nothing else
export function setPackageVersion(v) {
  const text = rd(FILES.pkg), next = text.replace(/("version"\s*:\s*")[^"]+(")/, `$1${v}$2`);
  if (next === text && JSON.parse(text).version !== v) throw new Error('package.json has no "version" to change');
  if (next !== text) writeFileSync(P(FILES.pkg), next);
}

// text files that may legitimately name an old version (history, generated lists, tests, pictures)
const ALLOW = [/^CHANGELOG\.md$/, /^docs\/TIMELINE\.md$/, /^MAINTAINING\.md$/, /^node_modules\//, /^_site\//, /^report\//, /^shots\//, /^test\//, /^\.git\//, /^packs\//, /^bundles\//, /^sources\//, /^usage\/(?!README)/,
  /^docs\/(format-\d|examples\/)/, /\.(png|jpg|jpeg|gif|webp|ico|woff2?|ttf|zip|gz)$/i];
export function staleFiles(oldV, newV) {
  if (!oldV || oldV === newV) return [];
  const out = [], re = new RegExp(`(?<![\\d.])${oldV.replace(/\./g, '\\.')}(?![\\d])`);
  let files = null;
  try { files = execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1 << 26 }).split('\n').filter(Boolean); } catch { /* not a git checkout */ }
  if (!files) { files = []; const walk = d => { for (const n of readdirSync(P(d || '.'))) { const rel = d ? `${d}/${n}` : n; if (/^(node_modules|_site|\.git|report|shots)$/.test(n)) continue; const st = statSync(P(rel)); st.isDirectory() ? walk(rel) : files.push(rel); } }; walk(''); }
  for (const f of files) {
    if (ALLOW.some(r => r.test(f)) || !existsSync(P(f))) continue;
    let t; try { if (statSync(P(f)).size > 2e6) continue; t = rd(f); } catch { continue; }
    if (t.includes('\u0000')) continue;
    const line = t.split('\n').findIndex(l => re.test(l)); if (line >= 0) out.push({ file: f, line: line + 1 });
  }
  return out;
}

export function sync(tag, { date = '', quiet = false } = {}) {
  const m = TAG.exec(tag); if (!m) throw new Error(`"${tag}" is not a release tag like v1.2.3 or v1.2.3-beta.1`);
  const v = m[1], was = JSON.parse(rd(FILES.pkg)).version, log = (...a) => { if (!quiet) console.log(...a); };
  if (cmpVersion(v, was) < 0) throw new Error(`The tag ${tag} is older than the version in package.json (${was}). A release cannot go backwards: tag a newer version, or lower package.json on purpose first.`);
  // 2. the changelog
  const prev = previousTag(v), repo = process.env.GITHUB_REPOSITORY || 'JebbyCodes/OpenTick-Packs';
  const cl = rd(FILES.changelog), commits = commitsSince(prev), next = applySection(cl, v, groupCommits(commits, repo));
  if (next !== cl) writeFileSync(P(FILES.changelog), next);
  log(`CHANGELOG.md: ${next !== cl ? 'wrote the ' + v + ' section (' + commits.length + ' commit(s) since ' + (prev || 'the start') + ' read)' : 'the ' + v + ' section was already there'}`);
  // 3. the version
  setPackageVersion(v);
  // 4. the timeline
  writeFileSync(P(TIMELINE), buildTimeline({ date: date || new Date().toISOString().slice(0, 10), newest: v }));
  // 5. proof
  const after = versions(), bad = Object.entries(after).filter(([, x]) => x !== v).map(([f, x]) => `${f} says ${x}`), more = problems(v);
  if (bad.length || more.length) throw new Error('After the sync these still disagree: ' + [...bad, ...more].join('; '));
  return { version: v, was, previousTag: prev, commits: commits.length, stale: staleFiles(was, v) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const tag = arg('tag') || ('v' + JSON.parse(rd(FILES.pkg)).version);
  if (!TAG.test(tag)) fail(`"${tag}" is not a release tag like v1.2.3 or v1.2.3-beta.1`);
  const v = TAG.exec(tag)[1];
  if (process.argv.includes('--check')) {
    const was = JSON.parse(rd(FILES.pkg)).version, bad = Object.entries(versions()).filter(([, x]) => x !== v), more = problems(v);
    if (was !== v || bad.length || more.length) fail(`The files do not match ${tag}: ` + [...bad.map(([f, x]) => `${f} says ${x}`), ...more].join('; '));
    console.log(`Every file already says ${v}.`); process.exit(0);
  }
  const before = new Map(); for (const f of [FILES.pkg, FILES.changelog, TIMELINE]) if (existsSync(P(f))) before.set(f, rd(f));
  let r; try { r = sync(tag, { date: arg('date') }); } catch (e) { fail(e.message); }
  const changed = [...before].some(([f, t]) => !existsSync(P(f)) || rd(f) !== t) || r.was !== v;
  for (const s of r.stale) console.log(`::warning file=${s.file},line=${s.line}::This file still mentions ${r.was}. Check whether it should say ${v}.`);
  console.log(`Version ${r.was} -> ${r.version}: ${r.commits} commit(s) read since ${r.previousTag || 'the start'}; ${r.stale.length} file(s) still mention the old version.`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `changed=${changed}\nversion=${v}\n`);
}
