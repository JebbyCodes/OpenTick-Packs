#!/usr/bin/env node
// The performance and error check: what does this pack (or bundle) do to a real OpenTick?
//
// In headless Chromium, once as a desktop window and once as a phone-sized screen, with the processor slowed down (default 4x, about a mid-range phone):
//   0. PREFLIGHT  before any pack is judged, the app on its own is checked: it starts, it keeps the data it saves, it makes no errors and no requests to the internet.
//                 If it does not, nothing can be said about any pack, and every pack is reported INCONCLUSIVE instead of failed.
//   1. DATA       the pack is installed (and given the permissions its manifest asks for), then filled the way a person fills it: many entries with values that fit
//                 each field, the person's own tasks and notes, related records linked to entries, the pack's buttons pressed, its extra fields filled in
//                 (scripts/lib/perf-data.mjs). The app is then closed and reopened from what it saved, and must come back with the same data. A pack the app
//                 cannot get back is not measured: what would be measured is not the pack.
//   2. START-UP   the app is started from that saved data and from the same data without the pack, in pairs, taking turns to go first, after the page has settled.
//                 Medians over the pairs, and a limit is only "failed" when most pairs agree (a slow moment on a shared machine is not a heavy pack).
//   3. RUNNING    every section is drawn in each view (list, cards, table), each time until the browser has had a frame to show it; an entry is opened (with its
//                 related records and buttons); every theme is switched on and checked to really change the colours; the quick buttons, the extra fields and the icon
//                 sets are drawn and counted. Several page loads, the order rotated, medians.
//   4. BUGS       any error thrown on the page, any error in the console, any request to the internet, and anything the app had to change while reading the pack,
//                 that does not also happen without the pack, fails it.
// Every result is one of: ok, warn (take a look), fail (the pack is the cause), inconclusive (the check could not tell: the app, the browser or the machine got in
// the way, or the numbers were too unsteady; it says which, and it is not a verdict on the pack). See scripts/lib/perf-browser.mjs for exactly what CPU, memory and
// render time mean, and perf-budget.json for the limits.
//
//   node scripts/perf.mjs [--app path/to/index.html] [--packs id,id | --from report/validate.json | --files a.json,b.json | --all] [--bundles id,id]
//                         [--runs 5] [--throttle 4] [--viewports desktop,mobile] [--records 100] [--minutes 21] [--budget perf-budget.json] [--report report] [--allow-inconclusive]
// --records: entries per section (a pack with several sections shares about 300 between them). --minutes: stop spending time after this long (0 = no limit): the packs
// still to do are measured with fewer runs (never fewer than 2), and the ones the time did not reach are reported as not measured (inconclusive), never as passed.
// --app: a built OpenTick (dist/index.html). Without it the app is built from OPENTICK_DIR first.
// Exit code: 0 all conclusive and none failed · 1 a pack failed · 2 the script itself broke · 3 nothing failed but something is inconclusive (--allow-inconclusive: 0)
import { readFileSync, writeFileSync, mkdirSync, readdirSync, mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, basename, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { ROOT, openTickDir, openTickVersion } from './lib/app.mjs';
import { round, median, quantile, summarize, judge, worstOf, pairOrder, rotate } from './lib/perf-stats.mjs';
import { launch, open, settle, readMetrics, appLogErrors, VIEWPORTS, viewportList } from './lib/perf-browser.mjs';
import { pageSeedUserData, pageInstall, pageGenerate, pageDigest } from './lib/perf-data.mjs';
import { CheckError, classifyError, storageErrors, errorFromLog } from './lib/perf-classify.mjs';

// How much data a pack is filled with: `records` entries in each section, but a pack with several sections shares about TOTAL_RECORDS between them. That is a pack
// in heavy use, not a stress test, and it keeps one pack with six sections from being judged on nine hundred entries.
export const TOTAL_RECORDS = 300;
export const perSection = (records, sections) => (sections ? Math.min(records, Math.max(20, Math.floor(TOTAL_RECORDS / sections))) : records);
const VIEWS = ['list', 'cards', 'table'];

const esc = s => String(s).replace(/[\\`*_{}\[\]<>|#~]/g, c => '\\' + c).replace(/\s+/g, ' ').slice(0, 300);

export function loadBudget(file) {
  const def = { startupCpuMs: { warn: 150, fail: 300 }, heapMB: { warn: 10, fail: 40 }, firstDrawMs: { warn: 400, fail: 900 }, typicalDrawMs: { warn: 350, fail: 500 }, elements: { warn: 4000, fail: 12000 }, entryMs: { warn: 250, fail: 900 }, themeMs: { warn: 120, fail: 400 }, buttonsMs: { warn: 30, fail: 120 }, fieldsMs: { warn: 60, fail: 250 }, iconsMs: { warn: 200, fail: 700 } };
  try { return { ...def, ...JSON.parse(readFileSync(file, 'utf8')) }; } catch (e) { return def; }
}

export const DEFINITIONS = {
  cpu: 'CPU (ms): main-thread busy time of the page (the browser\'s TaskDuration counter: JavaScript, style, layout, painting and garbage collection on the page\'s main thread) from the start of loading until the page has settled, with the processor slowed down by the throttle factor. It is "ms on a slower processor", not this machine\'s CPU time, and it leaves out other threads and processes.',
  startup: 'Start-up cost: CPU (ms) with the pack minus CPU (ms) without it, from pairs of starts measured one right after the other (taking turns to go first, so neither side always goes first). Noise on a shared machine only adds time, so each side is taken as the lower quartile of its runs. A limit is crossed only when that figure is over it and most of the pairs are too.',
  memory: 'Memory (MB): the page\'s JavaScript heap in use after two forced garbage collections (the browser\'s JSHeapUsedSize), with the pack minus without it. Not the whole process: DOM nodes in native memory, images, fonts and GPU memory are not in it.',
  render: 'Render (ms): from calling the app\'s render() until the browser has had a frame in which the result can be shown (JavaScript, style, layout and two animation frames): the time a person waits, not only the time JavaScript ran. What the same two animation frames take when nothing is drawn (about 33 ms, the display\'s rhythm) is taken off, so it is the cost of the drawing.',
  fields: 'Extra fields (ms): the render time of the page with a task open that has values in the pack\'s extra fields, minus the render time of the same page with a task open that has none (the page is drawn again whatever the pack does).',
  theme: 'Switching a theme (ms): the render time of switching to one of the pack\'s themes minus the render time of switching to a built-in theme on the same page. The page is painted again whatever the theme is, so only what the pack\'s theme adds is judged.',
  elements: 'Elements: the number of elements in the page after drawing.',
};

// ---------------------------------------------------------------------------------------------------------------------------------------------------------------
// small helpers
const rowsFor = (samples, key) => samples.map(s => s[key]).filter(Number.isFinite);
const checkOf = (name, unit, limit, perVp) => {
  // perVp: { desktop: judge(...), mobile: judge(...) }  ->  one check: the screen with the worst verdict decides (the highest figure among equals); the others are kept
  const entries = Object.entries(perVp), status = worstOf(entries.map(([, j]) => j.status));
  const top = entries.filter(([, j]) => j.status === status).sort((a, b) => b[1].value - a[1].value)[0];
  const reasons = entries.filter(([, j]) => j.reason).map(([vp, j]) => `${VIEWPORTS[vp] ? VIEWPORTS[vp].label : vp}: ${j.reason}`);
  return { name, value: unit === 'MB' ? round(top[1].value, 1) : round(top[1].value), unit, limit, status, viewport: top[0], ...(reasons.length ? { reason: reasons.join('; ') } : {}),
    perViewport: Object.fromEntries(entries.map(([vp, j]) => [vp, { value: unit === 'MB' ? round(j.value, 1) : round(j.value), status: j.status, runs: j.n, spread: round(j.spread, unit === 'MB' ? 2 : 1) }])) };
};

// ---------------------------------------------------------------------------------------------------------------------------------------------------------------
// saved data: the app, with and without the pack
async function saveSeed(h) { await h.page.evaluate(() => { flush(); }); const seed = await h.page.evaluate(() => [KEY, localStorage.getItem(KEY)]); if (!seed[1]) throw new CheckError('app', 'no-save', 'The app did not save any data to start from.'); return seed; }

// the saved data of the app as it comes, and with the person's own tasks and notes
async function preflight(ctx) {
  const out = { ok: true, issues: [], freshSeed: null, userSeed: null, user: null, baseErrors: new Set() };
  const note = (kind, code, message) => { out.ok = false; out.issues.push({ kind, code, message }); };
  try {
    let h = await open(ctx.browser, ctx.url, { viewport: ctx.vps[0], throttle: 1 });
    try {
      await settle(h, { min: 300 }); out.freshSeed = await saveSeed(h);
      out.user = await h.page.evaluate(pageSeedUserData, { seed: ctx.seed, tasks: ctx.userTasks, notes: ctx.userNotes });
      out.userSeed = await saveSeed(h); out.userDigest = await h.page.evaluate(pageDigest);
      for (const e of h.found.errors) { out.baseErrors.add(e); note('app', 'baseline-error', `OpenTick reports "${esc(e)}" even with no pack installed.`); }
      for (const u of h.found.external) { out.baseErrors.add('The app tried to go online: ' + u); note('app', 'baseline-online', `OpenTick tried to go online (${esc(u)}) even with no pack installed.`); }
    } finally { await h.close(); }
    for (const vp of ctx.vps) {
      h = await open(ctx.browser, ctx.url, { viewport: vp, throttle: 1, seed: out.userSeed });
      try {
        await settle(h, { min: 300 }); const d = await h.page.evaluate(pageDigest);
        if (d.tasks !== out.userDigest.tasks || d.notes !== out.userDigest.notes) note('app', 'baseline-reload', `With no pack installed OpenTick did not get back the data it saved (${out.userDigest.tasks} tasks and ${out.userDigest.notes} notes saved, ${d.tasks} and ${d.notes} found).`);
        for (const e of h.found.errors) { out.baseErrors.add(e); if (!out.issues.some(i => i.message.includes(esc(e)))) note('app', 'baseline-error', `OpenTick reports "${esc(e)}" on the ${VIEWPORTS[vp].label.toLowerCase()} screen with no pack installed.`); }
      } finally { await h.close(); }
    }
  } catch (e) { const c = classifyError(e); note(c.kind, c.code, c.message); }
  return out;
}

// install the pack (or every pack of a bundle) into an app that starts from `start`, optionally fill it with realistic data, and keep what the app saved
async function prepare(ctx, target, start, { populate }) {
  const h = await open(ctx.browser, ctx.url, { viewport: ctx.vps[0], throttle: 1, seed: start });
  try {
    const meta = { members: [], warnings: [], sections: [], themes: [], extra: [], buttons: 0, ext: [], icons: [], panels: [], draw: null, granted: 0 };
    for (const m of target.members) {
      let text; try { text = readFileSync(m.file, 'utf8'); } catch (e) { throw new CheckError('pack', 'missing-file', `${target.kind === 'bundle' ? 'The bundle lists' : 'The check could not run this pack:'} ${m.id}, but its file ${basename(m.file)} cannot be read.`); }
      const r = await h.page.evaluate(pageInstall, { text, src: { kind: 'file' } });
      if (r.refused) throw new CheckError('pack', 'refused', `The check could not run this pack: OpenTick refused the file${target.kind === 'bundle' ? ` of ${m.id}` : ''}: ${r.refused}`);
      meta.members.push({ id: r.id, name: r.name }); meta.warnings.push(...r.warnings); meta.sections.push(...r.sections); meta.themes.push(...r.themes.filter(t => !meta.themes.some(x => x.id === t.id))); meta.extra.push(...r.extra);
      meta.buttons += r.buttons; meta.ext.push(...r.ext); meta.icons.push(...r.icons); meta.granted += r.granted.length;
      meta.panels.push(...r.panels); if (!meta.draw && r.draw) meta.draw = r.draw;
    }
    let gen = null;
    if (populate && meta.sections.length + meta.ext.length) gen = await h.page.evaluate(pageGenerate, { packIds: meta.members.map(x => x.id), seed: ctx.seed, records: perSection(ctx.records, meta.sections.length), actionRuns: 12 });
    const seed = await saveSeed(h), digest = await h.page.evaluate(pageDigest);
    return { meta, gen, seed, digest, errors: h.found.errors.slice(), external: h.found.external.slice() };
  } finally { await h.close(); }
}

// Reopen the app from what it saved: does it come back with the same data? A pack the app cannot get back is not measured (what would be measured is the sample data
// the app falls back to), and WHY it cannot is worked out from the app's own log. -> { ok, problems: [string] } or throws a CheckError
async function verifyReload(ctx, prep, label) {
  const h = await open(ctx.browser, ctx.url, { viewport: ctx.vps[0], throttle: 1, seed: prep.seed });
  try {
    await settle(h, { min: 300 }); const d = await h.page.evaluate(pageDigest), want = prep.digest, log = await appLogErrors(h.page), st = storageErrors(log);
    const lostPack = want.packs.filter(p => !d.packs.includes(p)), lostSections = want.sections.filter(s => !d.sections.includes(s));
    if (lostPack.length === want.packs.length && want.packs.length && lostSections.length === want.sections.length) {
      const why = st.map(errorFromLog).find(Boolean) || errorFromLog(st[0] || '') || (st[0] || 'no reason was logged');
      throw new CheckError('app', 'reload-lost', `OpenTick could not read back the data it had just saved (${label}): the pack and its ${want.sections.length ? plural(want.sections.length, 'section') : 'data'} are missing after reopening, and the app started from its sample data instead. The app's own log says: ${esc(why)}`, why);
    }
    const diff = ['entries', 'tasks', 'notes', 'links', 'pf'].filter(k => d[k] !== want[k]).map(k => `${k} ${want[k]} → ${d[k]}`);
    if (lostPack.length || lostSections.length) diff.unshift(`${lostPack.length + lostSections.length} of the pack records and sections`);
    return { ok: !diff.length, problems: diff, errors: h.found.errors.slice(), external: h.found.external.slice() };
  } finally { await h.close(); }
}
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

