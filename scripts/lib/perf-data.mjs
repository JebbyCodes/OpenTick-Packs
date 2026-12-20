// Realistic temporary data for the performance check.
//
// A pack measured with three sample entries tells little about a pack somebody has used for a year. So, for the check only (nothing here is ever saved anywhere
// but the throw-away browser profile), the app is filled the way a person fills it:
//   1. the person's own tasks and notes (the same in the run WITH the pack and the run WITHOUT it, so the pack is not charged for them);
//   2. the pack's sections get as many entries as a real list holds, with values that fit each field's type and rules (choices, ranges, lengths, dates, ratings,
//      tags, references to other records);
//   3. related records and links: tasks and notes are linked to entries through the pack's own, permission-checked API, exactly what its buttons do;
//   4. the pack's declared buttons ("actions") are pressed on a sample of entries, and what they did is recorded;
//   5. the extra fields a pack adds to tasks and notes are filled in on many of them.
// Nothing is specific to a pack: everything is read from the definitions the app holds (fields, rules, actions, related panels, extra-field sets).
//
// The functions here RUN INSIDE THE APP'S PAGE (Playwright sends their source), so each one is self-contained: no imports, no outer variables. They use the app's
// own names (S, uid, newTask, newNote, xeNormalise, pkApi, pkaRun, …). The random numbers come from a seed, so a run can be repeated exactly.

// the person's own data, the same for every measurement: { tasks, notes } counts made
export function pageSeedUserData(o) {
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  let a = hash('user:' + o.seed);
  const rnd = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const int = (lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1)), pick = list => list[Math.floor(rnd() * list.length)], chance = p => rnd() < p;
  const many = (list, n) => { const c = list.slice(), out = []; while (out.length < n && c.length) out.push(c.splice(Math.floor(rnd() * c.length), 1)[0]); return out; };
  const VERB = ['Call', 'Book', 'Finish', 'Review', 'Send', 'Buy', 'Plan', 'Write', 'Fix', 'Order', 'Check', 'Update', 'Clean', 'Prepare', 'Renew', 'Sort', 'Reply to', 'Pay', 'Draft', 'Tidy'];
  const THING = ['the dentist', 'the quarterly report', 'train tickets', 'the garden shed', 'Sam about the move', 'the car insurance', 'birthday presents', 'the slides for Friday', 'the boiler service', 'the tax form', 'a new passport photo', 'the team notes', 'the spare room', 'flights for May', 'the water bill', 'the project plan', 'groceries for the week', 'the lease', 'a gift for Mum', 'the backup drive'];
  const TAGS = ['home', 'work', 'errand', 'money', 'health', 'family', 'later', 'quick', 'phone', 'waiting'];
  const SENT = ['This one has been on the list for a while.', 'Ask for a quote first and compare at least two.', 'Remember to take the reference number with you.', 'Needs to be done before the end of the month.', 'Check what is already in the cupboard before buying more.', 'It only takes ten minutes if everything is to hand.', 'Mention the earlier email so nobody has to repeat it.'];
  const day = d => { const x = new Date(Date.now() + d * 864e5); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
  const lists = ['inbox', ...S.lists.filter(l => l.id !== 'inbox').map(l => l.id)];
  const have = S.tasks.length, haveNotes = S.notes.length;
  for (let i = 0; i < o.tasks; i++) {
    const done = chance(0.2), t = newTask({ title: pick(VERB) + ' ' + pick(THING), listId: pick(lists), due: chance(0.6) ? day(int(-20, 45)) : null, priority: pick([0, 0, 0, 1, 2, 3]),
      tags: chance(0.5) ? many(TAGS, int(1, 2)) : [], notes: chance(0.3) ? pick(SENT) : '', status: done ? 'done' : 'open', created: Date.now() - int(0, 90) * 864e5 });
    if (done) t.doneAt = Date.now() - int(0, 20) * 864e5;
    if (chance(0.2)) t.subtasks = many(THING, int(2, 4)).map(x => ({ title: 'Sort out ' + x, done: chance(0.4) }));
    S.tasks.push(t);
  }
  for (let i = 0; i < o.notes; i++) {
    const paras = int(1, 4), body = Array.from({ length: paras }, () => many(SENT, int(2, 4)).join(' ')).join('\n\n') + (chance(0.3) ? '\n\n- ' + many(THING, 3).join('\n- ') : '');
    S.notes.push(newNote({ title: pick(VERB) + ' ' + pick(THING), body, tags: chance(0.4) ? many(TAGS, int(1, 2)) : [], created: Date.now() - int(0, 120) * 864e5 }));
  }
  save();
  return { tasks: S.tasks.length - have, notes: S.notes.length - haveNotes };
}

