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
const FORMAT = { 'example-references.json': 4, 'example-slots.json': 4, 'example-classes.json': 5 }; // the format each example needs: no more, no less
assert.deepEqual(files, Object.keys(FORMAT).sort(), 'every example is tested (add new ones here)');
const J = o => JSON.parse(JSON.stringify(o));

for (const f of files) {
  const text = readFileSync(join(dir, f), 'utf8'), raw = JSON.parse(text), A = makeApp(); A.win.innerHeight = 900;
  const r = A.packParse(text); assert.deepEqual(J(r.warnings), [], `${f}: OpenTick reads the whole example as written`);
  assert.equal(raw.format, FORMAT[f], f + ` is a format ${FORMAT[f]} example`); assert.equal(A.packFormatNeeded(r.pack), FORMAT[f], f + ` really needs format ${FORMAT[f]} (and no more)`);
  const rules = inspectPack(`packs/${raw.id}.json`, Buffer.from(text), tools.parse, { formatNeeded: tools.formatNeeded, appVersion: tools.version });
  assert.deepEqual(rules.errors, [], `${f}: the library's rules pass it`);
  A.packInstall(r.pack, { kind: 'file' }); A.flush();
  const secs = J(A.S.csections).filter(s => s.packId === raw.id); assert.equal(secs.length, raw.sections.length, f + ': every section was added');
  if (f === 'example-references.json') {
    const people = secs.find(s => s.name === 'People'), films = secs.find(s => s.name === 'Films'), ents = J(A.S.centries);
    const pe = ents.filter(e => e.sid === people.id), fe = ents.filter(e => e.sid === films.id), dirId = films.fields.find(x => x.name === 'Director').id, castId = films.fields.find(x => x.name === 'Cast').id;
    assert.equal(films.fields.find(x => x.id === dirId).type, 'reference'); assert.equal(pe.length, 3); assert.equal(fe.length, 2);
    const first = fe.find(e => e.title === 'First Light'), title = ref => A.__run(`(() => { const r = saResolve(${JSON.stringify(ref)}); return r.state === 'ok' ? r.label : r.state; })()`);
    assert.equal(title(first.vals[dirId]), 'Ada Example', 'the director points at the real person entry, not at text');
    assert.deepEqual([...first.vals[castId]].map(title).sort(), ['Ben Sample', 'Cleo Demo'], 'a multi reference points at every person in the list');
    assert.ok(!/^@/.test(String(first.vals[dirId])), 'the “@people/ada” of the file became a live reference when the pack was added');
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
console.log(`examples tests passed (${files.length} complete examples (format 4 and 5): read without a complaint, the right format, the library's rules, and doing what the documentation says when added)`);
