#!/usr/bin/env node
// Screenshots of every pack and bundle, taken in a real OpenTick, so a person can see what they are about to add.
//
//   node scripts/screenshots.mjs [--app path/to/index.html] [--out shots] [--packs id,id] [--bundles id,id] [--looks dark,light,glass] [--records 8] [--theme-limit 4] [--check]
//
// What it does, for each pack (and each bundle: all of its packs together):
//   1. starts a fresh OpenTick (nothing saved, nothing allowed onto the internet), adds the pack the way the install screen does (and gives it the permissions it asks for),
//      and fills what it made with a handful of realistic entries (the same filler the performance check uses, scripts/lib/perf-data.mjs);
//   2. shows the page that tells most about it: the page one of its panels sits on, else its first section, else a task opened to show the extra fields it adds,
//      else the task list (for buttons, icon sets and themes);
//   3. takes one picture for each LOOK of the app: Dark, Light and Glass (OpenTick's own themes), and one for each theme the pack brings itself. A pack that is only a
//      theme gets only its own themes (Dark, Light and Glass of the app say nothing about it).
// The pictures are small JPEGs (shots/<id>/<look>.jpg) and shots/manifest.json lists what exists. They are made when the site is built (see .github/workflows/publish.yml)
// and are not kept in the repository. The website shows the picture whose look matches the person's OpenTick (docs/screenshots.md says how the two talk to each other,
// and what is and is not sent).
//
// Nothing here changes a pack or a person's data: the pictures come from a throw-away browser profile. A pack that cannot be photographed (OpenTick refuses it, a page
// error) is listed in the manifest under "skipped" with the reason; with --check that is also a failing exit code.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync, rmSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, openTickDir, openTickVersion } from './lib/app.mjs';
import { launch } from './lib/perf-browser.mjs';
import { pageSeedUserData, pageInstall, pageGenerate } from './lib/perf-data.mjs';
export { readShots, LOOK_ID } from './lib/shots.mjs';

export const SIZE = { width: 960, height: 600, quality: 64 };
// The looks OpenTick itself has. id: the file name and what the website calls it; theme: OpenTick's theme id; name: what a person reads.
export const LOOKS = [{ id: 'dark', theme: 'dark', name: 'Dark' }, { id: 'light', theme: 'light', name: 'Light' }, { id: 'glass', theme: 'glass', name: 'Glass' }];

// ---- what runs inside the app's page (each function is self-contained: Playwright sends its source) ----

// the page to show for the packs that were installed: { page, sel, panels } (panels: the code panels turned on, because a picture of "Turn it on" says nothing)
export function pageChoose(o) {
  const recs = o.packIds.map(id => (typeof pksRec === 'function' ? pksRec(id) : null)).filter(Boolean), secs = S.csections.filter(s => o.packIds.includes(s.packId));
  const out = { page: 'tasks', nav: 'all', sel: null, what: 'tasks', panels: 0 };
  for (const r of recs) for (const p of r.panels || []) { if (typeof pkjIsCode === 'function' && pkjIsCode(p)) { pkjAllow(r.packId, p, true); out.panels++; } }
  let hit = null;
  for (const r of recs) { const p = (r.panels || [])[0]; if (!p) continue; const pl = p.place || {}; if (pl.page) { hit = { page: pl.page }; break; } const s = secs.find(x => x.packId === r.packId && (!pl.section || x.pk === pl.section)) || secs.find(x => x.packId === r.packId); if (s) { hit = { page: s.id }; break; } }
  if (hit) return Object.assign(out, hit, { what: 'panel' });
  if (secs.length) return Object.assign(out, { page: secs[0].id, what: 'section' });
  const t = S.tasks.find(x => !x.deleted && x.pf && Object.keys(x.pf).length) || null;
  if (t) return Object.assign(out, { sel: t.id, what: 'fields' });
  return out;
}

// show it in one look. -> { text: how much readable text the page has, theme: the theme that is really on }
export function pageShow(o) {
  prefSet('theme', o.theme); applyTheme();
  U.page = o.page; if (o.nav) U.nav = o.nav; U.sel = o.sel || null; render(); if (o.sel) renderDetail();
  for (const e of document.querySelectorAll('.toast, #toast')) e.remove();
  const main = document.querySelector('#main');
  return { text: main ? main.innerText.replace(/\s+/g, ' ').trim().length : 0, theme: document.documentElement.dataset.theme || '', nodes: document.querySelectorAll('*').length };
}

