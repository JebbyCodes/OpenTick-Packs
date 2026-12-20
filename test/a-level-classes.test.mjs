// packs/a-level-revision-planner.json 1.3.0 (pack format 6): it takes its subjects from Classes, and its optional link to the Classes timetable, tested as a person would use it. The real file is added to a real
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
assert.equal(RAW.format, 6); assert.equal(RAW.version, '1.3.0'); assert.equal(RAW.requires.app, '0.11.0'); assert.equal(A.packFormatNeeded(pack), 6, 'it needs format 6 (keep in step), and no more');
const sec = k => pack.sections.find(s => s.key === k), has = (s, k) => s.fields.find(f => f.key === k);
for (const k of ['subjects', 'assessments']) { const f = has(sec(k), 'class'); assert.equal(f.type, 'reference'); assert.equal(f.ref.to, 'classes', k + ': the class field points at Classes'); }
const asked = pack.permissions.sections.flatMap(s => s.capabilities.map(c => `${s.id}.${c.id}`)).sort();
assert.deepEqual(asked, ['buttons.add_buttons', 'classes.list_records', 'classes.view_record_summary', 'lessons.link_records', 'lessons.search_records', 'lessons.view_record_summary', 'lessons.view_relationships', 'notes.link_records', 'notes.search_records', 'notes.view_record_summary', 'notes.view_relationships', 'reminders.create_reminder', 'tasks.create_record', 'tasks.link_records', 'tasks.search_records', 'tasks.view_record_summary', 'tasks.view_relationships'], 'exactly what the actions, the panel, the reminders and the pack’s quick buttons need');
assert.ok(pack.permissions.sections.every(s => s.capabilities.every(c => c.required === false)), 'every permission is optional');
assert.ok(!asked.some(k => /^periods\./.test(k)) && !asked.some(k => /^classes\.(?!list_records|view_record_summary)/.test(k)) && !asked.some(k => /update_specific_fields|delete_records/.test(k)), 'it only ever READS Classes: it can never change or delete a class, a lesson or anything else');
assert.deepEqual(pack.permissions.sections.find(s => s.id === 'lessons').capabilities.find(c => c.id === 'view_record_summary').scope.fields.sort(), ['class', 'day', 'end', 'period', 'room', 'start', 'teacher', 'title', 'week'], 'lessons: only when, where, which class and who teaches it');
assert.equal(sec('subjects').related[0].target, 'lessons', 'the Subjects page shows the lessons linked to a subject');
const ex = sec('assessments').actions.find(a => a.id === 'class-exam'); assert.equal(ex.op, 'create_record'); assert.equal(ex.target, 'tasks'); assert.equal(ex.map.kind, 'exam'); assert.equal(ex.map.class, '{class.ref}');
assert.ok(sec('assessments').actions.some(a => a.id === 'prep-task' && a.op === 'create_record'), 'the preparation-task action is still there');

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
assert.ok(!/Physics/.test(String(panel()).split('Linked timetable lessons')[1] || ''), 'before it is allowed, the panel shows no lessons');
const act = J(asS().actions.find(a => a.id === 'class-exam')), go = () => run(`pkaRun(S.csections.find(s => s.id === ${q(asS().id)}), S.centries.find(e => e.id === ${q(exam.id)}), ${q(act)})`);
const before = A.S.tasks.length, no = go(); assert.equal(no.ok, false, 'the button does nothing until tasks.create_record is allowed'); assert.equal(A.S.tasks.length, before);

/* ---------- 3. allowed: the panel and the exam task ---------- */
const grant = (key, scope = {}) => A.__run(`pkpGrant(${q(ID)}, ${q(key)}, ${q(scope)}, '1.3.0')`);
grant('lessons.view_record_summary', { fields: ['class', 'day', 'end', 'period', 'room', 'start', 'teacher', 'title', 'week'] }); grant('lessons.link_records'); grant('lessons.view_relationships'); assert.equal(run(`pkApi(${q(ID)}).link(${q(ph.id)}, 'lessons', 'les1').ok`), true, 'a lesson can be linked to the subject');
const html = String(panel()), body = html.split('Linked timetable lessons')[1] || ''; assert.ok(/Physics/.test(body) && /08:00/.test(body) && /B2/.test(body), 'the timetable is shown beside the subject: ' + body.slice(0, 200));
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
const old = sec('topics').actions.find(a => a.id === 'review-task'); assert.equal(old.op, 'create_record'); assert.ok(sec('topics').reminders.length === 1 && sec('assessments').reminders.length === 1, 'reminders are as they were');

