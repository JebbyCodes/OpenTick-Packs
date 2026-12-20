// The complete examples in docs/examples/ (each one is quoted in the documentation) are real: OpenTick reads every one without a complaint, it is exactly the pack format
// it says, the library's own rules pass it, and added to a real OpenTick it does what the documentation says it does. An example that no longer works is worse than none.
process.env.TZ = 'UTC';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, openTickDir, loadApp } from '../scripts/lib/app.mjs';
import { inspectPack } from '../scripts/lib/rules.mjs';
const od = openTickDir(), { makeApp, clock } = await import(pathToFileURL(join(od, 'test', 'harness.mjs')).href), tools = await loadApp();
const dir = join(ROOT, 'docs', 'examples'), files = readdirSync(dir).filter(n => n.endsWith('.json')).sort();
clock.t = Date.UTC(2026, 11, 1, 10);
const FORMAT = { 'example-references.json': 4, 'example-slots.json': 4, 'example-classes.json': 5, 'example-panels.json': 6, 'example-drawing.json': 6, 'example-theme.json': 6 }; // the format each example needs: no more, no less
assert.deepEqual(files, Object.keys(FORMAT).sort(), 'every example is tested (add new ones here)');
const J = o => JSON.parse(JSON.stringify(o));

for (const f of files) {
  const text = readFileSync(join(dir, f), 'utf8'), raw = JSON.parse(text), A = makeApp(); A.win.innerHeight = 900;
  const r = A.packParse(text); assert.deepEqual(J(r.warnings), [], `${f}: OpenTick reads the whole example as written`);
  assert.equal(raw.format, FORMAT[f], f + ` is a format ${FORMAT[f]} example`); assert.equal(A.packFormatNeeded(r.pack), FORMAT[f], f + ` really needs format ${FORMAT[f]} (and no more)`);
  const rules = inspectPack(`packs/${raw.id}.json`, Buffer.from(text), tools.parse, { formatNeeded: tools.formatNeeded, appVersion: tools.version });
  assert.deepEqual(rules.errors, [], `${f}: the library's rules pass it`);
  A.packInstall(r.pack, { kind: 'file' }); A.flush();
  const secs = J(A.S.csections).filter(s => s.packId === raw.id); assert.equal(secs.length, (raw.sections || []).length, f + ': every section was added');
  if (f === 'example-references.json') {
    const people = secs.find(s => s.name === 'People'), films = secs.find(s => s.name === 'Films'), ents = J(A.S.centries);
    const pe = ents.filter(e => e.sid === people.id), fe = ents.filter(e => e.sid === films.id), dirId = films.fields.find(x => x.name === 'Director').id, castId = films.fields.find(x => x.name === 'Cast').id;
    assert.equal(films.fields.find(x => x.id === dirId).type, 'reference'); assert.equal(pe.length, 3); assert.equal(fe.length, 2);
    const first = fe.find(e => e.title === 'First Light'), title = ref => A.__run(`(() => { const r = saResolve(${JSON.stringify(ref)}); return r.state === 'ok' ? r.label : r.state; })()`);
    assert.equal(title(first.vals[dirId]), 'Ada Example', 'the director points at the real person entry, not at text');
    assert.deepEqual([...first.vals[castId]].map(title).sort(), ['Ben Sample', 'Cleo Demo'], 'a multi reference points at every person in the list');
    assert.ok(!/^@/.test(String(first.vals[dirId])), 'the “@people/ada” of the file became a live reference when the pack was added');
  } else if (f === 'example-panels.json') {
    const q = (code) => J(A.__run(code)), id = raw.id, rec = q(`pksRec(${JSON.stringify(id)})`);
    assert.deepEqual(rec.panels.map(p => p.id), ['timer', 'next-up', 'counter'], 'the three panels were kept');
    assert.equal(q(`pkpnFor('focus')`).length, 1, 'the timer sits on the Focus page'); assert.equal(q(`pkpnFor('tasks')`).length, 1, 'the list sits on the Tasks page'); assert.equal(q(`pkpnFor(${JSON.stringify(secs[0].id)})`).length, 1, 'the counter sits on the pack\'s own page');
    // the embeds are OpenTick's own: no code, and they show nothing until the pack is allowed to see it
    const timer = () => q(`pkeTimerParts(${JSON.stringify(id)}, { controls: true })`); assert.ok(timer().err, 'the timer says why it cannot show anything yet: ' + JSON.stringify(timer()).slice(0, 120));
    A.__run(`pkpGrant(${JSON.stringify(id)}, 'focus.view_record_summary', { fields: ['state', 'mode', 'seconds-left', 'total-seconds', 'running', 'sessions-today', 'minutes-today'] }, '1.0.0')`); assert.ok(!timer().err && timer().total > 0, 'once allowed it shows the real timer');
    assert.equal(timer().ctl, false, 'and has no buttons until it may change the timer'); A.__run(`pkpGrant(${JSON.stringify(id)}, 'focus.update_specific_fields', { fields: ['running', 'command'] }, '1.0.0')`); assert.equal(timer().ctl, true, 'the buttons appear when it may');
    // the panel with code: off until the person turns it on; asks the app only through the permissions; a change only after a press
    const code = rec.panels.find(p => p.id === 'counter'); assert.equal(q(`pkjIsCode(${JSON.stringify(code)})`), true); assert.equal(q(`pkjAllowed(${JSON.stringify(id)}, ${JSON.stringify(code)})`), false, 'a panel with code does nothing until you turn it on');
    const ask = (m, a, o) => A.__run(`pkjCall(${JSON.stringify(id)}, 'counter', ${JSON.stringify(m)}, ${JSON.stringify(a)}, ${JSON.stringify(o || {})})`);
    const denied = J(await ask('table', ['tasks', ['title']])); assert.equal(denied.ok, false, 'no permission, no tasks: ' + JSON.stringify(denied).slice(0, 100));
    A.__run(`pkpGrant(${JSON.stringify(id)}, 'tasks.list_records', {}, '1.0.0'); pkpGrant(${JSON.stringify(id)}, 'tasks.view_record_summary', { fields: ['title', 'due-date'] }, '1.0.0'); pkpGrant(${JSON.stringify(id)}, 'tasks.create_record', {}, '1.0.0')`);
    const seen = J(await ask('table', ['tasks', ['title']])); assert.equal(seen.ok, true, 'allowed: it reads the titles'); assert.equal(J(await ask('table', ['tasks', ['title', 'notes']])).ok, false, 'but not a field that was not allowed');
    assert.equal(J(await ask('create', ['tasks', { title: 'x' }])).ok, false, 'a change without a press is refused'); assert.equal(J(await ask('create', ['tasks', { title: 'Added by the example panel' }], { active: true })).ok, true, 'after a press it works');
    assert.ok(A.S.tasks.some(t => t.title === 'Added by the example panel'), 'and the task is really there');
  } else if (f === 'example-drawing.json') {
    const rec = J(A.__run(`pksRec(${JSON.stringify(raw.id)})`)); assert.equal(rec.draw.palettes.length, 1); assert.equal(rec.draw.palettes[0].colors.length, 6); assert.equal(rec.draw.papers[0].bg, 'grid'); assert.equal(rec.draw.stencils[0].strokes.length, 9, 'the stencil keeps all of its strokes');
    assert.ok(J(A.__run(`pkdSummary(pksRec(${JSON.stringify(raw.id)}).draw)`)), 'the kit is described on the pack\'s screen');
    const html = A.__run(`pkeHtml(${JSON.stringify(raw.id)}, ${JSON.stringify(rec.panels[0].embed)})`); assert.ok(/<svg/.test(String(html)), 'the stencil panel draws the stencil');
    const none = J(A.__run(`pkApi(${JSON.stringify(raw.id)}).list('drawings')`)); assert.equal(none.ok, false, 'listing the drawings needs the permission');
    A.__run(`pkpGrant(${JSON.stringify(raw.id)}, 'drawings.list_records', {}, '1.0.0')`); assert.equal(J(A.__run(`pkApi(${JSON.stringify(raw.id)}).list('drawings')`)).ok, true);
  } else if (f === 'example-theme.json') {
    const t = J(A.S.settings.customThemes)[0]; assert.equal(t.name, 'Quiet glass'); assert.equal(t.base, 'glass', 'it is built on Glass');
    assert.deepEqual(Object.keys(t.look).sort(), ['draw', 'font', 'glass', 'kw', 'layout', 'sounds'], 'every part was kept');
    assert.equal(t.look.layout.sidebar, 'right'); assert.equal(t.look.font.lh, 110); assert.equal(t.look.sounds.done.length, 2); assert.equal(t.look.glass.wall.length, 3); assert.equal(t.look.kw.date, '#2e5be0'); assert.equal(t.look.draw.paper, 'dots');
  } else if (f === 'example-classes.json') {
    const hw = secs[0], ent = J(A.S.centries).find(e => e.sid === hw.id); assert.ok(ent && ent.title === 'Chapter 3 questions', 'the starter entry was added');
    assert.equal(J(hw.fields.find(x => x.name === 'Class').ref).to, 'classes', 'the class field points at Classes');
    A.__run(`S.school.push({ id: 'cls1', k: 'subject', name: 'History', short: '', room: 'H1', teacherId: '', color: '#4772fa', icon: '' })`);
    const e = A.S.centries.find(x => x.sid === hw.id); e.vals[hw.fields.find(x => x.name === 'Class').id] = 'classes/cls1'; e.vals[hw.fields.find(x => x.name === 'Due').id] = '2026-12-12'; A.flush();
    const act = J(hw.actions.find(a => a.id === 'to-classes')), go = () => J(A.__run(`pkaRun(S.csections.find(s => s.id === ${JSON.stringify(hw.id)}), S.centries.find(x => x.id === ${JSON.stringify(e.id)}), ${JSON.stringify(act)})`));
    assert.equal(go().ok, false, 'nothing happens until the person allows it');
    A.__run(`pkpGrant(${JSON.stringify(raw.id)}, 'tasks.create_record', {}, '1.0.0'); pkpGrant(${JSON.stringify(raw.id)}, 'tasks.link_records', {}, '1.0.0')`);
    const made = go(); assert.equal(made.ok, true, JSON.stringify(made)); const t = A.S.tasks.find(x => x.id === made.made);
    assert.deepEqual([t.title, t.due, t.kind, t.subjectId], ['Chapter 3 questions', '2026-12-12', 'homework', 'cls1'], 'a homework task of that class, as the documentation says');
  } else {
    const rev = secs[0], pk = J(A.__run(`pksRec(${JSON.stringify(raw.id)})`)); assert.ok(pk, 'the pack is recorded as installed');
    assert.equal((rev.actions || []).filter(a => a.op === 'link_record').length, 1, 'the link action is on the section');
    assert.equal(A.__run(`saSlotsOf(${JSON.stringify(raw.id)}).map(s => s.id).join()`), 'films', 'the pack declared its slot');
    assert.equal(A.__run(`saSlotTarget(${JSON.stringify(raw.id)}, 'slot:films')`) || '', '', 'until the person chooses a section, the slot means nothing: the pack never picks');
    const ents = J(A.S.centries).filter(e => e.sid === rev.id); assert.equal(ents.length, 1);
  }
}
console.log(`examples tests passed (${files.length} complete examples (formats 4 to 6): read without a complaint, the right format, the library's rules, and doing what the documentation says when added)`);