// ---------------------------------------------------------------------------------------------------------------------------------------------------------------
// start-up: pairs of (without the pack, with the pack), taking turns to go first
async function startupPairs(ctx, vp, baseSeed, packSeed, pairs, offset) {
  const base = [], pack = [];
  for (let i = 0; i < pairs; i++) for (const arm of pairOrder(i, offset)) {
    const h = await open(ctx.browser, ctx.url, { viewport: vp, throttle: ctx.throttle, seed: arm === 'base' ? baseSeed : packSeed });
    try { const st = await settle(h), m = await readMetrics(h); (arm === 'base' ? base : pack).push({ ...m, settled: st.settled, waitedMs: st.waitedMs, errors: h.found.errors.slice(), external: h.found.external.slice() }); }
    finally { await h.close(); }
  }
  return { base, pack };
}
const pairDeltas = (s, key) => s.pack.map((p, i) => (s.base[i] ? p[key] - s.base[i][key] : NaN)).filter(Number.isFinite);
// The start-up difference: the lower quartile of the runs with the pack minus the lower quartile of the runs without it. Noise on a shared machine only ever ADDS time, so
// the lower part of several runs of the same thing is steadier than the median (measured: starting the very same app against itself, 30 pairs, the median of the pairs
// was off by about 100 ms and the lower quartile by about 70 ms). Each side has the same number of runs, half of them first and half second in their pair.
const lowQ = (s, key) => quantile(s.pack.map(x => x[key]).filter(Number.isFinite), 0.25) - quantile(s.base.map(x => x[key]).filter(Number.isFinite), 0.25);
const startupJudge = (s, key, limit) => judge(pairDeltas(s, key), limit, { floorAtZero: true, estimate: lowQ(s, key) });
const iqr = list => { const v = list.filter(Number.isFinite); return v.length > 2 ? quantile(v, 0.75) - quantile(v, 0.25) : NaN; };

