// packs/a-level-revision-planner.json 1.1.0 (pack format 5): its optional link to the Classes timetable, tested as a person would use it. The real file is added to a real
// OpenTick (the app's own test harness, from OPENTICK_DIR) and each claim is checked: it reads with no warning and needs exactly format 5, a subject and an assessment
// can point at a class (and that costs no permission), the Subjects page shows lessons of the person's timetable only when they allow that, "Add as an exam in Classes"
// makes a task that Classes shows as an exam of that class (and only when allowed), nothing it does can change a lesson or a class, and the older, format 3 parts still work.
process.env.TZ = 'UTC';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, openTickDir } from '../scripts/lib/app.mjs';
const od = openTickDir(), { makeApp, clock } = await import(pathToFileURL(join(od, 'test', 'harness.mjs')).href);
const TEXT = readFileSync(join(ROOT, 'packs', 'a-level-revision-planner.json'), 'utf8'), RAW = JSON.parse(TEXT), ID = RAW.id;
const J = o => JSON.parse(JSON.stringify(o)), q = JSON.stringify;
clock.t = Date.UTC(2026, 11, 1, 10);
const A = makeApp(); A.win.innerHeight = 900; const run = c => J(A.__run(c));

/* ---------- 1. the file ---------- */
const r = A.packParse(TEXT); assert.deepEqual(J(r.warnings), [], 'OpenTick reads the whole pack as written'); const pack = J(r.pack);
assert.equal(RAW.format, 5); assert.equal(RAW.version, '1.1.0'); assert.equal(RAW.requires.app, '0.10.2'); assert.equal(A.packFormatNeeded(pack), 5, 'it needs format 5, and no more');
const sec = k => pack.sections.find(s => s.key === k), has = (s, k) => s.fields.find(f => f.key === k);
for (const k of ['subjects', 'assessments']) { const f = has(sec(k), 'class'); assert.equal(f.type, 'reference'); assert.equal(f.ref.to, 'classes', k + ': the class field points at Classes'); }
const asked = pack.permissions.sections.flatMap(s => s.capabilities.map(c => `${s.id}.${c.id}`)).sort();
assert.deepEqual(asked, ['buttons.add_buttons', 'lessons.list_records', 'lessons.view_record_summary', 'reminders.create_reminder', 'tasks.create_record', 'tasks.link_records'], 'exactly what the actions, the panel, the reminders and the pack’s quick buttons need');
assert.ok(pack.permissions.sections.every(s => s.capabilities.every(c => c.required === false)), 'every permission is optional');
assert.ok(!asked.some(k => /^(classes|periods)\./.test(k)) && !asked.some(k => /update_specific_fields|delete_records/.test(k)), 'it can never change or delete a class, a lesson or anything else');
assert.deepEqual(pack.permissions.sections.find(s => s.id === 'lessons').capabilities.find(c => c.id === 'view_record_summary').scope.fields.sort(), ['day', 'end', 'room', 'start', 'title'], 'lessons: only when, where and which class');
assert.equal(sec('subjects').related[0].show, 'all'); assert.equal(sec('subjects').related[0].target, 'lessons');
const ex = sec('assessments').actions.find(a => a.id === 'class-exam'); assert.equal(ex.op, 'create_record'); assert.equal(ex.target, 'tasks'); assert.equal(ex.map.kind, 'exam'); assert.equal(ex.map.class, '{class.ref}');
assert.ok(sec('assessments').actions.some(a => a.id === 'prep-task' && a.op === 'create_task'), 'the older action is still there, unchanged');

