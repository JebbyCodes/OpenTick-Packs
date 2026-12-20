#!/usr/bin/env node
// Builds what is published: _site/ holds the website (site/), index.json (one row per pack and bundle, with its code), every pack file (packs/), every bundle file (bundles/)
// and the pages written in Markdown (docs/, legal/, CONTRIBUTING.md, SECURITY.md, CHANGELOG.md) as web pages.
// GitHub Pages serves it, and OpenTick reads index.json, packs/<id>.json and bundles/<id>.json from there. Nothing is published unless every pack and bundle passes the rules.
//   node scripts/build-site.mjs [--out _site]
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, existsSync, readdirSync, copyFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, resolve, dirname, posix, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, loadApp } from './lib/app.mjs';
import { checkLibrary } from './validate.mjs';
import { usageFromEnv } from './lib/usage.mjs';
import { render, escHtml } from './lib/markdown.mjs';
import { readShots } from './lib/shots.mjs';

export const REPO = 'https://github.com/JebbyCodes/OpenTick-Packs';
const DOC_ORDER = ['README', 'getting-started', 'pack-format', 'sections', 'look', 'themes', 'task-fields', 'buttons', 'icons', 'bundles', 'permissions', 'format-4', 'format-5', 'format-6', 'panels', 'drawing', 'screenshots', 'updates', 'publishing', 'service'];
const updated = file => { try { return execFileSync('git', ['log', '-1', '--format=%cs', '--', file], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch (e) { return ''; } };
const byName = (a, b) => (a.name.toLowerCase() < b.name.toLowerCase() ? -1 : a.name.toLowerCase() > b.name.toLowerCase() ? 1 : a.id < b.id ? -1 : 1);

// the index: packs first (the part OpenTick 0.9 reads), then bundles (read from 0.10; older versions do not know the key), then which library version made it
export function buildIndex(packs, today = new Date().toISOString().slice(0, 10), usage = '', bundles = [], library = '', shots = {}) {
  const row = p => { const u = updated(p.row.file); return { ...p.row, ...(u ? { updated: u } : {}), ...(shots[p.row.id] ? { shots: shots[p.row.id] } : {}) }; };
  return { opentick: 'pack-index', format: 1, ...(library ? { library } : {}), updated: today, ...(usage ? { usage, service: usage } : {}), packs: packs.map(row).sort(byName), ...(bundles.length ? { bundles: bundles.map(row).sort(byName) } : {}) }; // usage: where the opt-in usage counts go and are read from; service: the same address under the name the 0.10.1 sign-in, ratings and reports use (apps from before it read `usage`); both absent when there is no service
}

/* ---- the pages written in Markdown ---- */
export function pagesOf(root) {
  const md = dir => (existsSync(join(root, dir)) ? readdirSync(join(root, dir)).filter(f => f.endsWith('.md')).map(f => f.slice(0, -3)).sort() : []);
  const docs = md('docs').sort((a, b) => { const x = DOC_ORDER.indexOf(a), y = DOC_ORDER.indexOf(b); return (x < 0 ? 99 : x) - (y < 0 ? 99 : y) || (a < b ? -1 : 1); }), pages = [];
  for (const f of docs) pages.push({ src: `docs/${f}.md`, out: f === 'README' ? 'docs/index.html' : `docs/${f}.html`, group: 'docs' });
  if (existsSync(join(root, 'CONTRIBUTING.md'))) pages.push({ src: 'CONTRIBUTING.md', out: 'contributing.html', group: 'docs' });
  const LEGAL_ORDER = ['privacy', 'terms', 'accessibility', 'licences', 'report'];
  for (const f of md('legal').sort((a, b) => { const x = LEGAL_ORDER.indexOf(a), y = LEGAL_ORDER.indexOf(b); return (x < 0 ? 99 : x) - (y < 0 ? 99 : y) || (a < b ? -1 : 1); })) pages.push({ src: `legal/${f}.md`, out: `${f}.html`, group: 'about' });
  for (const [src, out] of [['SECURITY.md', 'security.html'], ['CHANGELOG.md', 'changelog.html']]) if (existsSync(join(root, src))) pages.push({ src, out, group: 'about' });
  return pages;
}
const GROUP_TITLE = { docs: 'Making packs', about: 'About this site' };
const fill = (tpl, vars) => tpl.replace(/\{\{(\w+)\}\}/g, (m, k) => (k in vars ? vars[k] : m));
// a link written for GitHub ("sections.md", "../packs/study-planner.json") -> the page of this site, or the file on GitHub
function linkFor(page, pages) {
  const map = new Map(pages.map(p => [p.src, p.out]));
  return href => {
    if (/^([a-z][a-z0-9+.-]*:|#|\/\/)/i.test(href)) return href;
    const [path, hash = ''] = href.split('#'), target = posix.normalize(posix.join(posix.dirname(page.src), path)), out = map.get(target);
    if (out) return (posix.relative(posix.dirname(page.out), out) || posix.basename(out)) + (hash ? '#' + hash : '');
    if (target.startsWith('..')) return href;
    if (!existsSync(join(ROOT, target))) throw new Error(`${page.src}: the link “${href}” goes to ${target}, which does not exist.`); // a broken link is a mistake in the page, not something to publish
    return `${REPO}/${/\.[a-z0-9]+$/i.test(target) ? 'blob' : 'tree'}/main/${target}${hash ? '#' + hash : ''}`;
  };
}
function licenceTable(lib) {
  const rows = [...lib.packs.map(p => ['Pack', p]), ...lib.bundles.map(b => ['Bundle', b])].filter(([, x]) => x.row).sort((a, b) => a[1].row.name.toLowerCase() < b[1].row.name.toLowerCase() ? -1 : 1);
  const cell = s => String(s).replace(/[|\\]/g, c => '\\' + c).replace(/\s+/g, ' ');
  return ['| Name | Kind | Author | Licence | Code |', '|---|---|---|---|---|', ...rows.map(([k, x]) => `| ${cell(x.row.name)} | ${k} | ${cell(x.row.author)} | ${cell(x.row.license)} | \`${x.row.code}\` |`)].join('\n');
}

// shotsDir: the folder scripts/screenshots.mjs made (optional). Its pictures go to <site>/shots and the rows of the index list them.
export async function build(out = join(ROOT, '_site'), usage = usageFromEnv(), shotsDir = process.env.OPENTICK_SHOTS || '') {
  const app = await loadApp(), lib = checkLibrary(ROOT, app), bad = [...lib.problems, ...lib.packs.flatMap(p => p.errors.map(e => `packs/${p.id}.json: ${e}`)), ...lib.bundles.flatMap(b => b.errors.map(e => `bundles/${b.id}.json: ${e}`))];
  if (bad.length) throw new Error('Not publishing: ' + bad.join('\n  '));
  let version = '0.0.0'; try { version = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version; } catch (e) { /* no package.json: unversioned */ }
  const today = new Date().toISOString().slice(0, 10);
  rmSync(out, { recursive: true, force: true }); mkdirSync(join(out, 'packs'), { recursive: true });
  if (existsSync(join(ROOT, 'site'))) cpSync(join(ROOT, 'site'), out, { recursive: true, filter: src => !/(^|[\\/])_[^\\/]*$/.test(src) }); // (files that start with _ are templates, not part of the website)
  for (const p of lib.packs) writeFileSync(join(out, p.row.file), readFileSync(join(ROOT, p.row.file))); // the bytes the hash in the index was made from
  if (lib.bundles.length) { mkdirSync(join(out, 'bundles'), { recursive: true }); for (const b of lib.bundles) writeFileSync(join(out, b.row.file), readFileSync(join(ROOT, b.row.file))); }
  const known = new Set([...lib.packs, ...lib.bundles].map(x => x.row.id)), shots = Object.fromEntries(Object.entries(readShots(shotsDir)).filter(([id]) => known.has(id)));
  for (const [id, looks] of Object.entries(shots)) { mkdirSync(join(out, 'shots', id), { recursive: true }); for (const l of looks) copyFileSync(join(shotsDir, id, l.id + '.jpg'), join(out, 'shots', id, l.id + '.jpg')); }
  const index = buildIndex(lib.packs, today, usage, lib.bundles, version, shots); writeFileSync(join(out, 'index.json'), JSON.stringify(index, null, 2) + '\n'); writeFileSync(join(out, '.nojekyll'), '');

  // the pages: the library's own front page, and every Markdown page in the one template
  const tpl = f => (existsSync(join(ROOT, 'site', f)) ? readFileSync(join(ROOT, 'site', f), 'utf8') : '');
  const pages = pagesOf(ROOT), base = { version: escHtml(version), app: escHtml(app.version), date: today }, shell = root => { const v = { ...base, root, home: root || './' }; return { ...v, header: fill(tpl('_header.html'), v), footer: fill(tpl('_footer.html'), v) }; };
  if (existsSync(join(ROOT, 'site', 'index.html'))) writeFileSync(join(out, 'index.html'), fill(tpl('index.html'), shell('')));
  const rendered = pages.map(p => {
    let text = readFileSync(join(ROOT, p.src), 'utf8').replace(/^<!--licence-table-->$/m, () => licenceTable(lib)).replace(/\{\{(version|app|date)\}\}/g, (m, k) => ({ version, app: app.version, date: today })[k]);
    return { ...p, ...render(text, { linkFn: linkFor(p, pages) }) };
  });
  for (const p of rendered) {
    const root = posix.relative(posix.dirname(p.out), '.') ; const r = root ? root + '/' : '';
    const group = rendered.filter(x => x.group === p.group);
    const nav = `<nav class="toc" aria-label="${GROUP_TITLE[p.group]}"><h2>${GROUP_TITLE[p.group]}</h2><ul>${group.map(x => {
      const here = x === p, href = posix.relative(posix.dirname(p.out), x.out) || posix.basename(x.out), sub = here ? x.headings.filter(h => h.level === 2) : [];
      return `<li><a href="${escHtml(href)}"${here ? ' aria-current="page"' : ''}>${escHtml(x.title || x.src)}</a>${sub.length ? `<ul class="sub">${sub.map(h => `<li><a href="#${escHtml(h.id)}">${escHtml(h.text)}</a></li>`).join('')}</ul>` : ''}</li>`;
    }).join('')}</ul></nav>`;
    const html = fill(tpl('_page.html'), { ...shell(r), title: escHtml(p.title || 'OpenTick Packs'), description: escHtml(p.description || 'The OpenTick pack library.'), wide: ' has-nav', nav, body: `${p.html}\n<p class="doc-foot"><a href="${REPO}/blob/main/${escHtml(p.src)}" rel="noopener">Edit this page on GitHub</a></p>` });
    mkdirSync(join(out, posix.dirname(p.out)), { recursive: true }); writeFileSync(join(out, p.out), html);
  }
  writeFileSync(join(out, '404.html'), fill(tpl('_page.html'), { ...shell(''), title: 'Not found', description: 'That page is not here.', wide: '', nav: '', body: '<h1>That page is not here</h1>\n<p>The link may be old, or the pack may have been taken out of the library. <a href="./">Look through the library</a> or <a href="docs/">read how to make a pack</a>.</p>' }));
  return { index, out, pages: rendered.map(p => p.out) };
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const i = process.argv.indexOf('--out'), k = process.argv.indexOf('--shots'); build(i > 0 ? resolve(process.argv[i + 1]) : undefined, undefined, k > 0 ? resolve(process.argv[k + 1]) : undefined).then(r => console.log(`Built ${r.index.packs.length} pack(s)${r.index.bundles ? ` and ${r.index.bundles.length} bundle(s)` : ''} and ${r.pages.length} page(s) into ${r.out}`)).catch(e => { console.error(e.message || e); process.exit(1); });
}
