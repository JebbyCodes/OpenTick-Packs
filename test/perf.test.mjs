// scripts/perf.mjs in a real browser: it measures a real pack and a real bundle (the numbers have the right shape, on a desktop and a phone-sized screen, with
// realistic data in them), fails a pack that is far too heavy, notices what a pack must never do to the app (an error on the page, a request to the internet, an
// app that draws nothing), and, the other way round, does NOT blame a pack for what is not its doing: an app that is already broken without it, an app that cannot
// read back what it saved. Needs Playwright with Chromium.
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT, openTickDir } from '../scripts/lib/app.mjs';
import { measure, report, loadBudget } from '../scripts/perf.mjs';

const tmp = mkdtempSync(join(tmpdir(), 'packs-perf-')), dir = openTickDir();
const b = spawnSync('node', [join(dir, 'build-app.mjs'), '--out', join(tmp, 'app')], { encoding: 'utf8' }); assert.equal(b.status, 0, b.stderr);
const app = join(tmp, 'app', 'index.html'), html = readFileSync(app, 'utf8'), budget = loadBudget(join(ROOT, 'perf-budget.json'));
// the app with a script added: at the end of the page (after the app started), or `early` (before the app's own script runs)
const tamper = (name, script, early = false) => { mkdirSync(join(tmp, name), { recursive: true }); const f = join(tmp, name, 'index.html'); writeFileSync(f, early ? html.replace(/<body[^>]*>/i, m => m + `<script>${script}</script>`) : html.replace(/<\/body>\s*<\/html>\s*$/i, `<script>${script}</script></body></html>`)); return f; };
assert.notEqual(tamper('probe', '1').length, 0); assert.notEqual(readFileSync(tamper('probe-early', '1', true), 'utf8'), html, 'the early script was really added');
const pack = (id, patch = {}) => { const p = JSON.parse(readFileSync(join(ROOT, 'packs', 'garden-journal.json'), 'utf8')); Object.assign(p, { id, name: 'Test ' + id }, patch); const f = join(tmp, id + '.json'); writeFileSync(f, JSON.stringify(p)); return { id, file: f }; };
const lib = id => ({ id, file: join(ROOT, 'packs', id + '.json') });
// a small, quick setting for most tests (one screen size, little data); the first test below uses the real one
const quick = { runs: 1, throttle: 2, budget, viewports: ['desktop'], records: 30, userTasks: 40, userNotes: 15 };
// a script that only misbehaves while the test pack `id` is installed (it is the pack that is the cause), and one that misbehaves with no pack at all
const whenInstalled = (id, body) => `setTimeout(function(){ try { if (!S.packs.some(function(p){ return p.packId === '${id}'; })) return; } catch (e) { return; } ${body} }, 400);`;

