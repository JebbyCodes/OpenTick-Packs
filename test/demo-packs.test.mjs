// The demo packs made by OpenTick (the themes, the quick buttons, the extra task fields, the project board, the recipe box, the two icon sets and the two bundles),
// each added to a real OpenTick (the app's own test harness, from OPENTICK_DIR) and checked against what its description says. A pack in the library that only
// passes the rules but does not do what it claims is the worse kind of broken, so these look at the result a person would see.
process.env.TZ = 'UTC';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, openTickDir } from '../scripts/lib/app.mjs';
const od = openTickDir(), { makeApp, clock } = await import(pathToFileURL(join(od, 'test', 'harness.mjs')).href);
const J = o => (o === undefined ? undefined : JSON.parse(JSON.stringify(o))), q = JSON.stringify;
const text = id => readFileSync(join(ROOT, 'packs', id + '.json'), 'utf8'), raw = id => JSON.parse(text(id));
const fresh = () => { const A = makeApp(); A.win.innerHeight = 900; return A; };
const add = (A, id) => { const r = A.packParse(text(id)); assert.deepEqual(J(r.warnings), [], id + ': OpenTick reads the whole pack as written'); const out = A.packInstall(r.pack, { kind: 'file' }); A.flush(); return { pack: r.pack, out }; };
clock.t = Date.UTC(2026, 10, 30, 10);

