/* OpenTick Packs: the website. It lists index.json (packs and bundles), lets people search and filter, and shows a pack's code, a download and what is inside
   (sections, themes, icon sets, extra fields, buttons; a bundle shows the packs it holds).
   Everything from the library is shown as text (never as HTML), links are checked before they are used, and colours are checked before
   they are put in a style, and a drawing is rebuilt shape by shape from an allow-list (never inserted as it came), so a pack can not change this page.

   Usage figures ("Used 1,245 times"): shown ONLY when the library publishes the address of its usage service (index.json: "usage") and that service answers with
   real numbers. The figures are the opt-in, anonymous count of packs that were really used in OpenTick, never downloads. When there is no service, or it cannot be
   reached, no number is shown at all (never a made-up zero), and "Most used" is not offered. A pack the service has no count for shows nothing on its card and
   "No usage reported yet" in its window. */
(() => {
  'use strict';
  const APP = 'https://jebbycodes.github.io/OpenTick/', REPO = 'https://github.com/JebbyCodes/OpenTick-Packs';
  const $ = s => document.querySelector(s);
  const h = (tag, attrs, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) { if (v == null || v === false) continue; if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v); }
    for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c)));
    return e;
  };
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const CODE = /^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/;
  const colour = v => (typeof v === 'string' && /^(#[0-9a-f]{3,8}|(rgb|hsl)a?\([\d\s.,%/a-z-]{3,40}\))$/i.test(v.trim()) ? v.trim() : '');
  const httpUrl = v => (typeof v === 'string' && /^https?:\/\/[^\s<>"']+$/i.test(v) ? v : '');
  // usage: '' (the library has no usage service), counts: null until the service has answered, then { <pack id>: <times used, 1 or more> }; down: it was asked and did not answer well
  const state = { packs: [], q: '', kind: 'all', tag: '', sort: 'new', usage: '', counts: null, down: false, library: '' };
  const usageUrl = v => { // the same rule as OpenTick's and the build's: https, no login, no query, no fragment
    if (typeof v !== 'string' || v.length > 200) return ''; let x; try { x = new URL(v); } catch (e) { return ''; }
    return x.protocol !== 'https:' || x.username || x.password || x.search || x.hash || !x.hostname.includes('.') ? '' : (x.origin + x.pathname).replace(/\/+$/, '');
  };
  const NUM = new Intl.NumberFormat('en-US'), used = p => (p.kind !== 'bundle' && state.counts && state.counts[p.id]) || 0; // (a bundle is only a list: nothing is counted for it, even when a pack has the same id)
  const usedText = n => `Used ${NUM.format(n)} ${n === 1 ? 'time' : 'times'}`;
  const USED_TIP = 'Counted from people who turned on usage counts in OpenTick, once per device, when they really used the pack. Downloads and adding a pack are not counted, so the real number is higher.';
  const ICONS = {
    layers: '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>',
    package: '<path d="M16.5 9.4 7.55 4.24"/><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/>',
    star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
    sliders: '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>',
    plus: '<circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/>',
    palette: '<circle cx="13.5" cy="6.5" r="1.5"/><circle cx="17.5" cy="10.5" r="1.5"/><circle cx="8.5" cy="7.5" r="1.5"/><circle cx="6.5" cy="12.5" r="1.5"/><path d="M12 2a10 10 0 1 0 0 20c1.1 0 2-.9 2-2 0-.5-.2-1-.5-1.3-.3-.4-.5-.8-.5-1.3 0-1.1.9-2 2-2h2.4c3 0 5.6-2.5 5.6-5.6C22.9 5.7 18 2 12 2z"/>',
  };
  const SVGNS = 'http://www.w3.org/2000/svg';
  const icon = name => { const s = document.createElementNS(SVGNS, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', '20'); s.setAttribute('height', '20'); s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '2'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = ICONS[name]; return s; }; // (innerHTML of a fixed string above, never of library data)

  // a drawing from an icon pack, rebuilt from an allow-list of shapes and numbers (the text of the pack is never inserted as markup)
  const SHAPES = { path: ['d'], circle: ['cx', 'cy', 'r'], ellipse: ['cx', 'cy', 'rx', 'ry'], rect: ['x', 'y', 'width', 'height', 'rx', 'ry'], line: ['x1', 'y1', 'x2', 'y2'], polyline: ['points'], polygon: ['points'], g: [] };
  const PATH = /^[MmLlHhVvCcSsQqTtAaZz0-9eE.,+\-\s]+$/, NUMBER = /^-?[0-9]*\.?[0-9]+(e-?[0-9]+)?$/i, POINTS = /^[0-9eE.,+\-\s]+$/;
  function drawing(src, size, set) {
    src = String(src == null ? '' : src).trim(); if (!src || src.length > 6000) return null;
    const svg = document.createElementNS(SVGNS, 'svg'); let count = 0;
    const vb = set && typeof set.viewBox === 'string' && /^-?[\d.]+(\s+-?[\d.]+){3}$/.test(set.viewBox.trim()) ? set.viewBox.trim() : '0 0 24 24';
    for (const [k, v] of [['viewBox', vb], ['width', size], ['height', size], ['fill', set && set.style === 'fill' ? 'currentColor' : 'none'], ['stroke', set && set.style === 'fill' ? 'none' : 'currentColor'], ['stroke-width', Math.min(3, Math.max(0.5, +(set && set.weight) || 2))], ['stroke-linecap', 'round'], ['stroke-linejoin', 'round'], ['aria-hidden', 'true']]) svg.setAttribute(k, String(v));
    const walk = (node, into, depth) => { for (const c of node.children || []) { const name = String(c.localName || '').toLowerCase(), attrs = SHAPES[name]; if (!attrs || ++count > 60) continue; const el = document.createElementNS(SVGNS, name); for (const a of attrs) { const v = c.getAttribute(a); if (v != null && (a === 'd' ? PATH.test(v) && v.length < 4000 : a === 'points' ? POINTS.test(v) && v.length < 2000 : NUMBER.test(v))) el.setAttribute(a, v); } into.append(el); if (name === 'g' && depth < 4) walk(c, el, depth + 1); } };
    if (PATH.test(src)) { const el = document.createElementNS(SVGNS, 'path'); el.setAttribute('d', src); svg.append(el); }
    else { let doc; try { doc = new DOMParser().parseFromString(src, 'image/svg+xml'); } catch (e) { return null; } if (doc.querySelector('parsererror') || !doc.documentElement || String(doc.documentElement.localName).toLowerCase() !== 'svg') return null; walk(doc.documentElement, svg, 0); }
    return svg.childNodes.length ? svg : null;
  }

  function clean(raw) { // the index is data from the network: keep only what is well formed
    if (!raw || raw.opentick !== 'pack-index' || !Array.isArray(raw.packs)) throw new Error('The library sent something that is not a pack index.');
    const str = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n), int = v => (Number.isFinite(+v) && +v >= 0 ? Math.floor(+v) : 0);
    const row = (p, kind) => ({ kind, code: p.code, id: p.id, file: p.file, name: str(p.name, 60) || p.id, version: str(p.version, 20), author: str(p.author, 60), description: str(p.description, 300), license: str(p.license, 40), sections: int(p.sections), themes: int(p.themes), icons: int(p.icons), extras: int(p.extras), buttons: int(p.buttons), entries: int(p.entries), tags: (Array.isArray(p.tags) ? p.tags : []).map(t => str(t, 24)).filter(Boolean).slice(0, 6), updated: /^\d{4}-\d\d-\d\d$/.test(p.updated || '') ? p.updated : '' });
    const ok = (p, dir) => p && CODE.test(p.code) && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(p.id) && p.file === `${dir}/${p.id}.json`, seen = new Set();
    const packs = raw.packs.filter(p => ok(p, 'packs') && !seen.has(p.code) && seen.add(p.code)).map(p => row(p, 'pack'));
    const bundles = (Array.isArray(raw.bundles) ? raw.bundles : []).filter(p => ok(p, 'bundles') && !seen.has(p.code) && seen.add(p.code)).map(p => ({ ...row(p, 'bundle'), packs: (Array.isArray(p.packs) ? p.packs : []).filter(x => typeof x === 'string' && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(x)).slice(0, 12) }));
    return [...packs, ...bundles];
  }
  const counts = p => (p.kind === 'bundle' ? [plural(p.packs.length, 'pack')] : [p.sections ? plural(p.sections, 'section') : '', p.themes ? plural(p.themes, 'theme') : '', p.icons ? plural(p.icons, 'icon set') : '', p.extras ? 'extra fields' : '', p.buttons ? plural(p.buttons, 'button') : '', p.entries ? plural(p.entries, 'entry').replace('entrys', 'entries') : ''].filter(Boolean));
  const KINDS = [['all', 'All'], ['sections', 'Sections'], ['themes', 'Themes'], ['icons', 'Icons'], ['extras', 'Task fields'], ['buttons', 'Buttons'], ['bundles', 'Bundles']];
  const kindOf = p => (p.kind === 'bundle' ? 'Bundle' : p.sections ? 'Section' : p.themes ? 'Theme' : p.icons ? 'Icons' : p.extras ? 'Fields' : p.buttons ? 'Buttons' : 'Pack');
  const kindIcon = p => (p.kind === 'bundle' ? 'package' : p.sections ? 'layers' : p.themes ? 'palette' : p.icons ? 'star' : p.extras ? 'sliders' : 'plus');
  const matches = p => {
    if (state.kind === 'bundles' ? p.kind !== 'bundle' : state.kind !== 'all' && (p.kind === 'bundle' || !p[state.kind])) return false; if (state.tag && !p.tags.includes(state.tag)) return false;
    const words = state.q.toLowerCase().split(/\s+/).filter(Boolean), hay = [p.name, p.id, p.author, p.description, p.code, p.code.replace('-', ''), p.tags.join(' '), p.kind === 'bundle' ? 'bundle ' + p.packs.join(' ') : ''].join(' ').toLowerCase().replace(/-/g, ' ');
    return words.every(w => hay.includes(w.replace(/-/g, ' ')));
  };
  const order = { new: (a, b) => (b.updated || '').localeCompare(a.updated || '') || a.name.localeCompare(b.name), name: (a, b) => a.name.localeCompare(b.name), size: (a, b) => b.entries - a.entries || a.name.localeCompare(b.name),
    used: (a, b) => used(b) - used(a) || (b.updated || '').localeCompare(a.updated || '') || a.name.localeCompare(b.name) }; // (packs with no count come after the ones that have one)

  function copy(text, button) {
    const done = () => { const old = button.textContent; button.textContent = 'Copied'; setTimeout(() => { button.textContent = old; }, 1400); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, () => { prompt('Copy this code:', text); });
    else prompt('Copy this code:', text);
  }

  function chips() {
    const kinds = $('#kinds'); kinds.replaceChildren(...KINDS.filter(([k]) => k === 'all' || state.packs.some(p => (k === 'bundles' ? p.kind === 'bundle' : p.kind !== 'bundle' && p[k]))).map(([k, l]) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(state.kind === k), text: l, onclick: () => { state.kind = k; render(); } })));
    const count = {}; for (const p of state.packs) for (const t of p.tags) count[t] = (count[t] || 0) + 1;
    $('#tags').replaceChildren(...Object.entries(count).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 14).map(([t]) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(state.tag === t), text: '#' + t, onclick: () => { state.tag = state.tag === t ? '' : t; render(); } })));
  }
  function render() {
    chips();
    const hits = state.packs.filter(matches).sort(order[state.sort]), grid = $('#grid'), st = $('#status');
    st.className = 'status'; const np = hits.filter(p => p.kind !== 'bundle').length, nb = hits.length - np; st.textContent = state.packs.length ? (hits.length ? `${[np || !nb ? plural(np, 'pack') : '', nb ? plural(nb, 'bundle') : ''].filter(Boolean).join(' · ')}${hits.length === state.packs.length ? '' : ' of ' + state.packs.length}` : 'Nothing matches. Try fewer words, or clear the filters.') : 'The library has no packs yet.';
    grid.replaceChildren(...hits.map(p => h('li', {}, h('button', { type: 'button', class: 'card', onclick: () => open(p), 'aria-label': `${p.name}, code ${p.code}. Open` },
      h('div', { class: 'head' }, h('span', { class: 'ic' }, icon(kindIcon(p))), h('h2', {}, p.name, p.version ? h('em', { text: 'v' + p.version }) : null), h('span', { class: 'kindtag', text: kindOf(p) })),
      h('p', { text: p.description }),
      h('div', { class: 'meta' }, p.author ? h('span', { text: 'by ' + p.author }) : null, counts(p).map(c => h('span', { text: c })), used(p) ? h('span', { class: 'used', title: USED_TIP, text: usedText(used(p)) }) : null),
      h('span', { class: 'codechip', text: p.code })))));
  }

  // ---- usage figures ----
  const usageSort = on => { const sel = $('#sort'), has = [...sel.options].some(o => o.value === 'used'); if (on && !has) sel.add(new Option('Most used', 'used')); if (!on && has) { sel.remove([...sel.options].findIndex(o => o.value === 'used')); if (state.sort === 'used') { state.sort = 'new'; sel.value = 'new'; } } };
  const usageLine = p => { // in a pack's window: its number, or why there is none
    if (!state.usage) return null;
    if (state.down) return h('p', { class: 'used-line note', text: 'Usage figures are unavailable right now.' });
    if (!state.counts) return h('p', { class: 'used-line note', text: 'Loading usage figures…' });
    return used(p) ? h('p', { class: 'used-line', title: USED_TIP }, h('b', { text: usedText(used(p)) }), ' ', h('span', { class: 'note', text: 'by people who turned on usage counts in OpenTick' })) : h('p', { class: 'used-line note', text: 'No usage reported yet.' });
  };
  async function loadUsage() {
    const box = $('#usage'), note = $('#usage-status'); if (!state.usage) { box.hidden = true; note.hidden = true; usageSort(false); return; }
    box.hidden = false; note.hidden = true;
    const ctl = typeof AbortController === 'function' ? new AbortController() : null, timer = setTimeout(() => { if (ctl) ctl.abort(); }, 8000);
    try {
      const r = await fetch(state.usage + '/counts', { credentials: 'omit', referrerPolicy: 'no-referrer', signal: ctl ? ctl.signal : undefined });
      if (!r.ok) throw new Error('usage ' + r.status);
      const j = await r.json();
      if (!j || j.opentick !== 'pack-usage' || j.format !== 1 || !j.counts || typeof j.counts !== 'object' || Array.isArray(j.counts)) throw new Error('not usage figures');
      const ids = new Set(state.packs.filter(p => p.kind !== 'bundle').map(p => p.id)), out = {};
      for (const [id, n] of Object.entries(j.counts)) if (ids.has(id) && Number.isInteger(n) && n >= 1 && n <= 1e9) out[id] = n; // only whole numbers of 1 or more, only for packs listed here
      state.counts = out; state.down = false; usageSort(true);
    } catch (e) { state.counts = null; state.down = true; usageSort(false); note.hidden = false; note.textContent = 'Usage figures are unavailable right now, so no numbers are shown.'; }
    finally { clearTimeout(timer); }
    render();
    const dlg = $('#dlg'); if (dlg.open) { const cur = state.packs.find(p => p.kind !== 'bundle' && location.hash && decodeURIComponent(location.hash.slice(1)).toUpperCase() === p.code), el = $('#dlg .used-line'); if (cur && el) el.replaceWith(usageLine(cur) || document.createComment('')); }
  }

  // ---- one pack ----
  async function open(p) {
    const dlg = $('#dlg'), body = $('#dlg-body'), copyBtn = h('button', { type: 'button', class: 'btn pri', text: 'Copy code' });
    copyBtn.addEventListener('click', () => copy(p.code, copyBtn));
    const preview = h('div', {}, h('p', { class: 'note', text: 'Looking inside…' }));
    body.replaceChildren(h('div', { class: 'd' },
      h('button', { type: 'button', class: 'close', text: 'Close', onclick: () => dlg.close() }),
      h('h2', { id: 'dlg-title', text: p.name }), h('p', { class: 'by', text: [p.version ? 'Version ' + p.version : '', p.author ? 'by ' + p.author : '', p.license].filter(Boolean).join(' · ') }),
      p.kind === 'bundle' ? null : usageLine(p),
      p.description ? h('p', { class: 'desc', text: p.description }) : null,
      h('div', { class: 'code' }, h('strong', { text: p.code }), copyBtn, h('small', { text: 'In OpenTick: Settings → Sections & packs → Pack library → type this code.' })),
      h('div', { class: 'btns' }, h('a', { class: 'btn', href: `${APP}?pack=${encodeURIComponent(p.code)}`, rel: 'noopener', text: 'Open in OpenTick (web app)' }), h('a', { class: 'btn', href: p.file, download: `${p.id}.json`, text: 'Download the file' }), h('a', { class: 'btn', href: `${REPO}/blob/main/${p.file}`, rel: 'noopener', text: 'View on GitHub' })),
      h('h3', { text: p.kind === 'bundle' ? 'In this bundle' : 'Inside' }), preview,
      h('p', { class: 'how' }, h('b', { text: 'Using the file instead of the code: ' }), 'in OpenTick choose Settings → Sections & packs → Add a pack… and pick the downloaded file.')));
    if (!dlg.open) dlg.showModal(); history.replaceState(null, '', '#' + p.code);
    try {
      const r = await fetch(p.file, { cache: 'no-cache' }); if (!r.ok) throw new Error('not found'); const j = JSON.parse(await r.text());
      preview.replaceChildren(...(p.kind === 'bundle' ? insideBundle(j) : inside(j)));
    } catch (e) { preview.replaceChildren(h('p', { class: 'note', text: 'Could not load the preview. The download button still works.' })); }
  }
  function inside(j) {
    const out = [], home = httpUrl(j.homepage);
    for (const s of (Array.isArray(j.sections) ? j.sections : []).slice(0, 12)) {
      const fields = (Array.isArray(s.fields) ? s.fields : []).slice(0, 24), entries = (Array.isArray(s.entries) ? s.entries : []).slice(0, 5), box = h('div', { class: 'sec' }, h('b', { text: String(s.name || 'Section').slice(0, 60) }));
      box.append(h('div', {}, fields.map(f => h('span', { class: 'f' }, String(f.name || '').slice(0, 40), h('i', { text: String(f.type || 'text') })))));
      if (entries.length) { const cols = fields.slice(0, 4); box.append(h('div', { class: 'tw' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', { text: String(s.title || 'Name').slice(0, 30) }), cols.map(f => h('th', { text: String(f.name || '').slice(0, 40) })))), h('tbody', {}, entries.map(e => h('tr', {}, h('td', { text: String(e.title || '').slice(0, 80) }), cols.map(f => { const v = e.vals && e.vals[f.key]; return h('td', { text: v == null ? '' : Array.isArray(v) ? v.join(', ') : v === true ? '✓' : String(v).slice(0, 80) }); }))))))); }
      out.push(box);
    }
    for (const x of (Array.isArray(j.extends) ? j.extends : []).slice(0, 4)) out.push(h('div', { class: 'sec' }, h('b', { text: `${String(x && x.name || 'Fields').slice(0, 40)}: extra fields on ${x && x.target === 'notes' ? 'notes' : 'tasks'}` }), h('div', {}, (Array.isArray(x && x.fields) ? x.fields : []).slice(0, 24).map(f => h('span', { class: 'f' }, String(f && f.name || '').slice(0, 40), h('i', { text: String(f && f.type || 'text') }))))));
    const buttons = (Array.isArray(j.buttons) ? j.buttons : []).slice(0, 6);
    if (buttons.length) out.push(h('ul', { class: 'parts' }, buttons.map(b => h('li', {}, h('b', { text: String(b && b.name || 'Button').slice(0, 40) }), h('small', { text: `${({ task: 'Adds a task', note: 'Starts a note', entry: 'Adds an entry', timer: 'Starts the focus timer', go: 'Opens a section' })[b && b.act] || 'Does one thing'} · ${b && b.mode === 'free' ? 'drag it anywhere' : 'stays in a corner'}` })))));
    for (const set of (Array.isArray(j.icons) ? j.icons : []).slice(0, 3)) {
      const box = h('div', { class: 'icon-set' }, h('b', { text: `${String(set && set.name || 'Icons').slice(0, 40)}${set && set.replace && Object.keys(set.replace).length ? ': redraws ' + Object.keys(set.replace).length + ' of the app’s icons' : ''}${set && set.add && Object.keys(set.add).length ? (set.replace && Object.keys(set.replace).length ? ' and' : ':') + ' adds ' + Object.keys(set.add).length + ' for the picker' : ''}` })), grid = h('div', { class: 'icon-grid' });
      for (const part of ['replace', 'add']) for (const [name, src] of Object.entries(set && typeof set[part] === 'object' && set[part] || {}).slice(0, 48)) { const d = drawing(src, 26, set); if (d) grid.append(h('span', { title: String(name).slice(0, 24) }, d)); }
      if (grid.childNodes.length) box.append(grid); out.push(box);
    }
    const th = (Array.isArray(j.themes) ? j.themes : []).slice(0, 6);
    if (th.length) out.push(h('div', { class: 'themes' }, th.map(t => { const v = t && t.vars || {}, bg = colour(v['--bg']) || '#222', side = colour(v['--side']) || bg, tx = colour(v['--text']) || '#eee', acc = colour(v['--acc']) || '#58f';
      return h('div', { class: 'th' }, h('div', { class: 'pv', style: `background:${bg}` }, h('i', { style: `background:${side}` }), h('div', { style: `color:${tx}` }, 'Aa task', h('br'), h('u', { style: `background:${acc}` }))), h('p', { text: String(t.name || 'Theme').slice(0, 40) })); })));
    if (home) out.push(h('p', { class: 'note' }, 'More from the author: ', h('a', { href: home, rel: 'noopener noreferrer', text: home })));
    return out.length ? out : [h('p', { class: 'note', text: 'Nothing to preview.' })];
  }

  function insideBundle(j) {
    const ids = (Array.isArray(j.packs) ? j.packs : []).slice(0, 12).map(x => (typeof x === 'string' ? { id: x } : x || {})), list = h('ul', { class: 'parts' });
    for (const x of ids) { const pk = state.packs.find(q => q.kind !== 'bundle' && q.id === x.id); if (!pk) continue; list.append(h('li', {}, h('b', { text: pk.name }), h('button', { type: 'button', class: 'btn', text: 'Open', onclick: () => open(pk) }), h('span', { class: 'codechip', text: pk.code }), h('small', { text: [x.note ? String(x.note).slice(0, 120) : '', x.optional === true ? 'optional' : '', counts(pk).join(' · ')].filter(Boolean).join(' · ') }))); }
    return [list.childNodes.length ? list : h('p', { class: 'note', text: 'Nothing to preview.' }), h('p', { class: 'note', text: 'In OpenTick you can tick or untick each pack before anything is added.' })];
  }

  // ---- start ----
  async function start() {
    $('#q').addEventListener('input', e => { state.q = e.target.value; render(); });
    $('#sort').addEventListener('change', e => { state.sort = e.target.value; render(); });
    $('#dlg').addEventListener('close', () => { if (location.hash) history.replaceState(null, '', location.pathname + location.search); });
    $('#dlg').addEventListener('click', e => { if (e.target === $('#dlg')) $('#dlg').close(); });
    try {
      const r = await fetch('index.json', { cache: 'no-cache' }); if (!r.ok) throw new Error('The library answered ' + r.status + '.');
      const raw = await r.json(); state.packs = clean(raw); state.library = typeof raw.library === 'string' ? raw.library.slice(0, 20) : ''; state.usage = usageUrl(raw && raw.usage); render(); loadUsage();
      const hash = decodeURIComponent(location.hash.slice(1)).toUpperCase(), hit = CODE.test(hash) && state.packs.find(p => p.code === hash); if (hit) open(hit);
    } catch (e) { const st = $('#status'); st.className = 'status bad'; st.textContent = 'Could not load the library: ' + (e && e.message || e); }
  }
  start();
})();