// ---- the browser side ----
async function openShot(browser, url) {
  const ctx = await browser.newContext({ viewport: { width: SIZE.width, height: SIZE.height }, deviceScaleFactor: 1, serviceWorkers: 'block', locale: 'en-GB', timezoneId: 'Europe/London', colorScheme: 'dark' }), found = { errors: [], external: [] };
  await ctx.route('**/*', r => { const u = r.request().url(); if (/^(file|data|blob|about):/i.test(u)) return r.continue(); found.external.push(u.slice(0, 120)); return r.abort(); });
  const page = await ctx.newPage();
  page.on('pageerror', e => found.errors.push(String((e && e.message) || e).split('\n')[0]));
  page.on('console', m => { if (m.type() === 'error' && !/net::ERR_(FAILED|BLOCKED|INTERNET)|Blocked call to navigator\.vibrate/.test(m.text())) found.errors.push(m.text().slice(0, 200)); });
  await page.goto(url); await page.waitForSelector('#main', { timeout: 60000 });
  await page.waitForTimeout(500);
  return { ctx, page, found };
}

const bundleMembers = b => { const raw = JSON.parse(readFileSync(b.file, 'utf8')), dir = join(dirname(b.file), '..', 'packs'); return (raw.packs || []).map(p => (typeof p === 'string' ? { id: p } : p)).filter(p => p && p.id).map(p => ({ id: p.id, file: join(dir, p.id + '.json') })).filter(m => existsSync(m.file)); };

// one target -> { id, kind, looks: [{ id, name }] } or { id, kind, skipped: reason }
export async function photograph(browser, url, target, out, { records = 8, themeLimit = 4, looks = LOOKS, log = () => {} } = {}) {
  const dir = join(out, target.id); rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
  const h = await openShot(browser, url), res = { id: target.id, kind: target.kind, looks: [] };
  try {
    const metas = [];
    for (const m of target.members) {
      let text; try { text = readFileSync(m.file, 'utf8'); } catch (e) { return { ...res, skipped: `the file of ${m.id} cannot be read` }; }
      const r = await h.page.evaluate(pageInstall, { text, src: { kind: 'file' } });
      if (r.refused) return { ...res, skipped: `OpenTick refused ${m.id}: ${r.refused}` };
      metas.push(r);
    }
    const packIds = metas.map(m => m.id), sections = metas.reduce((n, m) => n + m.sections.length, 0), ext = metas.reduce((n, m) => n + m.ext.length, 0);
    await h.page.evaluate(pageSeedUserData, { seed: 7, tasks: 14, notes: 4 });
    if (sections + ext) await h.page.evaluate(pageGenerate, { packIds, seed: 7, records, actionRuns: 2, tidy: true });
    const themes = (await h.page.evaluate(() => (S.settings.customThemes || []).map(t => ({ id: t.id, name: t.name })))).slice(0, themeLimit);
    const scene = await h.page.evaluate(pageChoose, { packIds });
    const own = sections || ext || scene.panels || scene.what === 'panel' || metas.some(m => m.buttons || m.icons.length || m.extra.length);
    const set = [...(own || !themes.length ? looks.map(l => ({ ...l, kind: 'app' })) : []), ...themes.map((t, i) => ({ id: 'theme-' + i, theme: t.id, name: t.name, kind: 'pack' }))];
    for (const l of set) {
      const info = await h.page.evaluate(pageShow, { theme: l.theme, page: scene.page, nav: scene.nav, sel: scene.sel });
      await h.page.waitForTimeout(scene.what === 'panel' ? 1100 : 450); // (a panel that runs code needs a moment to start)
      if (info.text < 20) return { ...res, skipped: `the page was empty in the ${l.name} look` };
      await h.page.screenshot({ path: join(dir, l.id + '.jpg'), type: 'jpeg', quality: SIZE.quality });
      res.looks.push({ id: l.id, name: l.name, kind: l.kind });
    }
    const bad = h.found.errors.filter(e => !/favicon/i.test(e)); if (bad.length) res.notes = bad.slice(0, 3);
    res.shows = scene.what;
    return res;
  } catch (e) { return { ...res, skipped: String((e && e.message) || e).split('\n')[0].slice(0, 200) }; }
  finally { await h.ctx.close().catch(() => {}); }
}