// ---- a real pack and a real bundle, on both screen sizes, with the data a person would have ----
{
  const themes = lib('calm-themes'), res = await measure({ app, packs: [lib('garden-journal'), themes], bundles: [{ id: 'focus-kit', file: join(ROOT, 'bundles', 'focus-kit.json') }], runs: 2, throttle: 2, budget, records: 40, userTasks: 60, userNotes: 20 });
  const [g, t, k] = res.results;
  assert.equal(res.results.length, 3); assert.deepEqual(res.viewports, ['desktop', 'mobile']); assert.ok(res.baseline.cpuMs > 0 && res.baseline.heapMB > 0, 'the app with no pack was measured'); assert.ok(res.preflight.ok, JSON.stringify(res.preflight.issues));
  assert.deepEqual(g.errors, [], g.errors.join('\n')); assert.notEqual(g.status, 'fail'); assert.ok(['ok', 'warn', 'inconclusive'].includes(g.status));
  assert.equal(g.draws.length, 3, 'one section, drawn in list, cards and table'); assert.deepEqual(g.draws.map(d => d.view), ['list', 'cards', 'table']);
  assert.ok(g.draws.every(d => d.elements > 50 && d.firstMs >= 0 && d.entries >= 30), 'every view drew something, and the section was full: ' + JSON.stringify(g.draws));
  assert.deepEqual(g.checks.map(c => c.name), ['Start-up cost', 'Memory', 'First draw of a section', 'Typical redraw', 'Elements on screen', 'Opening an entry']);
  assert.ok(g.startup && typeof g.startup.cpuDeltaMs === 'number'); assert.ok(g.checks.every(c => c.perViewport && c.perViewport.desktop && c.perViewport.mobile), 'every check has a result for both screen sizes');
  assert.ok(g.viewports.desktop && g.viewports.mobile && g.viewports.desktop.draws.length === 3 && g.viewports.mobile.draws.length === 3, 'both screen sizes were drawn');
  assert.ok(g.data && g.data.tasks >= 60 && g.data.notes >= 20 && g.data.sections[0].entries >= 30, 'the data was really made: ' + JSON.stringify(g.data));
  assert.deepEqual(t.errors, [], t.errors.join('\n')); assert.ok(t.themes.length >= 2 && t.themes.every(x => x.applied), 'every theme was switched on and changed the colours'); assert.ok(t.checks.some(c => c.name === 'Switching a theme'));
  // a bundle is installed whole and measured
  assert.equal(k.kind, 'bundle'); assert.deepEqual(k.errors, [], k.errors.join('\n')); assert.ok(k.checks.some(c => c.name === 'Quick buttons') && k.checks.some(c => c.name === 'Extra fields') && k.checks.some(c => c.name === 'Switching a theme'), 'the parts of all its packs were measured: ' + k.checks.map(c => c.name));
  assert.ok(k.members && k.members.length === 4, JSON.stringify(k.members));
  const md = report({ ...res }, '0.0.0'); assert.match(md, /Performance and error check/); assert.match(md, /`garden-journal`/); assert.match(md, /`calm-themes`/); assert.match(md, /`focus-kit` \(bundle\)/); assert.match(md, /What the numbers mean/);
  assert.ok(res.definitions && /TaskDuration/.test(res.definitions.cpu), 'CPU and memory are defined in the result');
}
// ---- one screen size only, when asked ----
{
  const res = await measure({ app, packs: [lib('garden-journal')], ...quick, viewports: ['mobile'] }), g = res.results[0];
  assert.deepEqual(res.viewports, ['mobile']); assert.deepEqual(Object.keys(g.viewports), ['mobile']); assert.deepEqual(g.errors, []);
}
// ---- the parts of format 3: icon sets, extra fields and quick buttons are measured, and a pack made only of them is not "empty" ----
{
  const ids = ['soft-icons', 'planning-fields', 'quick-capture'], packs = ids.map(lib);
  const res = await measure({ app, packs, ...quick }), [ic, fl, qb] = res.results;
  for (const r of res.results) assert.deepEqual(r.errors, [], r.id + ': ' + r.errors.join('\n'));
  assert.ok(ic.checks.some(c => c.name === 'Switching an icon set') && ic.iconSets.every(x => x.replaced > 0), 'the icon set changed the icons it says it replaces');
  assert.ok(fl.checks.some(c => c.name === 'Extra fields') && fl.fields.tasks > 0, 'the extra fields were drawn in the task panel');
  assert.ok(qb.checks.some(c => c.name === 'Quick buttons') && qb.buttons.shown > 0, 'the quick buttons were drawn');
  assert.match(report(res, '0.0.0'), /Buttons · fields · icons/);
  // an icon set that replaces nothing visible, and fields/buttons that never appear, are caught
  const flat = JSON.parse(readFileSync(join(ROOT, 'packs', 'soft-icons.json'), 'utf8')); const key = flat.icons[0].key;
  const same = pack('p-same-icons', { sections: [], themes: [], icons: [{ key, name: 'Same', style: 'stroke', weight: 1.5, replace: { nonexistent: 'M1 1L2 2' }, add: {} }], format: 3 });
  const bad = (await measure({ app, packs: [same], ...quick })).results[0];
  assert.equal(bad.status, 'fail', JSON.stringify(bad.errors));
}
// ---- the packs with related records and buttons (the ones that need the most from the app) are filled, linked and pressed; either they are measured, or the
// result says it is OpenTick that could not read them back: it is never charged to the pack, and never the error this work started with ----
{
  const res = await measure({ app, packs: [lib('reading-tracker'), lib('a-level-revision-planner')], ...quick, records: 20 });
  for (const r of res.results) {
    assert.ok(!r.errors.some(e => /Cannot set properties of null/.test(e)), r.id + ' must never report that: ' + r.errors.join('\n'));
    if (r.status === 'inconclusive' && !r.checks.length) { assert.ok(r.inconclusive.some(i => i.kind === 'app'), `${r.id} is inconclusive, and says the app is the cause: ${JSON.stringify(r.inconclusive)}`); assert.deepEqual(r.errors, [], 'an app that cannot read the data back is not a failure of the pack'); }
    else { assert.deepEqual(r.errors, [], r.id + ': ' + r.errors.join('\n')); assert.ok(r.data.links > 0, `${r.id}: related records were made and linked: ` + JSON.stringify(r.data)); assert.ok(r.data.actions.some(a => a.ok > 0), `${r.id}: buttons were pressed`); }
  }
}
// ---- far too heavy: the most the app accepts in one section (500 entries, 24 fields), which makes a very wide table ----
{
  const fields = Array.from({ length: 24 }, (_, i) => ({ key: 'f' + i, name: 'Field ' + i, type: i % 3 === 0 ? 'number' : i % 3 === 1 ? 'check' : 'text' }));
  const entries = Array.from({ length: 500 }, (_, i) => ({ title: 'Plant number ' + i, vals: Object.fromEntries(fields.map((f, j) => [f.key, f.type === 'number' ? i + j : f.type === 'check' ? (i + j) % 2 === 0 : 'Value ' + i + '/' + j])), notes: 'Some notes about it. '.repeat(3) }));
  const heavy = pack('too-heavy', { sections: [{ name: 'Wide', icon: 'leaf', color: '#34b36b', title: 'Thing', view: 'table', fields, entries }], themes: [] });
  const res = await measure({ app, packs: [heavy], ...quick }), r = res.results[0];
  assert.deepEqual(r.errors, [], 'it is a valid pack, only a heavy one: ' + r.errors.join('\n'));
  assert.equal(r.status, 'fail', JSON.stringify(r.checks)); assert.ok(r.checks.some(c => c.status === 'fail'), 'a measured limit was passed: ' + JSON.stringify(r.checks));
  assert.match(report(res, '0.0.0'), /❌/);
}
// ---- errors, the internet, and an app that does not start: a pack is failed for what the PACK makes happen ----
{
  const err = tamper('throws', whenInstalled('p-err', "throw new Error('boom from a pack');"));
  const r = (await measure({ app: err, packs: [pack('p-err')], ...quick })).results[0];
  assert.equal(r.status, 'fail'); assert.ok(r.errors.some(e => /boom from a pack/.test(e)), r.errors.join('\n')); assert.match(report({ throttle: 2, runs: 1, viewports: ['desktop'], baseline: { cpuMs: 1, heapMB: 1 }, results: [r] }, '0'), /boom from a pack/);
}
{
  const net = tamper('online', whenInstalled('p-net', "try { fetch('https://tracker.example.com/ping?x=1'); } catch (e) {}"));
  const r = (await measure({ app: net, packs: [pack('p-net')], ...quick })).results[0];
  assert.equal(r.status, 'fail'); assert.ok(r.errors.some(e => /go online/.test(e) && /tracker\.example\.com/.test(e)), r.errors.join('\n'));
}
{
  const con = tamper('console', whenInstalled('p-con', "console.error('something is wrong');"));
  const r = (await measure({ app: con, packs: [pack('p-con')], ...quick })).results[0];
  assert.equal(r.status, 'fail'); assert.ok(r.errors.some(e => /Console error: something is wrong/.test(e)), r.errors.join('\n'));
}
// ---- …and NOT for what the app does without it ----
{
  // the app throws, and goes online, with no pack at all: nothing about any pack can be said, and the result says whose fault it is
  const broken = tamper('broken-app', "setTimeout(function(){ throw new Error('the app itself is broken'); }, 100); setTimeout(function(){ try { fetch('https://tracker.example.com/app'); } catch (e) {} }, 100);");
  const res = await measure({ app: broken, packs: [lib('garden-journal'), pack('p-clean')], ...quick });
  assert.equal(res.preflight.ok, false, 'the app is not fit to judge a pack'); assert.ok(res.preflight.issues.every(i => i.kind === 'app'), JSON.stringify(res.preflight.issues));
  for (const r of res.results) { assert.equal(r.status, 'inconclusive', `${r.id}: ${r.status} ${JSON.stringify(r.errors)}`); assert.deepEqual(r.errors, [], 'no pack is failed for the app\'s own error'); assert.ok(r.inconclusive.some(i => i.kind === 'app' && /the app itself is broken/.test(i.message)), JSON.stringify(r.inconclusive)); assert.equal(r.checks.length, 0, 'no number is reported from an app that cannot be trusted'); }
  assert.match(report(res, '0'), /^## ❔/); assert.match(report(res, '0'), /caused by OpenTick/);
}
{
  // the app cannot read back what it saved (what OpenTick did for two of the library's own packs): the pack is not blamed, and the app's own reason is quoted
  const lost = tamper('lost', "var g = Storage.prototype.getItem; Storage.prototype.getItem = function (k) { var v = g.call(this, k); return typeof v === 'string' && v.indexOf('\"packId\":\"p-lost\"') >= 0 ? '{broken' : v; };", true);
  const res = await measure({ app: lost, packs: [pack('p-lost')], ...quick }), r = res.results[0];
  assert.equal(r.status, 'inconclusive', JSON.stringify(r)); assert.deepEqual(r.errors, [], 'not a failure of the pack'); const i = r.inconclusive.find(x => x.code === 'reload-lost'); assert.ok(i && i.kind === 'app', JSON.stringify(r.inconclusive)); assert.match(i.message, /read back/);
  assert.equal(r.checks.length, 0, 'nothing was measured on data the app had lost');
  const next = (await measure({ app: lost, packs: [pack('p-lost'), lib('garden-journal')], ...quick })).results[1]; assert.notEqual(next.status, 'inconclusive', 'a pack that the app reads back fine is still measured: ' + JSON.stringify(next.inconclusive));
}
// ---- a pack that adds nothing, and a file the app will not take ----
{
  const empty = pack('p-empty', { sections: [], themes: [], panels: [] }), onlyPanel = pack('p-only-panel', { sections: [], themes: [], format: 6, panels: [{ id: 'timer', name: 'Timer', place: { page: 'focus' }, embed: { type: 'focus.timer' } }] }), junk = { id: 'p-junk', file: join(tmp, 'junk.json') }; writeFileSync(junk.file, '{ nope');
  const res = await measure({ app, packs: [empty, onlyPanel, junk], ...quick });
  assert.equal(res.results[0].status, 'fail');
  assert.deepEqual(res.results[1].errors, [], 'a format-6 panel-only pack is not empty');
  assert.notEqual(res.results[1].status, 'fail');
  assert.equal(res.results[2].status, 'fail'); assert.ok(res.results[2].errors.some(e => /could not run this pack/.test(e)), res.results[2].errors.join('\n'));
}
// ---- a clean pack right after a bad one is not affected by it ----
{
  const res = await measure({ app, packs: [pack('p-bad-theme', { themes: [{ name: 'Odd', vars: { '--bg': '#101010', '--text': '#f0f0f0' } }], sections: [] }), lib('garden-journal')], ...quick });
  assert.equal(res.results[1].errors.length, 0, res.results[1].errors.join('\n'));
}
// ---- the command line: what the exit code says (0 fine, 1 a pack failed, 3 nothing failed but something could not be judged) and what it writes ----
{
  const cli = (...a) => spawnSync('node', [join(ROOT, 'scripts', 'perf.mjs'), '--app', ...a, '--runs', '1', '--throttle', '2', '--viewports', 'desktop', '--records', '20'], { encoding: 'utf8', env: process.env, timeout: 240000 });
  const out = join(tmp, 'cli'), good = cli(app, '--packs', 'garden-journal', '--report', out); assert.ok([0, 3].includes(good.status), 'a fine pack exits 0 (or 3 if the run was too noisy to tell): ' + good.status + good.stdout + good.stderr);
  for (const f of ['perf.md', 'perf.json']) assert.ok(existsSync(join(out, f)), f + ' is written'); const j = JSON.parse(readFileSync(join(out, 'perf.json'), 'utf8')); assert.ok(j.definitions && j.results[0].id === 'garden-journal');
  const broken = tamper('cli-broken', "setTimeout(function(){ throw new Error('the app itself is broken'); }, 100);");
  const inc = cli(broken, '--packs', 'garden-journal', '--report', join(tmp, 'cli2')); assert.equal(inc.status, 3, 'could not tell is not a pass: ' + inc.stdout + inc.stderr); assert.match(inc.stdout, /\? garden-journal: inconclusive/); assert.match(readFileSync(join(tmp, 'cli2', 'perf.md'), 'utf8'), /❔/);
  const allowed = cli(broken, '--packs', 'garden-journal', '--allow-inconclusive', '--report', join(tmp, 'cli3')); assert.equal(allowed.status, 0, allowed.stdout + allowed.stderr);
  const err = tamper('cli-err', whenInstalled('p-err2', "throw new Error('boom');")), f = pack('p-err2').file;
  const failed = cli(err, '--files', f, '--report', join(tmp, 'cli4')); assert.equal(failed.status, 1, 'a pack that fails exits 1: ' + failed.stdout + failed.stderr);
}
console.log('perf tests passed (a real pack and bundle measured on both screen sizes with realistic data, icon sets, extra fields and quick buttons, a heavy pack fails, a page error, a request to the internet and a console error caused by a pack are caught, an app that is broken without any pack or cannot read its data back is inconclusive and not the pack\'s fault, exit codes)');