/* ---------- 2. installing it: nothing is allowed yet ---------- */
A.packInstall(pack, { kind: 'file' }); A.flush(); const secs = J(A.S.csections).filter(s => s.packId === ID); assert.equal(secs.length, 6, 'all six sections');
const asS = () => A.S.csections.find(s => s.packId === ID && s.name === 'Exams and deadlines'), subS = () => A.S.csections.find(s => s.packId === ID && s.name === 'Subjects');
const fld = (s, n) => s.fields.find(f => f.name === n);
assert.equal(fld(subS(), 'Class in your timetable').type, 'reference'); assert.equal(J(fld(asS(), 'Class in your timetable').ref).to, 'classes');
A.__run(`S.school.push({ id: 'per1', k: 'period', start: '08:00', end: '08:45', brk: false, label: 'P1' }, { id: 'sub1', k: 'subject', name: 'Physics', short: '', room: 'B2', teacherId: '', color: '#4772fa', icon: '' }, { id: 'les1', k: 'lesson', day: 2, periodId: 'per1', subjectId: 'sub1', room: 'B2', teacherId: '', week: 0 })`);
const mk = (s, title, vals) => { const e = { id: 'e' + Math.random().toString(36).slice(2, 8), sid: s.id, title, vals: {}, at: clock.t, up: clock.t }; for (const [k, v] of Object.entries(vals)) e.vals[fld(s, k).id] = v; A.S.centries.push(e); A.flush(); return e; };
const ph = mk(subS(), 'Physics', { 'Class in your timetable': 'classes/sub1' }), exam = mk(asS(), 'Paper 1', { Date: '2026-12-20', Subject: 'Physics', 'Class in your timetable': 'classes/sub1', Type: 'A-level exam', 'Paper or unit': 'Paper 1' });
assert.equal(run(`saResolve(${q('classes/sub1')}).label`), 'Physics', 'the class field resolves to the class');
const panel = () => A.__run(`pkpRelatedHtml(S.csections.find(s => s.id === ${q(subS().id)}), S.centries.find(e => e.id === ${q(ph.id)}))`);
assert.ok(!/Physics/.test(String(panel()).split('Your timetable')[1] || ''), 'before it is allowed, the panel shows no lessons');
const act = J(asS().actions.find(a => a.id === 'class-exam')), go = () => run(`pkaRun(S.csections.find(s => s.id === ${q(asS().id)}), S.centries.find(e => e.id === ${q(exam.id)}), ${q(act)})`);
const before = A.S.tasks.length, no = go(); assert.equal(no.ok, false, 'the button does nothing until tasks.create_record is allowed'); assert.equal(A.S.tasks.length, before);

/* ---------- 3. allowed: the panel and the exam task ---------- */
const grant = (key, scope = {}) => A.__run(`pkpGrant(${q(ID)}, ${q(key)}, ${q(scope)}, '1.1.0')`);
grant('lessons.list_records'); grant('lessons.view_record_summary', { fields: ['title', 'day', 'start', 'end', 'room'] });
const html = String(panel()), body = html.split('Your timetable')[1] || ''; assert.ok(/Physics/.test(body) && /08:00/.test(body) && /B2/.test(body), 'the timetable is shown beside the subject: ' + body.slice(0, 200));
grant('tasks.create_record'); grant('tasks.link_records');
const done = go(); assert.equal(done.ok, true, JSON.stringify(done)); const t = A.S.tasks.find(x => x.id === done.made); assert.ok(t, 'a task was made');
assert.equal(t.title, 'Exam: Physics — Paper 1'); assert.equal(t.due, '2026-12-20'); assert.equal(t.kind, 'exam', 'Classes shows it as an exam'); assert.equal(t.subjectId, 'sub1', 'of the class the assessment points at'); assert.deepEqual(J(t.tags), ['assessment']);
assert.equal(J(A.S.school.find(x => x.id === 'sub1')).name, 'Physics'); assert.equal(A.S.school.filter(x => x.k === 'lesson').length, 1, 'no class or lesson was changed');
// no class chosen: it still makes a plain exam task, never a guess
const e2 = mk(asS(), 'Paper 2', { Date: '2026-12-21', Subject: 'Physics' }), d2 = run(`pkaRun(S.csections.find(s => s.id === ${q(asS().id)}), S.centries.find(e => e.id === ${q(e2.id)}), ${q(act)})`);
assert.equal(d2.ok, true); const t2 = A.S.tasks.find(x => x.id === d2.made); assert.equal(t2.kind, 'exam'); assert.ok(!t2.subjectId, 'no class chosen, no class guessed');
// taking the permission back stops it again
A.__run(`pkpRevoke(${q(ID)}, 'tasks.create_record', 'test')`); const n = A.S.tasks.length; assert.equal(go().ok, false); assert.equal(A.S.tasks.length, n, 'revoked: nothing is made');

/* ---------- 4. the format 3 parts are as they were ---------- */
const old = sec('topics').actions.find(a => a.id === 'review-task'); assert.equal(old.op, 'create_task'); assert.ok(sec('topics').reminders.length === 1 && sec('assessments').reminders.length === 1, 'reminders are as they were');
console.log('a-level classes tests passed (format 5, class fields, timetable panel, exam task in Classes, nothing changed, permissions asked for and taken back)');