/* ---------- 5. subjects come from Classes (format 6: keep in step) ---------- */
assert.equal(sec('subjects').sync.length, 1); assert.equal(sec('subjects').sync[0].from, 'classes'); assert.equal(sec('subjects').sync[0].into, 'class');
for (const k of ['topics', 'sessions', 'assessments']) { assert.equal(sec(k).sync[0].via, 'class', k + ': its Subject follows the class it points at'); assert.equal(sec(k).sync[0].map.subject, '{title}'); }
const subjects = () => J(A.S.centries).filter(e => e.sid === subS().id), subTitles = () => subjects().map(e => e.title).sort();
// (the Physics entry made by hand above already points at its class, so no second one is made)
A.__run(`S.school.push({ id: 'sub2', k: 'subject', name: 'Chemistry', short: 'CH', room: 'L4', teacherId: '', color: '#34b36b', icon: '' }, { id: 'sub3', k: 'subject', name: 'Maths', short: 'MA', room: 'B7', teacherId: '', color: '#e5484d', icon: '' }); 0`);
assert.equal(A.__run('pksyAuto()'), 0, 'before the permission is given it reads nothing and makes nothing'); assert.ok(!subTitles().includes('Chemistry'));
grant('classes.list_records'); grant('classes.view_record_summary', { fields: ['title', 'room', 'teacher'] });
A.__run('PKSY_SIG = {}; 0'); assert.ok(A.__run('pksyAuto()') >= 2, 'allowed: it makes a subject for each class that has none');
assert.ok(subTitles().includes('Chemistry') && subTitles().includes('Maths'), 'Chemistry and Maths came from Classes: ' + subTitles());
assert.equal(subjects().filter(e => e.title === 'Physics').length, 1, 'the Physics entry you made yourself already points at that class, so it is reused, not doubled: ' + subTitles());
const chem = subjects().find(e => e.title === 'Chemistry'); assert.equal(chem.vals[fld(subS(), 'Usual room').id], 'L4', 'its room came with it'); assert.equal(chem.vals[fld(subS(), 'Class in your timetable').id], 'classes/sub2');
// a topic that points at a class gets its subject from it, and follows a rename
const tpS = () => A.S.csections.find(s => s.packId === ID && s.name === 'Topic tracker'), tp = mk(tpS(), 'Organic chemistry', { 'Class or subject in Classes': 'classes/sub2' });
A.__run('PKSY_SIG = {}; pksyAuto(); 0'); assert.equal(J(A.S.centries.find(e => e.id === tp.id)).vals[fld(tpS(), 'Subject').id], 'Chemistry', 'the topic’s subject comes from its class');
A.__run(`S.school.find(r => r.id === 'sub2').name = 'Chemistry (OCR)'; 0`); A.__run('pksyAuto()'); assert.equal(J(A.S.centries.find(e => e.id === tp.id)).vals[fld(tpS(), 'Subject').id], 'Chemistry (OCR)', 'a rename follows');
assert.equal(A.S.school.filter(x => x.k === 'subject').length, 3, 'Classes itself was never changed'); assert.ok(J(A.S.pkact).filter(e => e.packId === ID && e.target === 'classes').every(e => !/Chemistry|L4/.test(JSON.stringify(e))), 'the activity list holds no contents');
// taking the permission back stops it
A.__run(`pkpRevoke(${q(ID)}, 'classes.view_record_summary', 'test')`); A.__run(`S.school.push({ id: 'sub4', k: 'subject', name: 'Biology', short: '', room: '', teacherId: '', color: '#4772fa', icon: '' }); PKSY_SIG = {}; 0`); A.__run('pksyAuto()'); assert.ok(!subTitles().includes('Biology'), 'revoked: no new subject');
console.log('a-level classes tests passed (format 6, subjects from Classes, class fields, timetable panel, exam task in Classes, nothing changed, permissions asked for and taken back)');