export async function shoot({ app, out, packs = [], bundles = [], records = 8, themeLimit = 4, looks = LOOKS, log = () => {} }) {
  const url = pathToFileURL(resolve(app)).href, targets = [...packs.map(p => ({ id: p.id, kind: 'pack', file: p.file, members: [{ id: p.id, file: p.file }] })), ...bundles.map(b => ({ id: b.id, kind: 'bundle', file: b.file, members: bundleMembers(b) }))];
  mkdirSync(out, { recursive: true });
  const browser = await launch(), items = {}, skipped = {};
  try {
    for (const t of targets) {
      log(`  ${t.kind === 'bundle' ? 'bundle ' : ''}${t.id}`);
      let r = await photograph(browser, url, t, out, { records, themeLimit, looks, log });
      if (r.skipped && !/refused|cannot be read/.test(r.skipped)) { log(`    (${r.skipped} — trying once more)`); r = await photograph(browser, url, t, out, { records, themeLimit, looks, log }); }
      if (r.skipped) { skipped[t.id] = r.skipped; rmSync(join(out, t.id), { recursive: true, force: true }); log(`    ! not photographed: ${r.skipped}`); } else items[t.id] = { kind: r.kind, shows: r.shows, looks: r.looks, ...(r.notes ? { notes: r.notes } : {}) };
    }
  } finally { await browser.close().catch(() => {}); }
  const manifest = { opentick: 'pack-shots', format: 1, app: openTickVersion(openTickDir()), width: SIZE.width, height: SIZE.height, items, skipped };
  writeFileSync(join(out, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  return manifest;
}

export async function main(argv = process.argv.slice(2)) {
  const opt = { app: '', out: join(ROOT, 'shots'), packs: null, bundles: null, records: 8, themeLimit: 4, check: false, looks: null };
  for (let i = 0; i < argv.length; i++) { const a = argv[i]; if (a === '--app') opt.app = argv[++i]; else if (a === '--out') opt.out = resolve(argv[++i]); else if (a === '--packs') opt.packs = argv[++i].split(',').filter(Boolean); else if (a === '--bundles') opt.bundles = argv[++i].split(',').filter(Boolean); else if (a === '--records') opt.records = Math.max(1, +argv[++i] || 8); else if (a === '--theme-limit') opt.themeLimit = Math.max(0, Math.min(4, +argv[++i] || 4)); else if (a === '--looks') opt.looks = argv[++i].split(',').filter(Boolean); else if (a === '--check') opt.check = true; else { console.error(`Unknown option ${a}`); return 2; } }
  const ids = d => (existsSync(join(ROOT, d)) ? readdirSync(join(ROOT, d)).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5)).sort() : []);
  let app = opt.app;
  if (!app) { const dir = openTickDir(); app = join(dir, 'dist', 'index.html'); if (!existsSync(app)) { const { spawnSync } = await import('node:child_process'); const b = spawnSync('node', ['build-app.mjs'], { cwd: dir, stdio: 'inherit' }); if (b.status !== 0) { console.error('OpenTick could not be built.'); return 2; } } }
  const pk = opt.packs || (opt.bundles ? [] : ids('packs')), bd = opt.bundles || (opt.packs ? [] : ids('bundles')), looks = opt.looks ? LOOKS.filter(l => opt.looks.includes(l.id)) : LOOKS;
  console.log(`Taking screenshots of ${pk.length} pack(s) and ${bd.length} bundle(s)…`);
  const m = await shoot({ app, out: opt.out, packs: pk.map(id => ({ id, file: join(ROOT, 'packs', id + '.json') })), bundles: bd.map(id => ({ id, file: join(ROOT, 'bundles', id + '.json') })), records: opt.records, themeLimit: opt.themeLimit, looks, log: console.log });
  const n = Object.values(m.items).reduce((s, x) => s + x.looks.length, 0), bad = Object.keys(m.skipped);
  console.log(`${n} picture(s) of ${Object.keys(m.items).length} item(s) in ${opt.out}${bad.length ? `; not photographed: ${bad.map(k => `${k} (${m.skipped[k]})`).join('; ')}` : ''}`);
  return opt.check && bad.length ? 1 : 0;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main().then(c => process.exit(c)).catch(e => { console.error(e && e.stack || e); process.exit(2); });
