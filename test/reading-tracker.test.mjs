// packs/reading-tracker.json, the pack that shows what 0.9.1 packs can do, tested as a person would use it: the real file is added to a real OpenTick (the app's own
// test harness, from OPENTICK_DIR), and every claim of its description is checked: the calculated percentage and the fields that appear and go away with the status,
// reminders, optional Tasks and Notes integration with permissions that are asked for one by one and cut down to what is needed, the activity history,
// and the pack's installation, permissions, reminders and data following the person to a second device through the real encrypted sync file.
process.env.TZ = 'UTC'; // the reminder times below are exact
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, openTickDir } from '../scripts/lib/app.mjs';
const od = openTickDir(), load = f => import(pathToFileURL(join(od, 'test', f)).href);
const { makeApp, fakeIndexedDB, clock } = await load('harness.mjs'), { davServer } = await load('dav-mock.mjs');
const TEXT = readFileSync(join(ROOT, 'packs', 'reading-tracker.json'), 'utf8'), RAW = JSON.parse(TEXT), ID = 'reading-tracker', SHA = 'cd'.repeat(32);
const PASS = 'correct horse battery staple', FILE = '/dav/OpenTick/opentick.json', srv = await davServer();
const dev = () => { const a = makeApp({ store: {}, indexedDB: fakeIndexedDB() }); Object.assign(a.Sync.cfg, { provider: 'webdav', auto: false, webdav: { url: srv.url(), folder: 'OpenTick', user: 'me', pass: 'secret' } }); return a; };
const sync = async (...ds) => { for (const d of ds) { await d.syncNow(true); assert.equal(d.Sync.state, 'ok', d.Sync.msg); } };
const J = o => (o === undefined ? undefined : JSON.parse(JSON.stringify(o))), same = (a, b, m) => assert.deepStrictEqual(J(a), J(b), m),  q = JSON.stringify, UTC = (y, m, d, h = 0, mi = 0) => Date.UTC(y, m - 1, d, h, mi), wait = ms => { clock.t += ms; };
const api = (d, m, ...a) => J(d.__run(`pkApi(${q(ID)}).${m}(...${q(a)})`));
const st = (d, key) => d.__run(`pkpState(pkpCap(${q(ID)}, ${q(key)}))`);
const SEC = `S.csections.find(s => s.packId === ${q(ID)})`;
const sec = d => d.S.csections.find(s => s.packId === ID), ent = (d, t) => d.S.centries.find(e => e.sid === sec(d).id && e.title === t), fld = (d, n) => sec(d).fields.find(f => f.name === n);
const calc = (d, t, n) => d.__run(`xfdFill(${SEC}, S.centries.find(e => e.id === ${q(ent(d, t).id)}), ${SEC}.fields.find(f => f.name === ${q(n)}))`);
const vis = (d, t, n) => d.__run(`xfdState(${SEC}, S.centries.find(e => e.id === ${q(ent(d, t).id)}).vals).vis[${q(fld(d, n).id)}]`);
const setVals = (d, t, v) => { const e = ent(d, t); for (const [k, x] of Object.entries(v)) { const f = fld(d, k); if (x === null) delete e.vals[f.id]; else e.vals[f.id] = x; } d.flush(); };
const pk = (d, from = clock.t, days = 14) => J(d.remEntries(from, from + days * 864e5)).filter(e => e.kind === 'pack');