// install one pack the way the install screen does, and give it the permissions its manifest asks for (so what it adds is really there to measure).
// -> { refused } when OpenTick will not take the file; otherwise what the pack is and what installing it added
export function pageInstall(o) {
  let r; try { r = packParse(o.text); } catch (e) { return { refused: String((e && e.message) || e).split('\n')[0].slice(0, 300) }; }
  const p = r.pack, i = packInstall(p, o.src || {}), granted = [];
  const grant = (key, scope) => { try { pkpGrant(p.id, key, scope || {}, p.version); granted.push(key); } catch (e) { granted.push('!' + key); } };
  const manifest = typeof pkpNormManifest === 'function' ? pkpNormManifest(p.permissions) : null;
  for (const sec of (manifest && manifest.sections) || []) for (const c of sec.capabilities) grant(sec.id + '.' + c.id, c.scope);
  if ((p.buttons || []).length) grant('buttons.add_buttons');
  for (const tg of new Set((p.extends || []).map(x => x.target))) grant(tg + '.extend_fields');
  return { refused: '', id: p.id, name: p.name, version: p.version, warnings: r.warnings || [], sections: i.sections.map(s => s.id), themes: (S.settings.customThemes || []).map(c => ({ id: c.id, name: c.name, css: c.css })),
    extra: i.extra || [], buttons: (p.buttons || []).length, ext: (p.extends || []).map(x => ({ target: x.target, name: x.name })),
    icons: (p.icons || []).map(x => ({ id: p.id + '/' + x.key, name: x.name, replace: Object.keys(x.replace || {}), add: Object.keys(x.add || {}).map(k => p.id + '.' + k) })),
    panels: (p.panels || []).map(x => ({ id: x.id, name: x.name, place: x.place || {}, height: x.height || 0, embed: x.embed || null, code: !!x.js })), draw: p.draw || null, granted };
}

