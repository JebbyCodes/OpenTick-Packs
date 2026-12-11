// The parts of the performance check that need no browser: the statistics, who-is-at-fault classification, how much data a pack is filled with, and the report's
// words for a result that could not be judged. (The browser part is in perf.test.mjs.)
import assert from 'node:assert/strict';
import { round, quantile, median, mad, summarize, pairOrder, rotate, overCount, mostlyOver, judge, worstOf } from '../scripts/lib/perf-stats.mjs';
import { CheckError, classifyError, storageErrors, errorFromLog } from '../scripts/lib/perf-classify.mjs';
import { perSection, TOTAL_RECORDS, loadBudget, report, DEFINITIONS } from '../scripts/perf.mjs';

// ---- statistics ----
assert.equal(median([3, 1, 2]), 2); assert.equal(median([1, 2, 3, 4]), 2.5); assert.equal(median([]), 0, 'nothing measured is 0, not NaN');
assert.equal(median([1, NaN, 3, undefined].filter(x => x !== undefined)), 2, 'a number that is not one is left out'); assert.equal(quantile([10, 20, 30, 40, 50], 0.25), 20);
assert.equal(mad([1, 2, 3, 4, 100]), 1, 'one outlier does not move the typical wobble');
assert.deepEqual(summarize([5, 1, 9]), { n: 3, median: 5, min: 1, max: 9, q1: 3, q3: 7, iqr: 4, mad: 4 }); assert.equal(summarize([]).n, 0);
assert.equal(round(1.2345, 2), 1.23); assert.equal(round(12.5), 13);

// the order of a pair alternates, so neither side always goes first; the second block of pairs carries on where the first stopped
assert.deepEqual([0, 1, 2, 3].map(i => pairOrder(i)[0]), ['base', 'pack', 'base', 'pack']); assert.deepEqual(pairOrder(0, 1), ['pack', 'base']);
assert.equal(pairOrder(3, 0)[0], pairOrder(0, 3)[0], 'an offset is the same as starting later');
for (const i of [0, 1, 2, 3, 4]) assert.deepEqual([...pairOrder(i)].sort(), ['base', 'pack'], 'each side is measured once per pair');
// rotation: every item is first once
{ const list = ['a', 'b', 'c']; assert.deepEqual([0, 1, 2].map(i => rotate(list, i)[0]), ['a', 'b', 'c']); assert.deepEqual(rotate(list, 4), ['b', 'c', 'a']); assert.deepEqual(rotate(list, -1), ['c', 'a', 'b']); assert.deepEqual(rotate([], 3), []); }

// ---- "over the limit" has to mean most runs, not one slow moment ----
assert.equal(overCount([1, 5, 9], 4), 2);
assert.ok(mostlyOver([5, 5, 5, 1], 4), 'three of four'); assert.ok(!mostlyOver([5, 5, 1, 1], 4), 'half is not most'); assert.ok(mostlyOver([5], 4), 'a single run is all the evidence there is'); assert.ok(!mostlyOver([], 4));
const B = { warn: 100, fail: 300 };
assert.equal(judge([40, 50, 60], B).status, 'ok'); assert.equal(judge([40, 50, 60], B).value, 50);
assert.equal(judge([150, 160, 170], B).status, 'warn', 'over the warn level only: take a look, never a failure');
assert.equal(judge([320, 330, 340], B).status, 'fail'); assert.equal(judge([320, 330, 340], B).over, 3);
{ const j = judge([100, 280, 330, 340], B); assert.equal(j.status, 'inconclusive', 'the middle is over the limit but half of the runs are not: the machine, not the pack, may be why'); assert.match(j.reason, /only 2 of 4 runs/); }
assert.equal(judge([900, 40, 50, 45, 42], B).status, 'ok', 'one slow run among quick ones changes nothing');
// a ⚠️ is not given for one slow moment either: most of the runs have to be over the warn level, not only the typical figure
{ const j = judge([40, 200], B); assert.equal(j.status, 'ok'); assert.ok(j.isolated, 'over the warn level in one run of two: said so, not a warning'); }
assert.equal(judge([10, 120, 130], B, { estimate: 125 }).status, 'warn'); { const j = judge([10, 20, 120], B, { estimate: 130 }); assert.equal(j.status, 'ok'); assert.ok(j.isolated); }
// the figure judged can be another estimate than the median (start-up uses the lower quartile of each side); the runs only say whether most of them agree
assert.equal(judge([320, 330, 340], B, { estimate: 50 }).status, 'ok'); assert.equal(judge([320, 330, 340], B, { estimate: 50 }).value, 50); assert.equal(judge([20, 30, 40], B, { estimate: 400 }).status, 'inconclusive', 'a figure over the limit that the runs do not back up');
assert.equal(judge([10, 20], B, { estimate: -30, floorAtZero: true }).value, 0); assert.equal(judge([10, 20], B, { estimate: -30, floorAtZero: true }).raw, -30);
{ const j = judge([], B); assert.equal(j.status, 'inconclusive'); assert.equal(j.n, 0); assert.match(j.reason, /no measurement/); }
assert.equal(judge([NaN, NaN], B).status, 'inconclusive', 'nothing usable is not a pass');
assert.equal(judge([-40, -10, -25], B, { floorAtZero: true }).value, 0, 'a pack cannot make the app faster: a negative difference is shown as 0'); assert.equal(judge([-40, -10, -25], B, { floorAtZero: true }).raw, -25, '…but the raw figure is kept');
assert.equal(worstOf('ok', 'warn'), 'warn'); assert.equal(worstOf('warn', 'inconclusive'), 'inconclusive'); assert.equal(worstOf('inconclusive', 'fail'), 'fail'); assert.equal(worstOf(['ok', 'ok']), 'ok'); assert.equal(worstOf(), 'ok');