/* ---------- every demo pack is the format it says, and asks for nothing it does not use ---------- */
const DEMO = ['high-contrast', 'studio-themes', 'terminal-themes', 'planning-fields', 'quick-capture', 'project-board', 'recipe-box', 'soft-icons', 'food-icons'];
{
  const A = fresh();
  for (const id of DEMO) {
    const p = raw(id); assert.equal(p.format, 3, id); assert.equal(p.requires.app, '0.10.0', id); assert.equal(A.packFormatNeeded(A.packParse(text(id)).pack), 3, id + ' really uses format 3');
    assert.ok(!/<[a-z!\/]|javascript:|eval\(|url\(\s*['"]?https?:/i.test(text(id).replace(/<\/?svg|<path|<circle|<rect|<g[ >]|<ellipse|<line|<polyline|<polygon/g, '')), id + ': data only, nothing fetched from anywhere');
  }
}

/* ---------- themes: the contrast each description promises, checked with arithmetic ---------- */
const lum = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const worst = (v, fgs) => Math.min(...fgs.flatMap(f => ['--bg', '--side', '--card', '--hover'].map(b => ratio(v[f], v[b]))));
for (const [id, min, n] of [['high-contrast', 7, 2], ['studio-themes', 4.5, 3], ['terminal-themes', 4.5, 3]]) {
  const p = raw(id); assert.equal(p.themes.length, n, id + ' has ' + n + ' themes');
  for (const t of p.themes) {
    const v = t.vars, w = worst(v, ['--text', '--muted', '--acc', '--red', '--p1', '--p2', '--p3']);
    assert.ok(w >= min, `${id} / ${t.name}: every text colour is at least ${min}:1 on every surface (the worst is ${w.toFixed(2)})`);
    assert.ok(ratio(v['--text'], v['--sel']) >= min && ratio(v['--on-acc'], v['--acc']) >= min, `${t.name}: selected rows and the main button are readable`);
    assert.ok(['light', 'dark'].includes(t.base), t.name + ' says whether it is light or dark');
    assert.equal(lum(v['--bg']) < 0.18, t.base === 'dark', `${t.name}: the background is as ${t.base} as it says`);
  }
}
for (const id of ['high-contrast', 'studio-themes', 'terminal-themes']) {
  const A = fresh(), { out, pack } = add(A, id); assert.equal(out.themes, pack.themes.length, id + ': every theme is added');
  for (const t of raw(id).themes) {
    const slug = t.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''), c = A.customTheme('custom:' + slug);
    assert.ok(c, t.name + ' can be chosen'); assert.equal(c.pack, id); assert.equal(c.opts.length, t.options.length, t.name + ': its options are there');
    const scoped = A.__run(`themeScope(${q(c.css)}, ${q(c.id)})`), root = `html:root[data-custom="${c.id}"]`;
    const heads = [...scoped.matchAll(/(?:^|\})\s*([^{}@]+)\{/g)].flatMap(m => m[1].split(',').map(x => x.trim())).filter(Boolean);
    assert.ok(heads.length >= 2, t.name + ': it has rules of its own'); assert.ok(heads.every(h => h.startsWith(root)), t.name + ': every rule applies only while it is the chosen theme (none escapes into other themes): ' + heads.filter(h => !h.startsWith(root)).join(' | '));
    const css = c.css;
    for (const o of t.options) { if (o.type === 'toggle' || o.type === 'range') assert.ok(css.includes('--opt-' + o.id) || css.includes('data-opt-' + o.id), `${t.name}: the "${o.label}" option is used by the theme's rules`); }
  }
}
{ // the high contrast option that matters most is on by default
  const t = raw('high-contrast').themes[0], f = t.options.find(o => o.id === 'focus'); assert.ok(f.def >= 2 && f.min >= 2, 'keyboard focus is never thinner than 2px'); assert.match(t.css, /:focus-visible/);
}

/* ---------- planning fields: the box on a task, the calculation, the field that shows only when it matters ---------- */
{
  const A = fresh(), { out } = add(A, 'planning-fields'); assert.deepEqual(J(out.extra).sort(), ['extra fields on notes', 'extra fields on tasks']);
  assert.equal(A.pkxActive('tasks').length, 0, 'nothing is drawn until the person allows it'); A.pkpGrant('planning-fields', 'tasks.extend_fields', {}, '1.0.0'); A.pkpGrant('planning-fields', 'notes.extend_fields', {}, '1.0.0');
  assert.equal(A.pkxActive('tasks').length, 1); assert.equal(A.pkxActive('notes').length, 1);
  const t = A.S.tasks[0]; t.pf = { 'planning-fields:planning': { estimate: 90, energy: 'High' } };
  const row = A.pkxRow('tasks', t); assert.match(row, />90 min</, 'the estimate is on the task’s line, with its unit'); assert.match(row, />High</, 'and so is the energy');
  const calc = (id, vals) => A.__run(`(() => { const a = pkxActive('tasks')[0], f = a.s.fields.find(x => x.id === ${q(id)}); return xfdFill(a.s, { vals: ${q(vals)} }, f); })()`);
  const vis = (id, vals) => A.__run(`xfdState(pkxActive('tasks')[0].s, ${q(vals)}).vis[${q(id)}]`);
  assert.equal(calc('hours', { estimate: 90 }), '1.5 h', '90 minutes is worked out as 1.5 hours'); assert.equal(calc('hours', {}), '', 'no estimate yet: nothing is shown, not 0 and not an error');
  assert.equal(vis('waiting-for', {}), false, '“Waiting for” is out of the way…'); assert.equal(vis('waiting-for', { waiting: true }), true, '…until “Waiting on someone” is ticked');
  const nf = J(A.pksRec('planning-fields').ext.find(d => d.target === 'notes').fields.map(f => f.name)); assert.deepEqual(nf, ['Who was there', 'What was decided', 'Follow up by'], 'notes get a Meeting box');
  assert.equal(A.pkxCleanPf(J(t.pf)) && Object.keys(A.pkxCleanPf(J(t.pf)))[0], 'planning-fields:planning', 'what is typed is kept');
}

/* ---------- quick capture: five buttons, one small section, nothing runs until it is allowed ---------- */
{
  const A = fresh(), { out } = add(A, 'quick-capture'); assert.deepEqual(J(out.extra), ['5 quick buttons']); assert.equal(A.S.csections.filter(x => x.packId === 'quick-capture').length, 1, 'the Ideas section comes with it');
  const shown = () => J(A.qbItems().filter(i => i.owner).map(i => i.key)); assert.deepEqual(shown(), [], 'not allowed yet: no button is drawn'); assert.equal(A.qbItems(true).filter(i => i.denied).length, 5);
  A.pkpGrant('quick-capture', 'buttons.add_buttons', {}, '1.0.0'); assert.deepEqual(shown(), ['quick-capture:idea', 'quick-capture:today', 'quick-capture:note', 'quick-capture:focus', 'quick-capture:ideas']);
  A.qbPaint(); const h = A.els['#qb'].innerHTML; for (const k of shown()) assert.match(h, new RegExp('data-qb="' + k + '"'));
  const items = A.qbItems().filter(i => i.owner), by = k => items.find(i => i.key === 'quick-capture:' + k).b;
  assert.equal(by('idea').mode, 'free', 'the idea button can be dragged anywhere'); assert.ok(['today', 'note', 'focus', 'ideas'].every(k => by(k).mode === 'sticky'), 'the others stay where they were put');
  assert.ok(items.every(i => i.b.ox >= 0 && i.b.oy >= 0), 'positions are inside the window'); assert.equal(new Set(items.filter(i => i.b.mode === 'sticky').map(i => i.b.anchor + i.b.ox + ',' + i.b.oy)).size, 4, 'no two buttons sit on top of each other');
  assert.deepEqual(J(by('today').arg), { due: 'today', priority: 2, tags: ['today'] });
  A.__run('globalThis.__ee = null; xsEditEntry = function (s, e) { globalThis.__ee = s.name + (e ? ":edit" : ":new"); }'); A.qbRun(items.find(i => i.key === 'quick-capture:idea')); assert.equal(A.__run('globalThis.__ee'), 'Ideas:new', 'it opens a new idea in its own section');
  const n0 = A.S.tasks.length; A.qbRun(items.find(i => i.key === 'quick-capture:today')); A.flush(); // (it opens the add-task panel prefilled; nothing is created behind the person's back)
  assert.equal(A.S.tasks.length, n0, 'pressing a button never saves a task by itself');
  A.pkpRevoke('quick-capture', 'buttons.add_buttons'); assert.deepEqual(shown(), [], 'taking the permission back removes every button, the section stays');
  assert.equal(A.S.centries.filter(e => A.S.csections.find(x => x.id === e.sid && x.packId === 'quick-capture')).length, 2);
}

/* ---------- project board: columns, progress, days left, the strip of totals ---------- */
const page = (A, id) => { A.U.page = id; A.U.xsQ = {}; A.U.xsAttn = {}; A.render(); return A.els['#main'].innerHTML; };
{
  const A = fresh(); add(A, 'project-board'); const s = A.S.csections.find(x => x.packId === 'project-board'), fid = k => s.fields.find(f => f.pk === k).id;
  assert.equal(s.view, 'board', 'it opens as a board'); assert.equal(A.S.centries.filter(e => e.sid === s.id).length, 6);
  const h = page(A, s.id); assert.match(h, /data-lk /); assert.match(h, /What is moving, what is waiting, what is done\./); assert.match(h, /class="lk-sum"/);
  for (const c of ['Idea', 'Planned', 'Doing', 'Waiting', 'Done']) assert.match(h, new RegExp('data-col="' + c + '"'), 'a column for ' + c);
  assert.equal((h.match(/class="lk-col"/g) || []).length, 5); assert.match(h, /<b>2<\/b><small>Doing<\/small>/); assert.match(h, /<b>1<\/b><small>Waiting<\/small>/); assert.match(h, /<small>Average progress<\/small>/); assert.match(h, /<b>17%<\/b><small>Done<\/small>/, 'one project in six is done');
  assert.match(h, /role="progressbar"/, 'cards show their progress'); assert.match(h, /--lk-ac:#2f9e8f/, 'a card takes the colour of its column’s status');
  const e = A.S.centries.find(x => x.title === 'Plan the family reunion'), st = id => A.__run(`xfdState(S.csections.find(x => x.id === ${q(s.id)}), ${q(e.vals)}).vis[${q(id)}]`);
  assert.equal(st(fid('days-left')), true, '“Days left” shows while the project is open'); e.vals[fid('status')] = 'Done'; assert.equal(st(fid('days-left')), false, '…and goes away once it is done');
  const dl = A.__run(`(() => { const s = S.csections.find(x => x.id === ${q(s.id)}), en = S.centries.find(x => x.title === 'Spring clean the garage'); return xfdFill(s, en, s.fields.find(f => f.pk === 'days-left')); })()`); assert.match(String(dl), /^\d+(\.\d+)? days$|^-?\d+ days$/, 'days left to the due date are worked out: ' + dl);
  A.XS_ACT.xsmove({ dataset: { id: A.S.centries.find(x => x.title === 'Learn watercolour basics').id, to: 'Doing' } }); assert.equal(A.S.centries.find(x => x.title === 'Learn watercolour basics').vals[fid('status')], 'Doing', 'a card moves to another column');
  A.S.centries = A.S.centries.filter(x => x.sid !== s.id); assert.match(page(A, s.id), /No projects yet\. Add the first one, even if it is only an idea\./);
}

/* ---------- recipe box ---------- */
{
  const A = fresh(); add(A, 'recipe-box'); const s = A.S.csections.find(x => x.packId === 'recipe-box'); assert.equal(s.view, 'cards'); assert.equal(A.S.centries.filter(e => e.sid === s.id).length, 4);
  const h = page(A, s.id); assert.match(h, /Keep the ones you cook twice\./); assert.match(h, /data-lk-f="serif"/, 'a serif look'); assert.match(h, /Sheet-pan vegetables and chickpeas/); assert.match(h, /<small>Recipes<\/small>/); assert.match(h, /<b>4<\/b><small>Recipes<\/small>/);
  assert.match(h, /<small>Average time<\/small>/); assert.match(h, /<b>31 min<\/b><small>Average time<\/small>/, '(35 + 5 + 40 + 45) / 4 minutes, in whole minutes'); assert.match(h, /<b>25%<\/b><small>Cooked<\/small>/, 'one recipe in four has been cooked'); assert.match(h, /--lk-ac:#6aa84f/, 'a card’s stripe is the colour of its meal (lunch is green)'); assert.match(h, /class="lk-stars"/, 'with its stars'); assert.match(h, /Dinner · Easy/);
  for (const v of ['list', 'table']) { s.view = v; assert.match(page(A, s.id), /Tomato soup/, v); }
  const eg = A.S.centries.find(x => x.title === 'Sheet-pan vegetables and chickpeas'); assert.ok(Object.values(eg.vals).some(v => typeof v === 'string' && v.includes('220')), 'the steps came with the recipe');
}

/* ---------- the two icon sets: every drawing is a plain, safe SVG, and a set can be chosen ---------- */
for (const id of ['soft-icons', 'food-icons']) {
  const p = raw(id), A = fresh(); assert.ok(p.icons.length >= 1, id + ' has a set'); assert.equal(p.permissions, undefined, 'drawings are inert: it asks for nothing');
  const def = A.__run(`ic('bold', 18)`), { out } = add(A, id); assert.deepEqual(J(out.extra), [p.icons.length === 1 ? '1 icon set' : p.icons.length + ' icon sets'], id);
  assert.equal(A.__run(`ic('bold', 18)`), def, 'installing a set does not change the app’s look'); assert.equal(A.S.settings.iconSet, '', 'the person chooses');
  for (const set of p.icons) {
    assert.ok(Object.keys(set.add || {}).length + Object.keys(set.replace || {}).length >= 8, `${id}/${set.key}: it draws at least eight icons`);
    for (const [name, d] of Object.entries(set.add || {})) { const svg = A.__run(`iconAny(${q(id + '.' + name)}, 20)`); assert.match(svg, /<svg class="ic" width="20"/, `${id}.${name} can be used on a task`); assert.ok(!/script|onload|onerror|href|<image|<foreignObject|<style/i.test(svg + JSON.stringify(d)), name + ': no way to run or fetch anything'); }
    A.S.settings.iconSet = id + '/' + set.key; A.__run('icoSync(true)'); const after = A.__run(`ic('bold', 18)`); if (Object.keys(set.replace || {}).length) assert.notEqual(after, def, `${id}/${set.key}: choosing the set changes the app’s own icons`);
    assert.doesNotThrow(() => A.render(), 'the app still draws with the set chosen'); A.S.settings.iconSet = ''; A.__run('icoSync(true)'); assert.equal(A.__run(`ic('bold', 18)`), def, 'and choosing nothing puts the app’s own back');
  }
}

/* ---------- the bundles: only packs that are in the library, each one useful alone ---------- */
{
  const A = fresh(), have = new Set(readdirSync(join(ROOT, 'packs')).map(f => f.replace(/\.json$/, '')));
  for (const id of ['focus-kit', 'kitchen-kit']) {
    const r = A.bundleClean(JSON.parse(readFileSync(join(ROOT, 'bundles', id + '.json'), 'utf8'))); assert.deepEqual(J(r.warnings), [], id); const b = r.bundle;
    assert.ok(b.packs.length >= 3, id + ' brings three or more packs'); for (const x of b.packs) assert.ok(have.has(x.id), `${id}: ${x.id} is in the library`); assert.ok(b.packs.some(x => !x.optional) && b.packs.some(x => x.optional), 'some parts are optional, some are the point');
    const kinds = new Set(b.packs.flatMap(x => { const p = raw(x.id); return [p.themes && 'theme', p.sections && 'section', p.buttons && 'buttons', p.extends && 'fields', p.icons && 'icons'].filter(Boolean); })); assert.ok(kinds.size >= 3, id + ' mixes at least three kinds of pack: ' + [...kinds]);
  }
}
console.log('themes, fields, buttons, board, recipes, icons and bundles ok');