/* ---------- 1. the file: what a person is asked to trust ---------- */
const A = dev(), B = dev(); clock.t = UTC(2026, 10, 8, 10);
const parsed = A.packParse(TEXT); same(J(parsed.warnings), [], 'OpenTick reads the whole pack as written: nothing is dropped or changed'); const pack = J(parsed.pack);
assert.equal(RAW.format, 2); assert.equal(A.__run(`packFormatNeeded(${q(pack)})`), 2); assert.equal(pack.id, ID); assert.ok(!/[<>]|javascript:|eval\(/.test(TEXT.replace(/"Children's"/g, '')), 'data only');
const s0 = pack.sections[0]; assert.equal(s0.actions.length, 4); assert.equal(s0.related.length, 2); assert.equal(s0.reminders.length, 3); assert.ok(s0.fields.length <= 24 && s0.entries.length === 3);
same(s0.fields.filter(f => f.visibleWhen || f.when).length > 0, true, 'conditional fields');
const asked = pack.permissions.sections.flatMap(s => s.capabilities.map(c => `${s.id}.${c.id}`)).sort();
same(asked, ['notes.create_record', 'notes.link_records', 'notes.view_record_summary', 'notes.view_relationships', 'reminders.create_reminder',
  'tasks.complete_record', 'tasks.create_record', 'tasks.link_records', 'tasks.search_records', 'tasks.view_record_summary', 'tasks.view_relationships'], 'exactly the permissions its actions, panels and reminders need');
assert.ok(pack.permissions.sections.every(s => s.capabilities.every(c => c.required === false)), 'every one of them is optional: the pack is fully usable with none');
const cap = (t, c) => pack.permissions.sections.find(s => s.id === t).capabilities.find(x => x.id === c);
same(cap('tasks', 'search_records').scope.fields, ['title'], 'it may search task TITLES only'); same(cap('tasks', 'view_record_summary').scope.fields, ['due-date', 'status', 'title'], 'and see title, status and due date');
assert.equal(cap('tasks', 'complete_record').scope.records, 'pack-created', 'it may tick off only the tasks it made itself');
for (const never of ['view_record_details', 'list_records', 'delete_own_records', 'update_specific_fields', 'reopen_record']) assert.ok(!asked.includes('tasks.' + never), 'never asks for ' + never);
assert.ok(!asked.some(k => /^(habits|projects|pack:)/.test(k)), 'nothing outside Tasks, Notes and its own reminders');
const f = k => s0.fields.find(x => x.key === k);
assert.equal(f('percentage-done').formula, 'min(100, round(100 * [pages-read] / [total-pages], 1))'); assert.equal(f('percentage-done').type, 'calculated'); assert.equal(f('percentage-done').fmt.style, 'percent');
for (const n of ['Author', 'ISBN', 'Series', 'Genre', 'Format', 'Reading status', 'Pages read', 'Total pages', 'Percentage done', 'Reading notes', 'Date started', 'Date finished', 'Finish by', 'Rating', 'Book link']) assert.ok(s0.fields.some(x => x.name === n), 'has the field ' + n);

/* ---------- 2. installing it from the library; the fields behave ---------- */
await A.vaultEnable(PASS, { local: true, backup: true, sync: true }, {}); await A.vDrain(); await sync(A);
await B.vaultJoin(JSON.parse(srv.files.get(FILE).body).vault, 'p', PASS, { local: false }); await sync(B);
A.packInstall(pack, { kind: 'library', code: 'QD6V-T1VX', sha256: SHA, size: TEXT.length }); A.flush();
assert.equal(A.S.packs.find(r => r.packId === ID).state, 'installed'); assert.equal(sec(A).entries === undefined, true); assert.equal(A.S.centries.filter(e => e.sid === sec(A).id).length, 3);
assert.equal(calc(A, 'Frankenstein', 'Percentage done'), '42.9%', '120 of 280 pages is worked out for you');
assert.equal(vis(A, 'Frankenstein', 'Pages read'), true); assert.equal(vis(A, 'Frankenstein', 'Rating'), false, 'no rating while it is being read'); assert.equal(vis(A, 'Frankenstein', 'Date finished'), false);
assert.equal(vis(A, 'Dracula', 'Pages read'), false, 'a book you only want to read has no progress yet'); assert.equal(vis(A, 'Dracula', 'Percentage done'), false); assert.equal(vis(A, 'Dracula', 'Finish by'), true);
assert.equal(vis(A, 'Pride and Prejudice', 'Rating'), true); assert.equal(vis(A, 'Pride and Prejudice', 'Date finished'), true); assert.equal(vis(A, 'Pride and Prejudice', 'Finish by'), false, 'nothing to finish by once it is finished');
assert.ok(calc(A, 'Pride and Prejudice', 'Percentage done').startsWith('100'), 'finished: 100%');
setVals(A, 'Frankenstein', { 'Pages read': 500 }); assert.ok(calc(A, 'Frankenstein', 'Percentage done').startsWith('100'), 'never over 100%, even if you type more pages than the book has');
setVals(A, 'Frankenstein', { 'Pages read': 120, 'Total pages': null }); assert.equal(calc(A, 'Frankenstein', 'Percentage done'), '', 'no total yet: nothing is shown (not 0%, not an error)');
setVals(A, 'Frankenstein', { 'Total pages': 280 });
setVals(A, 'Dracula', { 'Reading status': 'Reading', 'Total pages': 400, 'Pages read': 10 }); assert.equal(calc(A, 'Dracula', 'Percentage done'), '2.5%', 'the fields appear when the status changes'); setVals(A, 'Dracula', { 'Reading status': 'Want to read' }); assert.equal(vis(A, 'Dracula', 'Pages read'), false, 'and go away again, keeping what was typed'); assert.equal(ent(A, 'Dracula').vals[fld(A, 'Pages read').id], 10);
assert.ok(!Object.keys(ent(A, 'Frankenstein').vals).includes(fld(A, 'Percentage done').id), 'the percentage is never stored: every device works it out');
setVals(A, 'Dracula', { 'Total pages': null, 'Pages read': null });
assert.equal(sec(A).tpls.length, 4); same(sec(A).tpls.map(t => t.name), ['Paperback', 'Ebook', 'Audiobook', 'Reading it now']);

/* ---------- 3. reminders: nothing until it is allowed, then relative to the date, repeating, and in the person's hands ---------- */
setVals(A, 'Frankenstein', { 'Finish by': '2026-10-20' });
assert.equal(pk(A).length, 0, 'the pack has not been allowed to remind you, so it does not');
A.__run(`pkpGrant(${q(ID)}, 'reminders.create_reminder', {}, '1.0.0')`);
let es = pk(A); same(es.filter(e => e.rid === 'finish-by').map(e => e.at).sort(), [UTC(2026, 10, 19, 9), UTC(2026, 10, 20, 9)], 'a day before and on the day, at 09:00'); assert.ok(es.every(e => e.title === 'Finish Frankenstein'));
assert.ok(!es.some(e => e.rid === 'read-a-little' || e.rid === 'weekly-check-in'), 'the daily and weekly nudges are off until you turn them on');
setVals(A, 'Frankenstein', { 'Reading status': 'Paused' }); assert.equal(pk(A).length, 0, 'paused: no reminders'); setVals(A, 'Frankenstein', { 'Reading status': 'Reading' });
setVals(A, 'Dracula', { 'Finish by': '2026-10-15' }); assert.equal(pk(A).filter(e => e.title === 'Finish Dracula').length, 2, 'a book you want to read can have a date too'); setVals(A, 'Dracula', { 'Finish by': null });
setVals(A, 'Frankenstein', { 'Date started': '2026-10-05' });
A.__run(`pkrSet(${q(ID)}, ${q(ent(A, 'Frankenstein').id)}, 'read-a-little', { on: true })`); es = pk(A).filter(e => e.rid === 'read-a-little'); assert.ok(es.length >= 7 && es.every(e => e.title === 'Read a little of Frankenstein' && new Date(e.at).getUTCHours() === 20), 'switched on for this book: every evening at 20:00');
setVals(A, 'Frankenstein', { 'Reading status': 'Finished', 'Date finished': '2026-10-10' }); es = pk(A).filter(e => e.rid === 'read-a-little'); assert.ok(es.length >= 1 && es.every(e => e.at <= UTC(2026, 10, 10, 23, 59)), 'and it stops when you finish the book');
setVals(A, 'Frankenstein', { 'Reading status': 'Reading', 'Date finished': null });
A.__run(`pkrSet(${q(ID)}, '', 'weekly-check-in', { on: true })`); es = pk(A).filter(e => e.rid === 'weekly-check-in'); same(es.map(e => e.at), [UTC(2026, 10, 11, 18), UTC(2026, 10, 18, 18)], 'one check-in for the whole section on Sunday evenings'); assert.ok(es.every(e => e.title === 'Reading check-in'));
A.__run(`pkrSet(${q(ID)}, '', 'weekly-check-in', { on: false })`);
const once = A.__run(`pkrRemindMe(${SEC}, S.centries.find(e => e.id === ${q(ent(A, 'Dracula').id)}), '2026-10-09T08:00', 'Collect it from the library')`); assert.ok(once, 'you can add a reminder of your own to a book');
assert.ok(pk(A).some(e => e.title === 'Collect it from the library'));

/* ---------- 4. Tasks and Notes integration: refused by default, allowed one permission at a time, cut down to what is needed ---------- */
wait(1000); const own = A.newTask({ title: 'Buy milk', notes: 'private: two litres', due: '2026-10-09', tags: ['home'], priority: 2 }), lib = A.newTask({ title: 'Return the library book', due: '2026-10-12' }); A.S.tasks.push(own, lib); A.flush();
const run = (id, e = 'Frankenstein', d = A) => J(d.__run(`pkaRun(${SEC}, S.centries.find(e => e.id === ${q(ent(d, e).id)}), ${q(J(sec(d).actions.find(a => a.id === id)))})`));
const T0 = A.S.tasks.length; let r = run('reading-task'); assert.equal(r.ok, false); assert.ok(r.missing.includes('tasks.create_record'), 'refused, and it says which permission is missing: ' + JSON.stringify(r)); assert.equal(A.S.tasks.length, T0);
assert.equal(api(A, 'search', 'tasks', 'milk').ok, false, 'it cannot even look at your tasks'); assert.ok(J(A.S.pkact).some(e => !e.ok && e.cap === 'tasks.create_record'), 'the refusal is in the activity list');
// (the install screen is drawn on a device that has not decided anything yet)
const block = dev().__run(`pkpInstallBlock(${q(pack)})`); const ticks = [...block.matchAll(/data-pkp="([^"]+)"( checked)?/g)].map(m => [m[1], !!m[2]]);
assert.equal(ticks.length, asked.length); same(ticks.filter(t => t[1]), [], 'on the install screen nothing is ticked: every permission is the person\'s choice');
const words = block.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
for (const t of ['Nothing is allowed unless you tick it', 'A pack that does not get a permission still installs', 'It never gets your whole task list', 'Search tasks', 'Fields: title', 'Fields: due date, status, title', 'Records: only ones this pack made', 'It cannot read or change the ones you already have']) assert.ok(words.includes(t), 'the install screen says, in plain words: ' + t);
assert.equal((words.match(/Optional/g) || []).length, asked.length, 'and marks every permission optional');
A.__run(`pkpApplyDecisions(${q(pack)}, ${q(Object.fromEntries(asked.map(k => [k, true])))})`); A.flush();
for (const k of asked) assert.equal(st(A, k), 'granted', k);
r = run('reading-task'); assert.equal(r.ok, true, JSON.stringify(r)); const mine = A.S.tasks.find(t => t.title === 'Read Frankenstein'); assert.ok(mine, 'the task was made');
assert.equal(mine.due, '2026-10-20', 'with the finish-by date'); assert.equal(mine.notes, 'Mary Shelley'); same(mine.tags, ['reading']); same(api(A, 'links', ent(A, 'Frankenstein').id, 'tasks').ids, [mine.id], 'and linked to the book');
assert.equal(api(A, 'summary', 'tasks', mine.id).record.title, 'Read Frankenstein'); same(Object.keys(api(A, 'summary', 'tasks', mine.id).record).sort(), ['due-date', 'id', 'status', 'title'], 'the panel sees title, status and due date and nothing else');
assert.equal(api(A, 'summary', 'tasks', mine.id, ['title', 'tags']).ok, false, 'not the tags'); assert.equal(api(A, 'details', 'tasks', mine.id).ok, false, 'not the notes'); assert.equal(api(A, 'list', 'tasks').ok, false); assert.equal(api(A, 'remove', 'tasks', mine.id).ok, false, 'it cannot delete');
same(api(A, 'search', 'tasks', 'milk').records, [{ id: own.id, title: 'Buy milk' }], 'searching your tasks gives titles only: not the notes, the date or the tags');
assert.equal(api(A, 'link', ent(A, 'Frankenstein').id, 'tasks', lib.id).ok, true, 'you can link a task you already have');
r = run('finish-tasks'); assert.equal(r.ok, true); assert.equal(r.changed, 1, 'only the task it made was ticked off'); assert.equal(A.S.tasks.find(t => t.id === mine.id).status, 'done'); assert.equal(A.S.tasks.find(t => t.id === lib.id).status, 'open', 'your own task was not touched, even though it is linked');
assert.ok(J(A.S.pkact).some(e => !e.ok && e.cap === 'tasks.complete_record'), 'and the attempt is in the activity list');
const N0 = A.S.notes.length; r = run('reading-note'); assert.equal(r.ok, true, JSON.stringify(r)); const nt = A.S.notes.find(n => n.title === 'Notes on Frankenstein'); assert.ok(nt); same(api(A, 'links', ent(A, 'Frankenstein').id, 'notes').ids, [nt.id]);
assert.equal(api(A, 'search', 'notes', 'x').ok, false, 'it may add a note but not read your notes'); assert.equal(A.S.notes.length, N0 + 1);
const act = J(A.S.pkact); assert.ok(act.filter(e => e.ok).length >= 4 && act.every(e => e.packId === ID || !e.packId)); const blob = JSON.stringify(act); assert.ok(!/Buy milk|two litres|Return the library book|Mary Shelley/.test(blob), 'the activity list holds no contents');
const undoable = act.find(e => e.ok && e.op === 'create' && e.target === 'tasks'); assert.ok(undoable, 'creating a task is in the activity list');
const rel = A.__run(`pkpRelatedHtml(${SEC}, S.centries.find(e => e.id === ${q(ent(A, 'Frankenstein').id)}))`); assert.ok(/Reading tasks/.test(rel) && /Read Frankenstein/.test(rel), 'the "Reading tasks" panel lists it'); assert.ok(!/private: two litres/.test(rel));
A.__run(`pkpRevoke(${q(ID)}, 'tasks.create_record')`); assert.equal(run('reading-task').ok, false, 'turned off: refused on the very next press'); A.__run(`pkpGrant(${q(ID)}, 'tasks.create_record', {}, '1.0.0')`);
A.flush();

/* ---------- 5. the second device: the pack, its permissions, its reminders, its data and its history follow the person ---------- */
await sync(A, B); await sync(B, A);
const rec = B.S.packs.find(r => r.packId === ID); assert.ok(rec && rec.state === 'installed' && rec.version === '1.0.0', 'installed on the other device'); same(J(rec.source), { kind: 'library', code: 'QD6V-T1VX', sha256: SHA, size: TEXT.length });
assert.equal(B.S.centries.filter(e => e.sid === sec(B).id).length, 3, 'with its entries'); assert.equal(calc(B, 'Frankenstein', 'Percentage done'), '42.9%', 'the percentage is worked out on this device too');
for (const k of asked.filter(k => !k.startsWith('reminders.'))) assert.equal(st(B, k), 'granted', 'the decision was synced: ' + k);
assert.equal(st(B, 'reminders.create_reminder'), 'granted'); assert.equal(B.S.tasks.filter(t => t.title === 'Read Frankenstein').length, 1, 'the task exists once: the activity was synced, the action was not run again'); assert.equal(B.S.notes.filter(n => n.title === 'Notes on Frankenstein').length, 1);
same(J(B.S.pkact).map(e => e.id).sort(), J(A.S.pkact).map(e => e.id).sort(), 'the same activity history on both');
assert.equal(B.__run('pkpUnconfirmed()'), true, 'a device that joins after the permissions were decided asks the person to confirm them once');
assert.ok(!pk(B).some(e => e.rid === 'finish-by'), 'until then nothing the pack declared runs on it: no reminders'); assert.equal(run('reading-task', 'Dracula', B).ok, false, 'and its buttons are refused');
assert.equal(B.S.tasks.filter(t => t.title === 'Read Dracula').length, 0); assert.equal(pk(B).filter(e => e.title === 'Collect it from the library').length, 1, 'what the person set up themselves keeps working');
B.__run('pkpConfirmDevice()'); B.flush(); assert.equal(B.__run('pkpUnconfirmed()'), false);
// the link between a book and its task is part of the book, so it arrived too, and "made by this pack" is known here from the synced history
same(api(B, 'links', ent(B, 'Frankenstein').id, 'tasks').ids.sort(), [lib.id, mine.id].sort(), 'the links from the book to its tasks arrived on the other device'); same(api(B, 'links', ent(B, 'Frankenstein').id, 'notes').ids, [nt.id]);
assert.equal(api(B, 'summary', 'tasks', mine.id).record.status, 'done', 'and the task shows what was done on the first device'); assert.ok(/Read Frankenstein/.test(B.__run(`pkpRelatedHtml(${SEC}, S.centries.find(e => e.id === ${q(ent(B, 'Frankenstein').id)}))`)), 'the panel lists it here too');
assert.equal(api(B, 'complete', 'tasks', mine.id).ok, true, 'the task the pack made on the first device counts as its own here (who made it travels with the history)'); assert.equal(api(B, 'complete', 'tasks', lib.id).ok, false, 'a task the pack did not make is still refused on this device'); assert.equal(B.S.tasks.find(t => t.id === lib.id).status, 'open');
const eB = pk(B); assert.ok(eB.some(e => e.rid === 'finish-by' && e.title === 'Finish Frankenstein'), 'the reminders are there'); assert.ok(eB.some(e => e.title === 'Collect it from the library'), 'including the one you added yourself'); assert.ok(!eB.some(e => e.rid === 'weekly-check-in'), 'and what you switched off is off');
await sync(B, A); await sync(A, B); const nAct = B.S.pkact.length; // (B's refused button and its confirmation are events of their own, now shared)
assert.equal(A.S.pkact.length, nAct, 'both devices have the same number of events'); assert.ok(J(A.S.pkact).some(e => e.op === 'confirm-device') || J(B.S.pkact).some(e => e.op === 'confirm-device'), 'confirming the device is in the history');
for (let i = 0; i < 3; i++) { await sync(B, A); await sync(A, B); } assert.equal(B.S.pkact.length, nAct, 'syncing again never repeats an event'); assert.equal(A.S.pkact.length, nAct); assert.equal(A.S.tasks.filter(t => t.title === 'Read Frankenstein').length, 1);
wait(3000); setVals(B, 'Frankenstein', { 'Pages read': 150 }); await sync(B, A); assert.equal(calc(A, 'Frankenstein', 'Percentage done'), '53.6%', 'progress typed on one device shows on the other');
wait(3000); B.__run(`pkpRevoke(${q(ID)}, 'tasks.create_record')`); B.flush(); await sync(B, A); assert.equal(st(A, 'tasks.create_record'), 'revoked', 'turned off on one device, off on both'); assert.equal(run('reading-task').ok, false, 'and refused on the other');
const dismissed = pk(B).find(e => e.rid === 'finish-by'); B.__run(`pkrAckOcc(${q(dismissed)}, 'd')`); await sync(B, A); assert.ok(!pk(A).some(e => e.key === dismissed.key), 'a reminder dismissed on one device is dismissed on the other');
const sealed = String(srv.files.get(FILE).body); assert.ok(sealed.length > 2000, 'the cloud file has the whole account in it');
assert.ok(/Frankenstein/.test(JSON.stringify(A.S.centries)) && /Buy milk/.test(JSON.stringify(A.S.tasks)), '(the words searched for really are in the data)'); assert.ok(!/Frankenstein|reading-tracker|Mary Shelley|Buy milk|two litres|QD6V/.test(sealed), 'but not in the cloud file: everything is sealed');
wait(3000); assert.equal(B.__run(`pksSetState(${q(ID)}, 'disabled')`), true); B.flush(); await sync(B, A); assert.equal(A.S.packs.find(r => r.packId === ID).state, 'disabled'); assert.equal(A.S.centries.filter(e => e.sid === sec(A).id).length, 3, 'switching it off deletes nothing');
wait(3000); A.__run(`pksSetState(${q(ID)}, 'installed')`); A.flush(); await sync(A, B);
wait(3000); assert.ok(await B.__run(`pksRemove(${q(ID)}, false)`)); B.flush(); await sync(B, A); assert.equal(A.S.packs.find(r => r.packId === ID).state, 'removed'); assert.equal(A.S.centries.filter(e => e.sid === sec(A).id).length, 3, 'removing the pack keeps the books');
assert.ok(ent(A, 'Frankenstein') && A.S.tasks.find(t => t.title === 'Read Frankenstein'), 'and the task it made');

srv.server.close();
console.log('Reading tracker: it reads with no warnings, asks for 11 optional permissions cut down to titles, summaries and its own tasks, works out the percentage, shows fields by status, reminds only when allowed, links to Tasks and Notes through permissions, and follows a second device (pack, permissions, reminders, data, history)');