// ---- who is at fault ----
{
  const pack = classifyError(new CheckError('pack', 'refused', 'OpenTick refused the file')); assert.equal(pack.kind, 'pack');
  const app = classifyError(new CheckError('app', 'reload-lost', 'could not read back')); assert.equal(app.kind, 'app'); assert.equal(app.code, 'reload-lost');
  for (const m of ['Target page, context or browser has been closed', 'page.goto: net::ERR_CONNECTION_RESET', 'Protocol error (Page.navigate): Session closed.', 'Timeout 30000ms exceeded.', 'browserType.launch: Executable doesn\'t exist at /x', 'Execution context was destroyed, most likely because of a navigation']) assert.equal(classifyError(new Error(m)).kind, 'infra', m);
  // the error from the issue this work started with: it is never charged to the pack
  const old = classifyError(new TypeError("page.evaluate: TypeError: Cannot set properties of null (setting 'view')")); assert.equal(old.kind, 'harness', 'an error the check did not expect is the check\'s, not the pack\'s'); assert.match(old.message, /not a verdict on the pack/);
  assert.equal(classifyError(undefined).kind, 'harness'); assert.equal(classifyError('plain text').kind, 'harness');
}
{
  const line = '2026-12-10T10:00:00.000Z ERROR [storage] the saved data could not be read; starting from the sample data {"name":"ReferenceError","message":"Cannot access \\"pkaRelOk\\" before initialization"}';
  assert.deepEqual(storageErrors(['2026-12-10T10:00:00.000Z INFO [app] started', line, line, '2026-12-10T10:00:01.000Z ERROR [sync] elsewhere']).length, 1, 'only the storage errors, each once');
  assert.match(errorFromLog(line), /^ReferenceError: Cannot access "pkaRelOk" before initialization$/); assert.equal(errorFromLog('nothing useful'), ''); assert.equal(errorFromLog(''), ''); assert.equal(errorFromLog(undefined), '');
}

// ---- how much data a pack is filled with ----
assert.equal(perSection(100, 1), 100, 'one section holds the full amount'); assert.equal(perSection(100, 2), 100); assert.equal(perSection(100, 3), 100);
assert.equal(perSection(100, 6), TOTAL_RECORDS / 6, 'six sections share the total'); assert.equal(perSection(100, 50), 20, 'but never fewer than twenty each: a list that short measures nothing');
assert.equal(perSection(10, 6), 10, 'asking for less is respected'); assert.equal(perSection(0, 4), 0, '--records 0 means none'); assert.equal(perSection(100, 0), 100);
assert.ok(6 * perSection(100, 6) <= TOTAL_RECORDS);

// ---- the limits and the words of the report ----
{
  const b = loadBudget('/no/such/file.json'); for (const k of ['startupCpuMs', 'heapMB', 'firstDrawMs', 'typicalDrawMs', 'elements', 'entryMs', 'themeMs', 'buttonsMs', 'fieldsMs', 'iconsMs']) assert.ok(b[k] && b[k].warn < b[k].fail, `${k} has a warn level below its fail level`);
  for (const k of ['cpu', 'startup', 'memory', 'render', 'elements']) assert.ok(DEFINITIONS[k].length > 40, `${k} is defined`);
  assert.match(DEFINITIONS.cpu, /TaskDuration/); assert.match(DEFINITIONS.memory, /garbage collection/); assert.match(DEFINITIONS.render, /animation frames/);
  const res = { throttle: 4, runs: 5, viewports: ['desktop', 'mobile'], records: 100, recordsPerPack: 300, userTasks: 250, userNotes: 80, baseline: { cpuMs: 900, heapMB: 3.7 }, definitions: DEFINITIONS, preflight: { ok: true, issues: [] }, results: [
    { id: 'a-pack', kind: 'pack', status: 'inconclusive', errors: [], notes: [], checks: [], draws: [], themes: [], viewports: {}, inconclusive: [{ kind: 'app', code: 'reload-lost', message: 'OpenTick could not read back the data it had just saved: ReferenceError: x' }] },
    { id: 'b-pack', kind: 'pack', status: 'ok', errors: [], notes: [], inconclusive: [], checks: [{ name: 'Start-up cost', value: 12, unit: 'ms', limit: B, status: 'ok' }], draws: [], themes: [], viewports: {} },
    { id: 'a-kit', kind: 'bundle', status: 'fail', errors: ['Something broke'], notes: [], inconclusive: [], checks: [], draws: [], themes: [], viewports: {} }] };
  const md = report(res, '1.2.3');
  assert.match(md, /^## ❌ Performance and error check/, 'a failure outranks "could not tell"'); assert.match(md, /1 result is inconclusive/); assert.match(md, /not a verdict on the pack, and it is not a pass either/);
  assert.match(md, /❔ \*\*Inconclusive\*\* \(caused by OpenTick\)/, 'it says who is at fault'); assert.match(md, /`a-kit` \(bundle\)/); assert.match(md, /What the numbers mean/);
  const only = report({ ...res, results: [res.results[0], res.results[1]] }, '1.2.3'); assert.match(only, /^## ❔ Performance and error check/, 'inconclusive is not shown as a pass');
  assert.match(report({ ...res, results: [res.results[1]] }, '1.2.3'), /^## ✅/); assert.match(report({ ...res, results: [] }, '1'), /No packs to measure/);
}
console.log('perf statistics tests passed (medians and spread, alternating order, most-runs rule, inconclusive instead of fail, who is at fault, data volume, report words)');
