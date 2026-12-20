#!/usr/bin/env node
// The pull request check: is every pack in packs/ one that OpenTick accepts, under the library's rules (scripts/lib/rules.mjs)?
//
//   node scripts/validate.mjs                      check every pack
//   node scripts/validate.mjs --base origin/main   also work out what this change touches (needs git history): shows each changed pack's code,
//                                                  requires a new version when a pack that is already published is changed, and lists what is deleted
//   --strict-scope    for pull requests from people who do not maintain the library: only packs/<id>.json, bundles/<id>.json and an icon pack's SVG files in sources/<id>/ may change
//   --report <dir>    where to write validate.md (for the pull request comment) and validate.json (default: report)
//
// OpenTick's own source is needed (it reads the packs): OPENTICK_DIR, or a checkout named OpenTick next to this folder.
import { readdirSync, readFileSync, writeFileSync, mkdirSync, statSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, loadApp } from './lib/app.mjs';
import { inspectPack, inspectBundle, inspectUpdate, cmpVersion } from './lib/rules.mjs';
import { compileAll } from './icons-compile.mjs';

const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 });
const mdText = s => String(s).replace(/[\\`*_{}\[\]<>|#~]/g, c => '\\' + c).replace(/\s+/g, ' ').slice(0, 400); // text from a pack file is shown as text in the comment

/* Library-wide: files that do not belong in packs/ or bundles/, codes that collide. app: what scripts/lib/app.mjs loads (or just OpenTick's packParse). */
export function checkLibrary(root, app) {
  const tools = typeof app === 'function' ? { parse: app } : app, problems = [], packs = [], bundles = [];
  const list = folder => { const dir = join(root, folder); return existsSync(dir) ? readdirSync(dir).sort().filter(n => n !== '.gitkeep').map(name => ({ name, abs: join(dir, name), file: `${folder}/${name}` })) : null; };
  const dirs = list('packs'); if (!dirs) return { problems: ['There is no packs/ folder.'], packs, bundles };
  for (const { name, abs, file } of dirs) {
    if (statSync(abs).isDirectory() || !name.endsWith('.json')) { problems.push(`${file}: only pack files (.json) belong in packs/.`); continue; }
    packs.push(inspectPack(file, readFileSync(abs), tools.parse, { formatNeeded: tools.formatNeeded, appVersion: tools.version }));
  }
  const ids = new Set(packs.filter(p => p.ok).map(p => p.id));
  for (const { name, abs, file } of list('bundles') || []) {
    if (statSync(abs).isDirectory() || !name.endsWith('.json')) { problems.push(`${file}: only bundle files (.json) belong in bundles/.`); continue; }
    bundles.push(inspectBundle(file, readFileSync(abs), tools.bundle || (() => { throw new Error('this version of OpenTick does not know bundles'); }), ids));
  }
  findCollisions([...packs, ...bundles]);
  return { problems, packs, bundles };
}
// two packs with the same code (a one-in-a-trillion accident): both are told, one of them picks another id
export function findCollisions(packs) {
  const byCode = new Map();
  for (const p of packs) if (p.row) { if (byCode.has(p.row.code)) { const q = byCode.get(p.row.code); for (const x of [p, q]) { x.errors.push(`Its code ${x.row.code} is the same as the code of "${(x === p ? q : p).id}". Choose a different id for one of them.`); x.ok = false; } } else byCode.set(p.row.code, p); }
}

/* What a change touches, from git: [{ status: 'A'|'M'|'D', file }] */
export function changedFiles(base) { // the working folder against base: on GitHub that is the pull request; on your computer it includes what you have not committed yet
  const out = git('diff', '--name-status', '--no-renames', base).split('\n').filter(Boolean).map(l => { const [status, ...f] = l.split('\t'); return { status: status[0], file: f.join('\t') }; });
  for (const f of git('ls-files', '--others', '--exclude-standard').split('\n').filter(Boolean)) out.push({ status: 'A', file: f });
  return out;
}
const baseText = (base, file) => { try { return git('show', `${base}:${file}`); } catch (e) { return null; } };

const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
// what is in a pack, in a few words (the report and the console)
export const packWhat = r => [r.sections ? plural(r.sections, 'section') : '', r.themes ? plural(r.themes, 'theme') : '', r.icons ? plural(r.icons, 'icon set') : '', r.extras ? 'task or note fields' : '', r.buttons ? plural(r.buttons, 'button') : '', r.panels ? plural(r.panels, 'panel') + (r.code ? ' (runs code)' : '') : '', r.draw ? 'drawing kit' : '', r.entries ? r.entries + ' entries' : ''].filter(Boolean).join(' · ');

export async function run(argv = process.argv.slice(2)) {
  const opt = { base: '', strict: false, report: 'report' };
  for (let i = 0; i < argv.length; i++) { if (argv[i] === '--base') opt.base = argv[++i]; else if (argv[i] === '--strict-scope') opt.strict = true; else if (argv[i] === '--report') opt.report = argv[++i]; }
  const app = await loadApp(), lib = checkLibrary(ROOT, app), problems = [...lib.problems], notes = [];
  // an icon pack kept as SVG files in sources/ must be exactly what its folder compiles to (what is reviewed and published is packs/<id>.json)
  try { for (const c of compileAll(ROOT)) { const path = join(ROOT, c.file); if ((existsSync(path) ? readFileSync(path, 'utf8') : null) !== c.text) problems.push(`${c.file}: it is not what sources/${c.id}/ compiles to. Run "node scripts/icons-compile.mjs" and commit the result.`); } } catch (e) { problems.push(String(e && e.message || e)); }
  const by = new Map([...lib.packs.map(p => [`packs/${p.id}`, p]), ...lib.bundles.map(b => [`bundles/${b.id}`, b])]);
  let changes = [], changedPacks = [], changedBundles = [], otherChanged = [];
  if (opt.base) {
    try { changes = changedFiles(opt.base); } catch (e) { problems.push(`Could not work out what changed against ${opt.base}: ${String(e.message).split('\n')[0]}`); }
    for (const c of changes) {
      const m = /^(packs|bundles)\/([^/]+)\.json$/.exec(c.file);
      if (!m && /^sources\/[a-z0-9-]+\/(?:pack\.json|[a-z0-9-]+\/(?:replace|add)\/[A-Za-z0-9_-]+\.svg)$/.test(c.file)) continue; // the drawings an icon pack was compiled from: the check above holds them to the compiled file
      if (!m) { otherChanged.push(c.file); if (opt.strict) problems.push(`${c.file}: a pull request from outside the maintainers may only change files in packs/ and bundles/ (and the SVG files of an icon pack in sources/). Changes anywhere else need the maintainer (open an issue instead).`); continue; }
      const kind = m[1] === 'packs' ? 'pack' : 'bundle';
      if (c.status === 'D') { notes.push(`**${mdText(c.file)}** is deleted: its code stops working in every OpenTick.`); continue; }
      (kind === 'pack' ? changedPacks : changedBundles).push(m[2]);
      const p = by.get(`${m[1]}/${m[2]}`); if (!p) continue;
      const old = c.status === 'M' ? baseText(opt.base, c.file) : null;
      if (old !== null) {
        const mine = kind === 'pack' ? p.pack : p.bundle;
        let ov = ''; try { ov = JSON.parse(old).version || ''; } catch (e) { /* the old file was broken; nothing to compare */ }
        const nv = mine ? mine.version : ''; // (a file that failed to read has no version to compare; its errors are already listed)
        if (mine && ov && cmpVersion(nv, ov) <= 0) { p.errors.push(`This ${kind} is already published as version ${ov}. Raise "version" (to ${ov.replace(/(\d+)$/, n => +n + 1)}, for example) so people who have it can tell the new one apart.`); p.ok = false; }
        // the same file, read the way the app reads it, against the version people already have: what installed copies lose, and what is newly asked of them
        try {
          const before = kind === 'pack' ? app.parse(old).pack : app.bundle(JSON.parse(old)).bundle;
          if (mine) for (const t of inspectUpdate(before, mine, kind).warnings) p.warnings.push(t);
        } catch (e) { /* the old file cannot be read by this OpenTick any more: nothing to compare */ }
        try { const oa = JSON.parse(old).author; if (mine && oa && oa !== mine.author) p.warnings.push(`The author changed from “${mdText(oa)}” to “${mdText(mine.author)}”.`); } catch (e) { /* as above */ }
      }
    }
  }
  const shown = opt.base ? lib.packs.filter(p => changedPacks.includes(p.id)) : lib.packs, shownB = opt.base ? lib.bundles.filter(b => changedBundles.includes(b.id)) : lib.bundles;
  const all = [...lib.packs.map(p => ['packs', p]), ...lib.bundles.map(b => ['bundles', b])];
  const errorsAll = problems.length + all.reduce((n, [, p]) => n + p.errors.length, 0);
  // what the performance check should look at: the changed packs, or everything when only the machinery changed. A bundle is measured too, installed whole (all of its
  // packs together): the bundles that changed, and the bundles that contain a changed pack.
  const perfTargets = opt.base ? (changedPacks.length ? changedPacks : changedBundles.length ? [] : otherChanged.length ? lib.packs.map(p => p.id) : []) : lib.packs.map(p => p.id);
  const holdsChangedPack = b => !!b.row && b.row.packs.some(id => changedPacks.includes(id));
  const perfBundles = opt.base ? (changedPacks.length || changedBundles.length ? lib.bundles.filter(b => changedBundles.includes(b.id) || holdsChangedPack(b)).map(b => b.id) : otherChanged.length ? lib.bundles.map(b => b.id) : []) : lib.bundles.map(b => b.id);

  // ---- the report ----
  const lines = [`## ${errorsAll ? '❌' : '✅'} Pack check: ${errorsAll ? errorsAll + ' problem' + (errorsAll === 1 ? '' : 's') + ' to fix' : 'passed'}`, '', `Checked with OpenTick ${mdText(app.version)}, which reads the files exactly as the app does.`, ''];
  const mark = p => (p.errors.length ? '❌' : p.warnings.length ? '⚠️' : '✅');
  if (shown.length) {
    lines.push('| Pack | Code | What is in it | Result |', '|---|---|---|---|');
    for (const p of shown) lines.push(`| \`${mdText(p.id)}\` | ${p.row ? '`' + p.row.code + '`' : '—'} | ${p.row ? packWhat(p.row) || '—' : '—'} | ${mark(p)} |`);
    lines.push('');
  }
  if (shownB.length) {
    lines.push('| Bundle | Code | Packs in it | Result |', '|---|---|---|---|');
    for (const b of shownB) lines.push(`| \`${mdText(b.id)}\` | ${b.row ? '`' + b.row.code + '`' : '—'} | ${b.row ? b.row.packs.map(x => '`' + mdText(x) + '`').join(', ') : '—'} | ${mark(b)} |`);
    lines.push('');
  }
  if ([...shown, ...shownB].some(p => p.row)) lines.push('The **code** is what people type into OpenTick (Settings → Sections & packs → Pack library) once it is published. It is worked out from the id, so it never changes.', '');
  if (!shown.length && !shownB.length && opt.base) lines.push('_No pack or bundle files changed in this pull request._', '');
  if (problems.length || all.some(([, p]) => p.errors.length)) {
    lines.push('### Problems', '');
    for (const t of problems) lines.push(`- ${mdText(t)}`);
    for (const [dir, p] of all) if (!opt.base || (dir === 'packs' ? changedPacks : changedBundles).includes(p.id) || p.errors.length) for (const t of p.errors) lines.push(`- **${dir}/${mdText(p.id)}.json:** ${mdText(t)}`);
    lines.push('');
  }
  const warn = all.filter(([dir, p]) => p.warnings.length && (!opt.base || (dir === 'packs' ? changedPacks : changedBundles).includes(p.id)));
  if (warn.length || notes.length) { lines.push('### For the reviewer', ''); for (const [dir, p] of warn) for (const t of p.warnings) lines.push(`- **${dir}/${mdText(p.id)}.json:** ${mdText(t)}`); for (const n of notes) lines.push(`- ${n}`); lines.push(''); }
  if (!opt.base) lines.push(`${plural(lib.packs.length, 'pack')}${lib.bundles.length ? ' and ' + plural(lib.bundles.length, 'bundle') : ''} checked.`, '');
  const md = lines.join('\n');
  const json = { ok: !errorsAll, version: app.version, errors: errorsAll, problems, changed: changedPacks, changedBundles, perfTargets, perfBundles,
    packs: lib.packs.map(p => ({ id: p.id, code: p.row ? p.row.code : '', ok: p.ok && !p.errors.length, errors: p.errors, warnings: p.warnings })),
    bundles: lib.bundles.map(b => ({ id: b.id, code: b.row ? b.row.code : '', ok: b.ok && !b.errors.length, errors: b.errors, warnings: b.warnings })) };
  mkdirSync(resolve(ROOT, opt.report), { recursive: true });
  writeFileSync(join(resolve(ROOT, opt.report), 'validate.md'), md); writeFileSync(join(resolve(ROOT, opt.report), 'validate.json'), JSON.stringify(json, null, 2));
  // the console, plain
  for (const [dir, p] of all) console.log(`${p.errors.length ? '✗' : p.warnings.length ? '!' : '✓'} ${dir === 'bundles' ? 'bundle ' : ''}${p.id}${p.row ? '  ' + p.row.code : ''}`);
  for (const t of problems) console.error('✗ ' + t);
  for (const [dir, p] of all) for (const t of p.errors) console.error(`  ✗ ${dir}/${p.id}.json: ${t}`);
  for (const [dir, p] of all) for (const t of p.warnings) console.log(`  ! ${dir}/${p.id}.json: ${t}`);
  if (process.env.GITHUB_STEP_SUMMARY) { try { writeFileSync(process.env.GITHUB_STEP_SUMMARY, md + '\n', { flag: 'a' }); } catch (e) { /* not on GitHub */ } }
  console.log(errorsAll ? `\n${errorsAll} problem(s).` : `\nAll ${plural(lib.packs.length, 'pack')}${lib.bundles.length ? ' and ' + plural(lib.bundles.length, 'bundle') : ''} are fine.`);
  return json;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) run().then(j => { if (!j.ok) process.exit(1); }).catch(e => { console.error(e.message || e); process.exit(2); });