async function startupFor(ctx, vp, baseSeed, packSeed, pairs, offset, budget) {
  let s = await startupPairs(ctx, vp, baseSeed, packSeed, pairs, offset);
  let cpu = startupJudge(s, 'cpuMs', budget.startupCpuMs), extra = false;
  // over the limit (or unsteady): measure more pairs and judge all of them together (not "keep the better of two", which would flatter the pack)
  if (cpu.status === 'fail' || cpu.status === 'inconclusive') { const n = Math.max(2, Math.ceil(pairs / 2)), more = await startupPairs(ctx, vp, baseSeed, packSeed, n, offset + pairs); s = { base: [...s.base, ...more.base], pack: [...s.pack, ...more.pack] }; cpu = judge(pairDeltas(s, 'cpuMs'), budget.startupCpuMs, { floorAtZero: true }); extra = true; }
  const heap = startupJudge(s, 'heapMB', budget.heapMB);
  return { samples: s, cpu, heap, extraPairs: extra, unsettled: [...s.base, ...s.pack].filter(x => !x.settled).length };
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------------------
// running: one page load, every thing the pack adds drawn once (five times for the sections), each until the browser has had a frame for it
async function runningLoad(ctx, vp, prep, meta, load, focus) {
  const h = await open(ctx.browser, ctx.url, { viewport: vp, throttle: ctx.throttle, seed: prep.seed });
  const res = { draws: [], opens: [], themes: [], buttons: null, fields: null, icons: [], errors: [], external: [], problems: [] };
  try {
    await settle(h); res.floorMs = await h.page.evaluate(() => window.__perf.calibrate());
    // The first page load of a screen size draws every section in every view. The later loads draw again only the slowest few (the ones the limits are decided on),
    // so a pack with many sections does not take minutes; the order is rotated from load to load, so no draw is always the first, which pays for warming up the page.
    const combos = focus ? rotate(focus.draws, load) : rotate(meta.sections, load).flatMap(id => rotate(VIEWS, load).map(view => [id, view]));
    for (const [id, view] of combos) {
      const d = await h.page.evaluate(async ([id, view]) => {
        const s = xsById(id); if (!s) return { missing: true };
        s.view = view; U.page = id; U.sel = null; const t = [];
        for (let i = 0; i < 3; i++) t.push(await window.__perf.render(() => render())); // the first draw, then two more
        const mid = k => { const v = t.slice(1).map(x => x[k]).sort((a, b) => a - b); return (v[Math.floor((v.length - 1) / 2)] + v[Math.ceil((v.length - 1) / 2)]) / 2; };
        return { id, name: s.name, view, first: t[0].renderMs, typical: mid('renderMs'), script: mid('scriptMs'), layout: mid('layoutMs'), nodes: document.getElementsByTagName('*').length, text: (document.getElementById('main').innerText || '').trim().length, entries: xsEntries(s).length };
      }, [id, view]);
      if (d.missing) throw new CheckError('app', 'section-missing', `A section the pack installed (${id}) was no longer in the app's data when it was about to be drawn, although the app had read it back correctly a moment before.`);
      res.draws.push(d); if (!d.text) res.problems.push(`The section “${d.name}” draws nothing in the ${view} view.`);
    }
    // an entry opened the way a person opens it: the form, with its related records and buttons
    for (const id of (focus ? focus.opens : meta.sections)) {
      const o = await h.page.evaluate(async id => {
        const s = xsById(id); if (!s) return { missing: true }; const es = xsEntries(s); if (!es.length) return null;
        const e = es.slice().sort((a, b) => (b.links || []).length - (a.links || []).length)[0], t = await window.__perf.render(() => xsEditEntry(s, e));
        const m = document.getElementById('modal'), r = { id, name: s.name, ms: t.renderMs, nodes: m ? m.getElementsByTagName('*').length : 0, links: (e.links || []).length, related: m ? m.querySelectorAll('.pkp-rl').length : 0, actions: m ? m.querySelectorAll('[data-pkpa]').length : 0 };
        closeModal(); return r;
      }, id);
      if (o && o.missing) throw new CheckError('app', 'section-missing', `A section the pack installed (${id}) was no longer in the app's data when it was about to be opened.`);
      if (o) res.opens.push(o);
    }
    if (meta.sections.length && !focus) await h.page.evaluate(async () => { for (const [p, n] of [['tasks', 'today'], ['notes'], ['calendar'], ['tasks', 'all']]) { U.page = p; if (n) U.nav = n; await window.__perf.render(() => render()); } }); // the rest of the app still works with the section there
    // what switching to ANY theme costs on this page (it is painted again whatever the theme is): three built-in themes first; a pack's theme is judged on what it costs beyond that
    const control = meta.themes.length ? await h.page.evaluate(async () => { const keep = S.settings.theme, t = []; for (const id of ['light', 'dark', 'nord']) t.push((await window.__perf.render(() => { S.settings.theme = id; applyTheme(); render(); })).renderMs); S.settings.theme = keep; applyTheme(); t.sort((a, b) => a - b); return t[1]; }) : 0;
    for (const t of meta.themes) {
      const d = await h.page.evaluate(async id => { const x = await window.__perf.render(() => { S.settings.theme = id; applyTheme(); render(); }); return { ms: x.renderMs, bg: getComputedStyle(document.documentElement).getPropertyValue('--bg').trim().toLowerCase() }; }, t.id);
      const want = (/--bg\s*:\s*([^;]+)/.exec(t.css) || [])[1];
      res.themes.push({ name: t.name, ms: Math.max(0, d.ms - control), switchMs: d.ms, builtInMs: control, applied: !want || d.bg === want.trim().toLowerCase(), want: want ? want.trim() : '', got: d.bg });
    }
    if (meta.buttons) res.buttons = await h.page.evaluate(async () => { U.page = 'tasks'; const t = []; for (let i = 0; i < 5; i++) t.push((await window.__perf.render(() => { QB.sig = ''; qbPaint(); })).renderMs); t.sort((a, b) => a - b); return { ms: t[2], shown: qbItems().filter(i => i.owner).length, dom: document.querySelectorAll('#qb > *').length }; });
    if (meta.ext.length) res.fields = await h.page.evaluate(async () => {
      let t = S.tasks.find(x => !x.deleted && x.pf) || S.tasks.find(x => !x.deleted) || null; if (!t) { t = newTask({ title: 'A task to try the fields on' }); S.tasks.push(t); }
      const n = typeof newNote === 'function' ? S.notes.find(x => x.pf) || newNote({ title: 'A note to try the fields on' }) : null;
      // the page is drawn again with the task open whatever the pack does, so the fields are judged on what they add: the same page with a task that has no extra values open, and then one that has
      const c = S.tasks.find(x => !x.deleted && !x.pf && x !== t), at = id => (U.page = 'tasks', U.sel = id, window.__perf.render(() => render())), a = [], k = [];
      for (let i = 0; i < 3; i++) { if (c) k.push((await at(c.id)).renderMs); a.push((await at(t.id)).renderMs); }
      const mid = v => v.slice().sort((x, y) => x - y)[Math.floor((v.length - 1) / 2)], control = c ? mid(k) : 0, ms = [Math.max(0, mid(a) - control)];
      const b = performance.now(), nh = n ? pkxDetail('notes', n) : '', nms = performance.now() - b;
      return { ms: ms[0], withMs: mid(a), controlMs: control, tasks: pkxActive('tasks').length, notes: pkxActive('notes').length, panel: document.querySelectorAll('[data-pkk="tasks"]').length, nmarkup: (nh.match(/data-pkk="notes"/g) || []).length, nms, filled: S.tasks.filter(x => x.pf).length + S.notes.filter(x => x.pf).length };
    });
    for (const set of meta.icons) {
      const d = await h.page.evaluate(async set => {
        const before = set.replace.map(k => ic(k, 16)); const x = await window.__perf.render(() => { S.settings.iconSet = set.id; icoSync(true); render(); });
        return { ms: x.renderMs, changed: set.replace.filter((k, i) => ic(k, 16) !== before[i]).length, added: set.add.filter(k => IC[k]).length, svgs: document.querySelectorAll('svg').length };
      }, set);
      res.icons.push({ name: set.name, replace: set.replace.length, add: set.add.length, ...d });
    }
    res.errors = h.found.errors.slice(); res.external = h.found.external.slice();
    return res;
  } finally { await h.close(); }
}

// the draws and the entries the later page loads repeat: the slowest three draws and the two slowest entries to open
const slowest = g => ({ draws: g.draws.slice().sort((a, b) => b.typical - a.typical).slice(0, 3).map(d => [d.id, d.view]), opens: g.opens.slice().sort((a, b) => b.ms - a.ms).slice(0, 2).map(o => o.id) });

// the several page loads of one screen size -> one summary (medians; the first of the five draws is the "first draw")
function summariseRunning(loads) {
  const med = (list, f) => median(list.map(f)), first = loads[0], out = { draws: [], opens: [], themes: [], icons: [], buttons: null, fields: null };
  first.draws.forEach(d => { const same = loads.map(l => l.draws.find(x => x.id === d.id && x.view === d.view)).filter(Boolean); out.draws.push({ section: d.name, view: d.view, firstSamples: same.map(x => x.first), typicalSamples: same.map(x => x.typical), scriptMs: round(med(same, x => x.script), 1), layoutMs: round(med(same, x => x.layout), 1), elements: Math.max(...same.map(x => x.nodes)), entries: d.entries }); });
  // one figure per page load = the slowest thing in that load; these figures (one per load) are what the limits are judged on
  const worst = f => loads.map(l => Math.max(0, ...f(l).filter(Number.isFinite)));
  out.perLoad = { first: worst(l => l.draws.map(d => d.first)), typical: worst(l => l.draws.map(d => d.typical)), elements: worst(l => l.draws.map(d => d.nodes)), open: worst(l => l.opens.map(o => o.ms)), theme: worst(l => l.themes.map(t => t.ms)), icon: worst(l => l.icons.map(s => s.ms)) };
  for (const o of first.opens) { const same = loads.map(l => l.opens.find(x => x.id === o.id)).filter(Boolean); out.opens.push({ section: o.name, samples: same.map(x => x.ms), elements: Math.max(...same.map(x => x.nodes)), links: o.links, related: o.related, actions: o.actions }); }
  for (const t of first.themes) { const same = loads.map(l => l.themes.find(x => x.name === t.name)).filter(Boolean); out.themes.push({ name: t.name, samples: same.map(x => x.ms), switchMs: median(same.map(x => x.switchMs)), builtInMs: median(same.map(x => x.builtInMs)), applied: same.every(x => x.applied), want: t.want, got: t.got }); }
  for (const s of first.icons) { const same = loads.map(l => l.icons.find(x => x.name === s.name)).filter(Boolean); out.icons.push({ ...s, samples: same.map(x => x.ms), ms: undefined }); }
  if (first.buttons) out.buttons = { samples: loads.map(l => l.buttons && l.buttons.ms).filter(Number.isFinite), shown: first.buttons.shown, dom: first.buttons.dom };
  if (first.fields) out.fields = { samples: loads.map(l => l.fields && Math.max(l.fields.ms, l.fields.nms)).filter(Number.isFinite), tasks: first.fields.tasks, notes: first.fields.notes, panel: first.fields.panel, nmarkup: first.fields.nmarkup, filled: first.fields.filled };
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------------------
async function checkTarget(ctx, target, index, pre) {
  const r = { id: target.id, kind: target.kind, file: target.file, status: 'ok', errors: [], notes: [], inconclusive: [], checks: [], draws: [], themes: [], viewports: {}, seconds: {}, ...(target.kind === 'bundle' ? { members: target.members.map(m => m.id) } : {}) };
  const t0 = Date.now(); let tick = t0, phase = ''; const lap = next => { const now = Date.now(); if (phase) r.seconds[phase] = round((now - tick) / 1000, 1); tick = now; phase = next; };
  const budget = ctx.budget, vps = rotate(ctx.vps, index), fail = (kind, code, message) => { if (kind === 'pack') r.errors.push(message); else r.inconclusive.push({ kind, code, message }); };
  try {
    if (!pre.ok) { for (const i of pre.issues) r.inconclusive.push(i); return finish(r); }
    // ---- the data: as shipped, and as a person would have it
    lap('install');
    const shipped = await prepare(ctx, target, pre.freshSeed, { populate: false }), full = await prepare(ctx, target, pre.userSeed, { populate: true }), meta = full.meta;
    for (const w of shipped.meta.warnings) r.errors.push('OpenTick had to change the pack while reading it: ' + w);
    for (const e of [...shipped.errors, ...full.errors]) if (!pre.baseErrors.has(e)) r.errors.push('While installing: ' + e);
    for (const u of [...shipped.external, ...full.external]) r.errors.push('The app tried to go online while installing: ' + u);
    if (!meta.sections.length && !meta.themes.length && !meta.extra.length && !meta.buttons && !meta.ext.length && !meta.icons.length && !meta.panels.length && !meta.draw) r.errors.push('Nothing was added by installing it.');
    r.data = full.gen ? { entriesPerSection: perSection(ctx.records, meta.sections.length), sections: full.gen.sections, tasks: full.gen.made.tasks, notes: full.gen.made.notes, links: full.gen.links, actions: full.gen.actions.map(a => ({ section: a.section, action: a.action, op: a.op, tried: a.tried, ok: a.ok, refused: a.refused, failed: a.failed, ms: a.ms })), extraFieldValues: full.gen.extFilled, referencesFilled: full.gen.refsFilled, fieldRuleProblems: full.gen.problems } : { entriesPerSection: 0, note: 'The pack has no sections or extra fields to fill.' };
    if (full.gen) {
      for (const a of full.gen.actions) if (a.failed) r.errors.push(`The button “${a.action}” in “${a.section}” did not work on ${a.failed} of ${a.tried} entries: ${a.why.join(' / ')}`);
      for (const a of full.gen.actions) if (a.refused) r.notes.push(`The button “${a.action}” in “${a.section}” was refused by the permission system on ${a.refused} of ${a.tried} entries (it only covers records the pack made); that is the permissions working, not a fault.`);
      if (full.gen.problems) r.notes.push(`${full.gen.problems} generated entries break a field's own rule; the numbers below are for slightly invalid data.`);
      for (const s of full.gen.refsSkipped) r.notes.push('Not filled: ' + s);
    }
    // ---- does the app get back what it saved?
    lap('reload');
    for (const [label, p] of [['as shipped', shipped], ['filled with realistic data', full]]) {
      const v = await verifyReload(ctx, p, label);
      // Not everything came back the same. Whether that is the data the check made, the way OpenTick reads it back, or the pack, nothing here says, so the pack is not
      // failed for it; the numbers are still measured (they are measured on what was saved).
      if (!v.ok) r.inconclusive.push({ kind: 'unknown', code: 'reload-differs', message: `After saving and reopening the app (${label}) not everything came back the same: ${v.problems.join(', ')}. The check cannot tell whether the data it made, the way OpenTick reads it back or the pack is the cause, so the pack is not judged on this.` });
      for (const e of v.errors) if (!pre.baseErrors.has(e)) r.errors.push('While reopening: ' + e);
    }
    // ---- start-up, on each screen size
    lap('startup');
    const pairs = Math.max(1, ctx.runs), shippedPairs = Math.max(1, Math.floor(ctx.runs / 3)), cpu = {}, heap = {}, startup = { viewports: {} }, baseAll = [];
    for (const vp of vps) {
      // the first screen size gets every pair; the other gets fewer (the work at start-up is the same, only the layout differs). The pack as shipped (its own sample
      // data) is measured once on the first screen size, for comparison with how this check used to measure.
      const first = vp === ctx.vps[0], full2 = await startupFor(ctx, vp, pre.userSeed, full.seed, first ? pairs : Math.max(Math.min(3, pairs), Math.ceil(pairs / 2)), index, budget);
      const ship = first ? await startupPairs(ctx, vp, pre.freshSeed, shipped.seed, shippedPairs, index + 1) : { base: [], pack: [] };
      cpu[vp] = full2.cpu; heap[vp] = full2.heap; baseAll.push(...full2.samples.base);
      const baseRuns = [...full2.samples.base, ...ship.base], packRuns = [...full2.samples.pack, ...ship.pack], all = [...baseRuns, ...packRuns];
      // an error the app makes WITHOUT the pack is the app's, and says nothing about the pack; only what the pack's starts add is the pack's
      const baseErr = new Set(baseRuns.flatMap(q => q.errors).filter(e => !pre.baseErrors.has(e)));
      for (const e of baseErr) r.inconclusive.push({ kind: 'app', code: 'baseline-error', message: `OpenTick reports "${esc(e)}" even without the pack.` });
      for (const q of packRuns) { for (const e of q.errors) if (!pre.baseErrors.has(e) && !baseErr.has(e)) r.errors.push('While starting: ' + e); for (const u of q.external) r.errors.push('The app tried to go online while starting: ' + u); }
      if (full2.unsettled) r.notes.push(`${VIEWPORTS[vp].label}: ${full2.unsettled} of ${all.length} starts never went quiet within the time allowed, so their CPU figure includes work that was still going on.`);
      if (full2.extraPairs) r.notes.push(`${VIEWPORTS[vp].label}: start-up was over the limit or unsteady, so more pairs were measured and all of them are used.`);
      startup.viewports[vp] = { pairs: full2.cpu.n, cpuDeltaMs: round(full2.cpu.raw, 1), cpuDeltaSpreadMs: round(full2.cpu.spread, 1), baseIqrMs: round(iqr(rowsFor(full2.samples.base, 'cpuMs'))), baseCpuMs: round(median(rowsFor(full2.samples.base, 'cpuMs'))), packCpuMs: round(median(rowsFor(full2.samples.pack, 'cpuMs'))), heapDeltaMB: round(full2.heap.raw, 2), baseHeapMB: round(median(rowsFor(full2.samples.base, 'heapMB')), 1), longTaskMs: round(median(rowsFor(full2.samples.pack, 'longMs'))), settleMs: round(median(rowsFor(full2.samples.pack, 'waitedMs'))),
        ...(ship.pack.length ? { shipped: { pairs: ship.pack.length, cpuDeltaMs: round(lowQ(ship, 'cpuMs'), 1), heapDeltaMB: round(lowQ(ship, 'heapMB'), 2) } } : {}) };
    }
    const worstVp = Object.keys(cpu).sort((a, b) => cpu[b].raw - cpu[a].raw)[0];
    r.startup = { cpuDeltaMs: round(Math.max(...Object.values(cpu).map(x => x.raw)), 1), baseCpuMs: startup.viewports[worstVp].baseCpuMs, packCpuMs: startup.viewports[worstVp].packCpuMs, heapDeltaMB: round(Math.max(...Object.values(heap).map(x => x.raw)), 2), baseHeapMB: startup.viewports[worstVp].baseHeapMB, longTaskMs: Math.max(...Object.values(startup.viewports).map(x => x.longTaskMs)), viewports: startup.viewports };
    r.checks.push(checkOf('Start-up cost', 'ms', budget.startupCpuMs, cpu), checkOf('Memory', 'MB', budget.heapMB, heap));
    r.baseline = { cpuMs: median(rowsFor(baseAll, 'cpuMs')), heapMB: median(rowsFor(baseAll, 'heapMB')), nodes: median(rowsFor(baseAll, 'nodes')), cpuMin: Math.min(...rowsFor(baseAll, 'cpuMs'), Infinity) };
    // ---- running, on each screen size
    lap('running');
    const loads = Math.max(1, Math.min(3, ctx.runs)), run = {};
    for (const vp of vps) {
      const got = []; let focus = null;
      for (let i = 0; i < loads; i++) { const g = await runningLoad(ctx, vp, full, meta, i + index, focus); got.push(g); if (!focus) focus = slowest(g); }
      for (const g of got) { for (const e of g.errors) if (!pre.baseErrors.has(e)) r.errors.push('While running: ' + e); for (const u of g.external) r.errors.push('The app tried to go online: ' + u); for (const p of g.problems) r.errors.push(p); }
      run[vp] = summariseRunning(got);
    }
    lap(''); aggregateRunning(r, run, budget, meta);
  } catch (e) {
    const c = classifyError(e); fail(c.kind, c.code, c.message);
    if (c.kind === 'infra') throw e; // the caller may try once more with a new browser
  }
  return finish(r);
}

function aggregateRunning(r, run, budget, meta) {
  const vps = Object.keys(run), perVp = (pick, b, opts) => Object.fromEntries(vps.map(vp => [vp, judge(pick(run[vp]), b, opts)]));
  for (const vp of vps) r.viewports[vp] = { label: VIEWPORTS[vp].label, draws: run[vp].draws.map(d => ({ section: d.section, view: d.view, firstMs: round(median(d.firstSamples)), typicalMs: round(median(d.typicalSamples)), scriptMs: d.scriptMs, layoutMs: d.layoutMs, elements: d.elements, entries: d.entries })), opens: run[vp].opens.map(o => ({ section: o.section, ms: round(median(o.samples)), elements: o.elements, links: o.links, related: o.related, actions: o.actions })), startup: r.startup.viewports[vp] };
  // r.draws: one row per section and view; the worst screen's figures (and which screen it was)
  const first = run[vps[0]].draws;
  first.forEach(d => {
    const rows = vps.map(vp => ({ vp, d: run[vp].draws.find(x => x.section === d.section && x.view === d.view) })).filter(x => x.d), w = rows.sort((a, b) => median(b.d.firstSamples) - median(a.d.firstSamples))[0];
    r.draws.push({ section: d.section, view: d.view, firstMs: round(median(w.d.firstSamples)), typicalMs: round(Math.max(...rows.map(x => median(x.d.typicalSamples)))), elements: Math.max(...rows.map(x => x.d.elements)), entries: d.entries, viewport: w.vp });
  });
  if (first.length) {
    r.checks.push(checkOf('First draw of a section', 'ms', budget.firstDrawMs, perVp(x => x.perLoad.first, budget.firstDrawMs)));
    r.checks.push(checkOf('Typical redraw', 'ms', budget.typicalDrawMs, perVp(x => x.perLoad.typical, budget.typicalDrawMs)));
    r.checks.push(checkOf('Elements on screen', '', budget.elements, perVp(x => x.perLoad.elements, budget.elements)));
    if (vps.some(vp => run[vp].opens.length)) r.checks.push(checkOf('Opening an entry', 'ms', budget.entryMs, perVp(x => x.perLoad.open, budget.entryMs)));
  }
  if (meta.themes.length) {
    const names = run[vps[0]].themes.map(t => t.name);
    for (const t of names) { const bad = vps.filter(vp => !run[vp].themes.find(x => x.name === t).applied); if (bad.length) { const x = run[bad[0]].themes.find(y => y.name === t); r.errors.push(`The theme “${t}” was switched on but the background is ${x.got || 'not set'}, not ${x.want}.`); } }
    r.themes = names.map(name => ({ name, ms: round(Math.max(...vps.map(vp => median(run[vp].themes.find(x => x.name === name).samples)))), switchMs: round(Math.max(...vps.map(vp => run[vp].themes.find(x => x.name === name).switchMs))), builtInMs: round(Math.max(...vps.map(vp => run[vp].themes.find(x => x.name === name).builtInMs))), applied: vps.every(vp => run[vp].themes.find(x => x.name === name).applied) }));
    r.checks.push(checkOf('Switching a theme', 'ms', budget.themeMs, perVp(x => x.perLoad.theme, budget.themeMs)));
  }
  if (meta.buttons) {
    const b = run[vps[0]].buttons; r.buttons = { ms: round(Math.max(...vps.map(vp => median(run[vp].buttons.samples)))), shown: b.shown };
    if (b.shown < meta.buttons) r.errors.push(`Only ${b.shown} of the ${meta.buttons} quick buttons are shown once the permission is given.`); else if (b.dom < b.shown) r.errors.push('The quick buttons were counted but not drawn.');
    r.checks.push(checkOf('Quick buttons', 'ms', budget.buttonsMs, perVp(x => x.buttons.samples, budget.buttonsMs)));
  }
  if (meta.ext.length) {
    const f = run[vps[0]].fields, wantT = meta.ext.filter(x => x.target === 'tasks').length, wantN = meta.ext.filter(x => x.target === 'notes').length;
    r.fields = { ms: round(Math.max(...vps.map(vp => median(run[vp].fields.samples)))), tasks: f.panel, notes: f.nmarkup, filled: f.filled };
    if (f.tasks < wantT || f.notes < wantN) r.errors.push('The extra fields are not active once the permission is given.');
    else if (wantT && f.panel < wantT) r.errors.push('The extra fields do not appear in the task panel.');
    else if (wantN && f.nmarkup < wantN) r.errors.push('The extra fields do not appear in a note\'s details.');
    r.checks.push(checkOf('Extra fields', 'ms', budget.fieldsMs, perVp(x => x.fields.samples, budget.fieldsMs)));
  }
  if (meta.icons.length) {
    r.iconSets = run[vps[0]].icons.map(s => ({ name: s.name, ms: round(Math.max(...vps.map(vp => median(run[vp].icons.find(x => x.name === s.name).samples)))), replaced: s.changed, added: s.added }));
    for (const s of run[vps[0]].icons) { if (s.replace && !s.changed) r.errors.push(`The icon set “${s.name}” is switched on but none of the icons it replaces looks different.`); if (s.added < s.add) r.errors.push(`The icon set “${s.name}” adds ${s.add} icons but only ${s.added} can be used.`); if (!s.svgs) r.errors.push('No icon was drawn once the icon set was on.'); }
    r.checks.push(checkOf('Switching an icon set', 'ms', budget.iconsMs, perVp(x => x.perLoad.icon, budget.iconsMs)));
  }
}

// the verdict of one target: a proven failure beats "could not tell", which beats a warning
function finish(r) {
  r.errors = [...new Set(r.errors)].slice(0, 12);
  const seen = new Set(); r.inconclusive = r.inconclusive.filter(i => { const k = i.code + '|' + i.message; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 8);
  for (const c of r.checks) if (c.status === 'inconclusive' && c.reason) r.inconclusive.push({ kind: 'infra', code: 'noisy', message: `${c.name}: ${c.reason}.` });
  r.status = worstOf(r.errors.length ? 'fail' : 'ok', r.checks.map(c => c.status === 'inconclusive' ? 'inconclusive' : c.status), r.inconclusive.length ? 'inconclusive' : 'ok');
  return r;
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------------------
// timeLimitMin: the whole check is meant to fit in a CI job (30 minutes, with the set-up before it). When the targets still to do could not be measured in the time that
// is left, they are measured with fewer runs (never fewer than 2), and said so; when the time is used up, the rest are reported as not measured (inconclusive).
export async function measure({ app, packs = [], bundles = [], runs = 5, throttle = 4, budget = loadBudget(join(ROOT, 'perf-budget.json')), viewports = null, records = 100, userTasks = 250, userNotes = 80, seed = 1, timeLimitMin = 21, log = () => {} }) {
  const url = pathToFileURL(resolve(app)).href, vps = viewportList(viewports), results = [], ctx = { url, runs, throttle, budget, vps, records, userTasks, userNotes, seed, browser: null };
  const targets = [...packs.map(p => ({ id: p.id, kind: 'pack', file: p.file, members: [{ id: p.id, file: p.file }] })), ...bundles.map(b => bundleTarget(b))];
  ctx.browser = await launch();
  try {
    log('  checking the app on its own first…'); const pre = await preflight(ctx);
    if (!pre.ok) log('  ! the app is not in a state to judge any pack: ' + pre.issues.map(i => i.message).join(' | '));
    let index = 0; const started = Date.now(), limit = timeLimitMin * 60000;
    for (const t of targets) {
      log(`  ${t.kind === 'bundle' ? 'bundle ' : ''}${t.id}`);
      let r, here = runs;
      if (limit > 0 && index > 0) {
        const elapsed = Date.now() - started, left = targets.length - index;
        // the cost of one more target: what the ones done cost, blended with a guess for the first few (one heavy pack first must not make the rest look as heavy)
        const each = (elapsed + 3 * 45000 * (runs / 5)) / (index + 3);
        if (elapsed >= limit) { r = finish({ id: t.id, kind: t.kind, file: t.file, errors: [], notes: [], inconclusive: [{ kind: 'infra', code: 'time-limit', message: `Not measured: the time limit of ${timeLimitMin} minutes for the whole check was used up before this pack's turn.` }], checks: [], draws: [], themes: [], viewports: {} }); results.push(r); index++; log('    (not measured: out of time)'); continue; }
        if (elapsed + each * left > limit) { here = Math.min(runs, Math.max(2, Math.floor(runs * (limit - elapsed) / (each * left)))); if (here < runs) log(`    (to stay within ${timeLimitMin} minutes: ${here} runs instead of ${runs})`); }
      }
      ctx.runs = here;
      for (let attempt = 0; attempt < 2 && !r; attempt++) {
        try { r = await checkTarget(ctx, t, index, pre); break; }
        catch (e) { // the browser or the machine failed: try once more with a new browser, then say so instead of blaming the pack
          const c = classifyError(e); if (attempt === 0) { log(`    (${c.message.slice(0, 120)} — trying once more)`); try { await ctx.browser.close(); } catch (x) { /* already gone */ } ctx.browser = await launch(); continue; }
          r = finish({ id: t.id, kind: t.kind, file: t.file, errors: [], notes: [], inconclusive: [{ kind: c.kind, code: c.code, message: c.message }], checks: [], draws: [], themes: [], viewports: {} });
        }
      }
      ctx.runs = runs; if (here < runs && r.checks.length) { r.runs = here; r.notes.push(`Measured with ${here} runs instead of ${runs} so that the whole check finishes within ${timeLimitMin} minutes.`); }
      results.push(r); index++;
    }
    const base = results.map(r => r.baseline).filter(Boolean);
    return { throttle, runs, viewports: vps, records, recordsPerPack: TOTAL_RECORDS, userTasks, userNotes, seconds: Math.round((Date.now() - started) / 1000), timeLimitMin, definitions: DEFINITIONS, preflight: { ok: pre.ok, issues: pre.issues }, noise: { startupIqrMs: round(median(results.flatMap(r => Object.values((r.startup && r.startup.viewports) || {}).map(v => v.baseIqrMs)).filter(Number.isFinite))) },
      baseline: { cpuMs: round(median(base.map(b => b.cpuMs))), heapMB: round(median(base.map(b => b.heapMB)), 1), cpuMin: round(Math.min(...base.map(b => b.cpuMin), Infinity) === Infinity ? 0 : Math.min(...base.map(b => b.cpuMin))), nodes: round(median(base.map(b => b.nodes))) }, results };
  } finally { try { await ctx.browser.close(); } catch (e) { /* already closed */ } }
}
function bundleTarget(b) {
  let members = b.members;
  if (!members) { const raw = JSON.parse(readFileSync(b.file, 'utf8')), dir = join(dirname(b.file), '..', 'packs'); members = (raw.packs || []).map(p => ({ id: p.id, file: join(dir, p.id + '.json'), optional: !!p.optional })); }
  return { id: b.id, kind: 'bundle', file: b.file, members };
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------------------
const ICON = { fail: '❌', warn: '⚠️', ok: '✅', inconclusive: '❔' };
const overall = results => (results.some(r => r.status === 'fail') ? 'fail' : results.some(r => r.status === 'inconclusive') ? 'inconclusive' : results.some(r => r.status === 'warn') ? 'warn' : 'ok');
export function report(res, version) {
  const icon = s => ICON[s] || ICON.ok, all = overall(res.results), vps = (res.viewports || []).map(v => (VIEWPORTS[v] ? VIEWPORTS[v].label.toLowerCase() : v));
  const L = [`## ${icon(all)} Performance and error check`, '', `Each pack was added to OpenTick ${esc(version)} in headless Chromium${vps.length ? ' as a ' + vps.join(' and a ') + ' screen' : ''} with the processor slowed ${res.throttle}× (about a mid-range phone), and compared with the same app without it (up to ${res.runs} pairs of starts, taking turns to go first). It was filled with realistic data first${res.records ? ` (up to ${res.records} entries in each section and about ${res.recordsPerPack || 300} in all, ${res.userTasks || 0} of your own tasks and ${res.userNotes || 0} notes, related records, linked and pressed buttons)` : ''}. Without any pack the app's start-up uses about ${res.baseline.cpuMs} ms of processor time and ${res.baseline.heapMB} MB of memory.`, ''];
  if (!res.results.length) { L.push('_No packs to measure in this change._', ''); return L.join('\n'); }
  const inc = res.results.filter(r => r.status === 'inconclusive');
  if (inc.length || (res.preflight && !res.preflight.ok)) L.push(`> ❔ **${inc.length || res.results.length} result${(inc.length || res.results.length) === 1 ? ' is' : 's are'} inconclusive.** The check could not tell whether ${inc.length === 1 ? 'that pack is' : 'those packs are'} fine, because something other than the pack got in the way (see below). This is not a verdict on the pack, and it is not a pass either.`, '');
  if (res.noise && res.noise.startupIqrMs > 0) L.push(`_On this machine, today, starting the very same app (no pack) again and again differed by about ${res.noise.startupIqrMs} ms between the middle half of the starts. A start-up cost of that size or less cannot be told apart from nothing, which is why ⚠️ and ❌ ask most runs to agree._`, '');
  L.push('| Pack | Result | Start-up cost | Memory | First draw | Typical redraw | Elements | Opening an entry | Buttons · fields · icons | Errors |', '|---|---|---|---|---|---|---|---|---|---|');
  const c = (r, n) => { const x = r.checks.find(k => k.name === n); return x ? `${x.status === 'ok' ? '' : icon(x.status)}${x.value}${x.unit ? ' ' + x.unit : ''}`.trim() : '—'; };
  for (const r of res.results) L.push(`| \`${esc(r.id)}\`${r.kind === 'bundle' ? ' (bundle)' : ''} | ${icon(r.status)} | ${c(r, 'Start-up cost')} | ${c(r, 'Memory')} | ${c(r, 'First draw of a section')} | ${c(r, 'Typical redraw')} | ${c(r, 'Elements on screen')} | ${c(r, 'Opening an entry')} | ${['Quick buttons', 'Extra fields', 'Switching an icon set'].map(n => c(r, n)).join(' · ')} | ${r.errors.length} |`);
  L.push('');
  const split = res.results.filter(r => r.viewports && Object.keys(r.viewports).length > 1 && r.checks.length);
  if (split.length) {
    L.push('<details><summary>By screen size</summary>', '', '| Pack | Screen | Start-up cost | Memory | Slowest first draw | Slowest typical redraw | Most elements |', '|---|---|---|---|---|---|---|');
    for (const r of split) for (const [vp, v] of Object.entries(r.viewports)) { const su = (r.startup && r.startup.viewports && r.startup.viewports[vp]) || {}, d = v.draws || []; L.push(`| \`${esc(r.id)}\` | ${v.label} | ${su.cpuDeltaMs != null ? round(Math.max(0, su.cpuDeltaMs)) + ' ms' : '—'} | ${su.heapDeltaMB != null ? round(Math.max(0, su.heapDeltaMB), 1) + ' MB' : '—'} | ${d.length ? Math.max(...d.map(x => x.firstMs)) + ' ms' : '—'} | ${d.length ? Math.max(...d.map(x => x.typicalMs)) + ' ms' : '—'} | ${d.length ? Math.max(...d.map(x => x.elements)) : '—'} |`); }
    L.push('', '</details>', '');
  }
  for (const r of res.results) {
    const bad = r.checks.filter(k => k.status === 'warn' || k.status === 'fail');
    if (!r.errors.length && !bad.length && !r.notes.length && !r.inconclusive.length) continue;
    L.push(`**\`${esc(r.id)}\`**`, '');
    for (const e of r.errors) L.push(`- ❌ ${esc(e)}`);
    for (const k of bad) L.push(`- ${icon(k.status)} ${k.name}: ${k.value}${k.unit ? ' ' + k.unit : ''} (${k.status === 'fail' ? 'limit' : 'worth a look above'} ${k.status === 'fail' ? k.limit.fail : k.limit.warn}${k.unit ? ' ' + k.unit : ''}${k.viewport && VIEWPORTS[k.viewport] ? ', ' + VIEWPORTS[k.viewport].label.toLowerCase() : ''})`);
    for (const i of r.inconclusive) L.push(`- ❔ **Inconclusive** (${esc(i.kind === 'app' ? 'caused by OpenTick' : i.kind === 'infra' ? 'caused by the test machine, the browser or the measurement itself' : i.kind === 'unknown' ? 'cause not known: not shown to be the pack' : 'caused by the performance check itself')}): ${esc(i.message)}`);
    for (const n of r.notes) L.push(`- ${esc(n)}`);
    L.push('');
  }
  L.push('<details><summary>What the numbers mean</summary>', '', ...Object.values(res.definitions || DEFINITIONS).map(d => `- ${d}`), '', '</details>', '', '<sub>Shared GitHub machines vary a little from run to run. ⚠️ means “take a look”; ❌ means well beyond what a phone should be asked to do (in most runs), or that something broke because of the pack; ❔ means the check could not tell, and is neither a pass nor a fail.</sub>', '');
  return L.join('\n');
}

export async function main(argv = process.argv.slice(2)) {
  const opt = { app: '', packs: null, bundles: null, from: '', files: null, all: false, runs: 5, throttle: 4, viewports: null, records: 100, minutes: 21, budget: join(ROOT, 'perf-budget.json'), report: 'report', allowInconclusive: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--app') opt.app = argv[++i]; else if (a === '--packs') opt.packs = argv[++i].split(',').filter(Boolean); else if (a === '--bundles') opt.bundles = argv[++i].split(',').filter(Boolean); else if (a === '--from') opt.from = argv[++i];
    else if (a === '--files') opt.files = argv[++i].split(',').filter(Boolean); else if (a === '--all') opt.all = true; else if (a === '--runs') opt.runs = Math.max(1, +argv[++i] || 5); else if (a === '--throttle') opt.throttle = Math.max(1, +argv[++i] || 4);
    else if (a === '--viewports') opt.viewports = argv[++i].split(',').filter(Boolean); else if (a === '--records') opt.records = Math.max(0, Math.min(500, Number.isFinite(+argv[i + 1]) ? +argv[++i] : 100)); else if (a === '--minutes') opt.minutes = Math.max(0, +argv[++i] || 0); else if (a === '--budget') opt.budget = argv[++i]; else if (a === '--report') opt.report = argv[++i];
    else if (a === '--allow-inconclusive') opt.allowInconclusive = true;
  }
  const dir = openTickDir(); let app = opt.app;
  if (!app) { const tmp = mkdtempSync(join(tmpdir(), 'opentick-app-')); const b = spawnSync('node', [join(dir, 'build-app.mjs'), '--out', tmp], { encoding: 'utf8' }); if (b.status) throw new Error('Could not build OpenTick:\n' + b.stderr); app = join(tmp, 'index.html'); }
  if (!existsSync(app)) throw new Error('No built app at ' + app);
  const ids = d => readdirSync(join(ROOT, d)).filter(f => f.endsWith('.json')).map(f => f.replace(/\.json$/, ''));
  let packs, bundles = [];
  if (opt.files) packs = opt.files.map(f => ({ id: basename(f, '.json'), file: resolve(f) }));
  else {
    let pk = opt.packs, bd = opt.bundles;
    if (opt.from) { const v = JSON.parse(readFileSync(opt.from, 'utf8')); if (!pk) pk = v.perfTargets || []; if (!bd) bd = v.perfBundles || []; }
    if (opt.all || (!pk && !bd)) { pk = ids('packs'); bd = existsSync(join(ROOT, 'bundles')) ? ids('bundles') : []; }
    packs = (pk || []).map(id => ({ id, file: join(ROOT, 'packs', id + '.json') })).filter(p => existsSync(p.file));
    bundles = (bd || []).map(id => ({ id, file: join(ROOT, 'bundles', id + '.json') })).filter(b => existsSync(b.file));
  }
  const version = openTickVersion(dir), vps = viewportList(opt.viewports);
  console.log(`Measuring ${packs.length} pack(s)${bundles.length ? ' and ' + bundles.length + ' bundle(s)' : ''} in OpenTick ${version} (${vps.join(' + ')}, CPU ${opt.throttle}× slower, ${opt.runs} runs)…`);
  const res = await measure({ app, packs, bundles, runs: opt.runs, throttle: opt.throttle, budget: loadBudget(opt.budget), viewports: vps, records: opt.records, timeLimitMin: opt.minutes, log: console.log });
  const md = report(res, version); mkdirSync(resolve(ROOT, opt.report), { recursive: true });
  writeFileSync(join(resolve(ROOT, opt.report), 'perf.md'), md); writeFileSync(join(resolve(ROOT, opt.report), 'perf.json'), JSON.stringify({ version, ...res }, null, 2));
  for (const r of res.results) {
    console.log(`${r.status === 'fail' ? '✗' : r.status === 'warn' ? '!' : r.status === 'inconclusive' ? '?' : '✓'} ${r.kind === 'bundle' ? 'bundle ' : ''}${r.id}: ` + (r.checks.map(k => `${k.name} ${k.value}${k.unit}`).join(', ') || (r.status === 'inconclusive' ? 'inconclusive' : '')));
    for (const e of r.errors) console.log('    ✗ ' + e); for (const i of r.inconclusive) console.log(`    ? inconclusive (${i.kind}): ${i.message}`);
  }
  if (process.env.GITHUB_STEP_SUMMARY) { try { writeFileSync(process.env.GITHUB_STEP_SUMMARY, md + '\n', { flag: 'a' }); } catch (e) { /* not on GitHub */ } }
  return res;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const allow = process.argv.includes('--allow-inconclusive');
  main().then(res => {
    if (res.results.some(r => r.status === 'fail')) process.exit(1);
    if (!allow && res.results.some(r => r.status === 'inconclusive')) process.exit(3);
  }).catch(e => { console.error(e.stack || e.message || e); process.exit(2); });
}