// fill the installed packs' sections with realistic entries, relations, actions and extra-field values. o: { packIds, seed, records, actionRuns }
export function pageGenerate(o) {
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  let a = hash('pack:' + o.seed + ':' + o.packIds.join(','));
  const rnd = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const int = (lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1)), pick = list => list[Math.floor(rnd() * list.length)], chance = p => rnd() < p;
  const many = (list, n) => { const c = list.slice(), out = []; while (out.length < n && c.length) out.push(c.splice(Math.floor(rnd() * c.length), 1)[0]); return out; };
  const ADJ = ['Quiet', 'Golden', 'Early', 'Little', 'Northern', 'Hidden', 'Slow', 'Bright', 'Autumn', 'Old', 'Wild', 'Soft', 'Winter', 'Second', 'Open', 'Long'];
  const NOUN = ['harbour', 'lanterns', 'orchard', 'river', 'garden', 'letters', 'bridge', 'season', 'market', 'meadow', 'window', 'kitchen', 'stories', 'hours', 'pathway', 'island', 'notebook', 'cabin', 'forest', 'plan'];
  const PEOPLE = ['Amara Okafor', 'Jonas Weber', 'Priya Nair', 'Tom Hallett', 'Lucia Moretti', 'Kenji Aoki', 'Sara Lindqvist', 'Daniel Reyes', 'Hana Kovac', 'Oliver Grant'];
  const PLACES = ['Lisbon', 'The Old Mill', 'Room 4B', 'Harbour Street', 'Greenfield', 'Home', 'The library', 'Corner shop', 'Lakeside', 'North Gate'];
  const SENT = ['A few things stood out and are worth coming back to.', 'It took longer than planned, but the result was good.', 'Not sure yet; check again next week.', 'Recommended by a friend and well reviewed.', 'The first part is the strongest.', 'Needs more time than it looks.', 'Keep this one close to hand.', 'Compared with the last one it is a clear step up.'];
  const TAGW = ['favourite', 'quick', 'weekend', 'later', 'classic', 'new', 'easy', 'gift', 'seasonal', 'shared'];
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const iso = ms => { const x = new Date(ms); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
  const dayMs = 864e5, nowMs = Date.now();
  const fitText = (t, f) => { if (f.maxLen != null) t = t.slice(0, f.maxLen); while (f.minLen != null && t.length < f.minLen) t += ' ' + pick(NOUN); return t; };
  const slug = t => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const value = f => {
    const hint = String(f.name || '').toLowerCase();
    switch (f.type) {
      case 'text': return fitText(/author|person|who|teacher|by\b|with\b|contact/.test(hint) ? pick(PEOPLE) : /place|where|location|room|shop|store|city|venue|source/.test(hint) ? pick(PLACES) : cap(pick(NOUN)) + ' ' + pick(NOUN), f);
      case 'note': return fitText(many(SENT, int(2, 4)).join(' '), f);
      case 'url': return fitText('https://example.org/' + slug(pick(ADJ) + ' ' + pick(NOUN)), f);
      case 'number': {
        let lo = f.min == null ? null : f.min, hi = f.max == null ? null : f.max, x;
        const range = /minute|mins|duration|time/.test(hint) ? [5, 120] : /page/.test(hint) ? [80, 900] : /serv|portion|people/.test(hint) ? [1, 8] : /year/.test(hint) ? [1980, 2026] : /price|cost|amount|budget|spend/.test(hint) ? [2, 250] : /hour/.test(hint) ? [1, 40] : [0, 100];
        lo = lo == null ? range[0] : lo; hi = hi == null ? Math.max(lo, range[1]) : (o.tidy ? Math.max(lo, Math.min(hi, range[1] * 3)) : hi); if (hi < lo) hi = lo; // (o.tidy: a field that allows 20000 pages is filled with the pages of a real book, for a picture)
        x = lo + rnd() * (hi - lo); return f.int || /page|year|serv|minute|count|number|^no\b/.test(hint) ? Math.round(x) : Math.round(x * 100) / 100;
      }
      case 'date': { const lo = f.min === 'today' ? nowMs : f.min ? Date.parse(f.min) : nowMs - 120 * dayMs, hi = f.max === 'today' ? nowMs : f.max ? Date.parse(f.max) : nowMs + 90 * dayMs; return iso(lo + rnd() * Math.max(0, hi - lo)); }
      case 'check': return chance(0.35);
      case 'select': return (f.opts || []).length ? pick(f.opts) : '';
      case 'multiselect': { const max = Math.min((f.opts || []).length, f.max != null ? f.max : 3), min = Math.min(max, f.min != null ? f.min : 1); return many(f.opts || [], int(min, Math.max(min, max))); }
      case 'tags': { const max = f.max != null ? f.max : 3, min = f.min != null ? f.min : 1; return many(TAGW, int(min, Math.max(min, max))); }
      case 'rating': return pick([2, 3, 3, 4, 4, 4, 5, 5]);
      default: return '';
    }
  };
  const blankable = f => !f.req && ['text', 'note', 'url', 'number', 'date', 'rating'].includes(f.type);
  const entryFor = (s, i) => {
    const vals = {}; for (const f of s.fields) { if (f.type === 'calculated' || f.type === 'reference') continue; if (blankable(f) && chance(0.12)) continue; vals[f.id] = value(f); }
    return xeNormalise({ id: uid(), sid: s.id, title: pick(ADJ) + ' ' + pick(NOUN) + (chance(0.3) ? ' ' + (i + 1) : ''), vals, notes: chance(0.35) ? many(SENT, int(1, 3)).join('\n\n') : '', done: s.checkable ? chance(0.3) : false, created: nowMs - int(0, 150) * dayMs });
  };

  const sections = S.csections.filter(s => o.packIds.includes(s.packId)), out = { sections: [], links: 0, actions: [], extFilled: 0, refsFilled: 0, refsSkipped: [], problems: 0, made: { tasks: 0, notes: 0 } };
  // 1. entries
  for (const s of sections) { const want = Math.min(500, Math.max(0, o.records)), have = xsEntries(s).length; for (let i = have; i < want; i++) S.centries.push(entryFor(s, i)); }
  // 2. references (a second pass, so what they point at exists). A built-in section the person has no records in yet gets a few, made the way the app makes them.
  for (const s of sections) for (const f of s.fields) {
    if (f.type !== 'reference' || !f.ref || !f.ref.to) continue;
    const rt = saConcrete(s.packId, f.ref.to), ad = rt && saAdapter(rt); if (!ad) { out.refsSkipped.push(`${s.name} / ${f.name}: the section it points at is not set up`); continue; }
    let recs = ad.list(); if (!recs.length && ad.make && !/^sec:/.test(rt)) { for (let k = 0; k < 4; k++) { try { ad.make({ title: cap(pick(NOUN)) + ' ' + pick(NOUN) }); } catch (e) { /* not every section can be made this way */ } } recs = ad.list(); }
    if (!recs.length) { out.refsSkipped.push(`${s.name} / ${f.name}: there is nothing to point at`); continue; }
    for (const e of xsEntries(s)) if (e.vals[f.id] == null && chance(0.8)) { const ids = many(recs, f.ref.multi ? int(1, 3) : 1).map(r => saRefMake(rt, r.id)); e.vals[f.id] = f.ref.multi ? ids : ids[0]; out.refsFilled++; }
  }
  // 3. related records: link the person's own tasks and notes to entries through the pack's API, which asks the permission system like the pack's buttons do
  const own = kind => (kind === 'tasks' ? S.tasks : S.notes).filter(x => !x.deleted);
  for (const s of sections) {
    const wantsTasks = (s.related || []).some(r => r.target === 'tasks') || (s.actions || []).some(x => /task/.test(x.op) || x.target === 'tasks'), wantsNotes = (s.related || []).some(r => r.target === 'notes') || (s.actions || []).some(x => /note/.test(x.op) || x.target === 'notes');
    if (!wantsTasks && !wantsNotes) continue; const api = pkApi(s.packId);
    for (const e of xsEntries(s)) {
      if (wantsTasks && chance(0.5)) for (const t of many(own('tasks'), int(1, 4))) if (api.link(e.id, 'tasks', t.id).ok) out.links++;
      if (wantsNotes && chance(0.3)) for (const n of many(own('notes'), int(1, 2))) if (api.link(e.id, 'notes', n.id).ok) out.links++;
    }
  }
  // 4. press the pack's buttons on a sample of entries; the ones that ask the person to choose something first (link_*, edit_record, delete_record) are done the way the
  //    chooser does them: search, then act on the hit
  for (const s of sections) {
    const entries = xsEntries(s); if (!entries.length) continue;
    for (const act of s.actions || []) {
      const row = { section: s.name, action: act.name, op: act.op, tried: 0, ok: 0, refused: 0, failed: 0, ms: 0, why: [] }, api = pkApi(s.packId), linked = entries.filter(e => (e.links || []).length), pool = /_linked$/.test(act.op) && linked.length ? linked : entries;
      for (const e of many(pool, Math.min(o.actionRuns, pool.length))) {
        const t0 = performance.now(); let r; row.tried++;
        try {
          if (/^link_/.test(act.op)) { const tg = act.target || (act.op === 'link_note' ? 'notes' : 'tasks'), q = api.search(tg, 'the'), hit = q.ok && q.records[0]; r = hit ? api.link(e.id, tg, hit.id) : (q.ok ? { ok: true } : q); }
          else if (act.op === 'edit_record' || act.op === 'delete_record') { const own2 = (e.links || []).find(l => l.t === (act.target || 'tasks')); r = own2 ? pkaRunPicked(s, e, act, own2.id) : { ok: true }; }
          else r = pkaRun(s, e, act);
        } catch (x) { r = { ok: false, why: 'threw: ' + String((x && x.message) || x).slice(0, 120) }; }
        row.ms += performance.now() - t0;
        // three outcomes: it worked; the permission system said no (the pack was only allowed to touch records it made, and this was the person's own: that is the
        // permissions doing their job, not a fault of the pack); or it did not work
        const why = String((r && r.why) || 'failed').slice(0, 140), refused = r && !r.ok && ((Array.isArray(r.missing) ? r.missing.length : !!r.missing) || /permission/i.test(why));
        if (r && r.ok) row.ok++; else if (refused) row.refused++; else { row.failed++; row.why.push(why); }
      }
      row.ms = row.tried ? Math.round(row.ms / row.tried * 10) / 10 : 0; row.why = [...new Set(row.why)].slice(0, 3); out.actions.push(row);
    }
  }
  // 5. the extra fields a pack adds to tasks and notes
  for (const rec of S.packs.filter(p => o.packIds.includes(p.packId))) for (const set of rec.ext || []) {
    const slot = rec.packId + ':' + set.key;
    for (const t of set.target === 'tasks' ? own('tasks') : own('notes')) if (chance(0.6)) { const vals = {}; for (const f of set.fields) if (f.type !== 'calculated' && f.type !== 'reference' && !(blankable(f) && chance(0.2))) vals[f.id] = value(f); if (!Object.keys(vals).length) continue; /* a set of values with nothing in it is what the app throws away on reading it back: not made */ t.pf = { ...(t.pf || {}), [slot]: vals }; out.extFilled++; }
  }
  // does what was made respect the fields' own rules? (a note for the report: the data is only as realistic as it is valid)
  if (typeof xfdProblems === 'function') for (const s of sections) for (const e of xsEntries(s)) { try { if (xfdProblems(s, e.vals).length) out.problems++; } catch (x) { /* a rule that cannot be read */ } }
  for (const s of sections) { const es = xsEntries(s); out.sections.push({ id: s.id, name: s.name, entries: es.length, linked: es.filter(e => (e.links || []).length).length }); }
  out.made = { tasks: S.tasks.length, notes: S.notes.length }; save(); flush();
  return out;
}

// what is in the app's data, as counts: compared before saving and after reopening, to see that the app got back what it saved. (Runs in the page.)
export function pageDigest() {
  const l = x => (Array.isArray(x) ? x : []);
  return { packs: l(S.packs).map(p => p.packId).sort(), sections: l(S.csections).map(s => s.id).sort(), entries: l(S.centries).length, tasks: l(S.tasks).length, notes: l(S.notes).length,
    links: l(S.centries).reduce((n, e) => n + l(e.links).length, 0), pf: [...l(S.tasks), ...l(S.notes)].filter(x => x && x.pf && Object.values(x.pf).some(v => v && Object.keys(v).length)).length, // (a set of extra values with nothing in it is not data: the app does not keep it)
    themes: l(S.settings && S.settings.customThemes).length };
}
