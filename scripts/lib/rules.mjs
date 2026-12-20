// The rules a pack in this library has to follow, in one place. Used by scripts/validate.mjs (the pull request check), by scripts/build-site.mjs
// (which refuses to publish anything that breaks them) and by the tests.
//
// Two kinds of finding:  errors  stop the pull request;  warnings  are shown to the person who reviews it, who decides.
import { createHash } from 'node:crypto';
import { codeFor, codeForBundle } from './codes.mjs';

export const FILE_MAX = 400 * 1024;                       // a pack is read on every device that adds it
export const LICENSES = ['CC0-1.0', 'CC-BY-4.0', 'CC-BY-SA-4.0', 'MIT', 'Apache-2.0', 'ISC', 'Unlicense'];
export const ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/, SEMVER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/, TAG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const TAGS_MAX = 6, BUNDLE_MAX = 12, BUNDLE_FILE_MAX = 16 * 1024;

export const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
// 1.2.3 vs 1.10.0 (numbers, not text); a pre-release comes before its release
export function cmpVersion(a, b) {
  const p = v => { const m = /^(\d+)\.(\d+)\.(\d+)(?:-(.+))?$/.exec(v || ''); return m ? [+m[1], +m[2], +m[3], m[4] || ''] : null; }, x = p(a), y = p(b); if (!x || !y) return 0;
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1;
  if (x[3] === y[3]) return 0; if (!x[3]) return 1; if (!y[3]) return -1; return x[3] < y[3] ? -1 : 1;
}

// ---- colours: enough of CSS to judge a theme (#rgb, #rrggbb, rgb(), rgba(), hsl()) ----
export function parseColour(v) {
  v = String(v || '').trim().toLowerCase(); let m;
  if ((m = /^#([0-9a-f]{3})$/.exec(v))) return [...m[1]].map(c => parseInt(c + c, 16));
  if ((m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/.exec(v))) return [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16));
  if ((m = /^rgba?\(\s*([\d.]+)%?\s*[, ]\s*([\d.]+)%?\s*[, ]\s*([\d.]+)%?/.exec(v))) { const pct = /%/.test(v.split(')')[0].split(',')[0]); return [m[1], m[2], m[3]].map(n => Math.max(0, Math.min(255, Math.round(pct ? +n * 2.55 : +n)))); }
  if ((m = /^hsla?\(\s*([\d.]+)(?:deg)?\s*[, ]\s*([\d.]+)%\s*[, ]\s*([\d.]+)%/.exec(v))) {
    const h = ((+m[1] % 360) + 360) % 360 / 360, s = Math.min(1, +m[2] / 100), l = Math.min(1, +m[3] / 100), q = l < .5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    const f = t => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < .5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
    return [f(h + 1 / 3), f(h), f(h - 1 / 3)].map(x => Math.round(x * 255));
  }
  return null;
}
const lum = ([r, g, b]) => { const c = [r, g, b].map(x => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
export const contrast = (a, b) => { const la = lum(a), lb = lum(b); return (Math.max(la, lb) + .05) / (Math.min(la, lb) + .05); };

// ---- text a person would not want published by accident ----
// (Written to take linear time however hostile the text: the obvious one-line email pattern takes quadratic time on a long run of letters,
//  and a pull request is allowed to contain any text at all.)
function emailsIn(s) {
  const out = []; let i = s.indexOf('@');
  while (i >= 0 && out.length < 5) {
    const left = /[A-Za-z0-9._%+-]{1,64}$/.exec(s.slice(Math.max(0, i - 64), i)), right = /^[A-Za-z0-9.-]{1,255}\.[A-Za-z]{2,}/.exec(s.slice(i + 1, i + 261));
    if (left && right) out.push(left[0] + '@' + right[0]); i = s.indexOf('@', i + 1);
  }
  return out;
}
export function personalData(strings) {
  const out = new Set();
  for (const full of strings) {
    const s = full.slice(0, 20000);
    for (const m of emailsIn(s)) out.add(`an email address (${m})`);
    for (const m of s.match(/\+?\(?\d[\d\s().-]{7,40}\d/g) || []) if (m.replace(/\D/g, '').length >= 9 && !/^\d{4}-\d{2}-\d{2}/.test(m.trim())) out.add(`a phone-number-like number (${m.trim()})`);
  }
  return [...out].slice(0, 5);
}
// the text of a pack that a person could have written something personal into: not the drawings of an icon set or the CSS of a theme, which are made of numbers and cannot carry a message
export const proseOf = raw => ({ ...raw, icons: (Array.isArray(raw.icons) ? raw.icons : []).map(x => (x && typeof x === 'object' ? { key: x.key, name: x.name, replace: Object.keys(x.replace || {}), add: Object.keys(x.add || {}) } : x)), themes: (Array.isArray(raw.themes) ? raw.themes : []).map(t => (t && typeof t === 'object' ? { ...t, css: undefined } : t)) });
function allStrings(v, out = []) { if (typeof v === 'string') out.push(v); else if (Array.isArray(v)) v.forEach(x => allStrings(x, out)); else if (v && typeof v === 'object') Object.values(v).forEach(x => allStrings(x, out)); return out; }

/* Everything wrong or doubtful about one pack file.
   file: 'packs/<id>.json'   bytes: a Buffer   parse: OpenTick's packParse   tools.formatNeeded: OpenTick's packFormatNeeded   tools.appVersion: the OpenTick the checks run on
   -> { id, ok, errors, warnings, row }   row is what the index lists for it (null when there are errors) */
export function inspectPack(file, bytes, parse, tools = {}) {
  const errors = [], warnings = [], e = m => errors.push(m), w = m => warnings.push(m);
  const mm = /^packs\/([^/]+)\.json$/.exec(file), id = mm ? mm[1] : '';
  if (!mm) { e('A pack file must be directly inside packs/ and end in .json.'); return { id: '', ok: false, errors, warnings, row: null }; }
  if (!ID_RE.test(id) || id.length > 40) e('The file name (the pack’s id) must be lower-case words joined by hyphens, at most 40 characters: like "study-planner".');
  if (bytes.length > FILE_MAX) e(`The file is ${Math.round(bytes.length / 1024)} KB; the limit is ${FILE_MAX / 1024} KB.`);
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) e('The file starts with a byte-order mark (BOM). Save it as plain UTF-8 without one.');
  let text; try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch (x) { e('The file is not valid UTF-8 text.'); return { id, ok: false, errors, warnings, row: null }; }
  let raw; try { raw = JSON.parse(text); } catch (x) { e('The file is not valid JSON: ' + x.message); return { id, ok: false, errors, warnings, row: null }; }
  let r; try { r = parse(text); } catch (x) { e('OpenTick does not accept this file: ' + (x && x.message || x)); return { id, ok: false, errors, warnings, row: null }; }
  const p = r.pack;
  for (const m of r.warnings) e('OpenTick had to change something while reading it: ' + m);
  if (p.id !== id) e(`The pack says id "${p.id}" but the file is called ${id}.json. They must be the same.`);
  if (!SEMVER.test(p.version)) e(`The version "${p.version}" is not like 1.2.3.`);
  if (!LICENSES.includes(p.license)) e(`The licence "${p.license}" is not one of: ${LICENSES.join(', ')}.`);
  if (!p.author) e('The author is missing.');
  if (p.name.length < 3) e('The name is too short.');
  if (p.description.length < 10) e('The description is missing or too short (say what the pack is for, in a sentence).');
  // what the pack is for: OpenTick already refuses a pack with nothing in it; these are the parts it can have
  const sets = { icons: p.icons || [], extras: p.extends || [], buttons: p.buttons || [] };
  // the format number is what keeps an older OpenTick from installing half a pack without saying so: it has to be the lowest one that holds everything in the pack
  if (typeof tools.formatNeeded === 'function') { const need = tools.formatNeeded(p), said = Number(raw.format); if (said < need) e(`The pack uses features of pack format ${need} but says "format": ${said}. Set "format" to ${need}: an older OpenTick would otherwise add the pack and quietly leave those parts out.`); else if (said > need) w(`The pack says "format": ${said} but nothing in it needs more than format ${need}. Use ${need}, so that it also works in older versions of OpenTick.`); }
  // "requires": { "app": "0.10.0" } is the lowest OpenTick the pack was made for (a gentle warning in the app, never a refusal)
  if (raw.requires !== undefined) { const ra = raw.requires && typeof raw.requires === 'object' ? raw.requires.app : undefined; if (typeof ra !== 'string' || !/^\d+\.\d+\.\d+$/.test(ra)) e('"requires" must look like { "app": "0.10.0" }.'); else if (tools.appVersion && cmpVersion(ra, tools.appVersion) > 0) w(`The pack says it needs OpenTick ${ra}, and the checks ran on ${tools.appVersion}, so they could not try it as it is meant to be used.`); }
  for (const s of p.sections) { if (!s.fields.length) e(`The section “${s.name}” has no fields.`); if (s.group && !s.fields.some(f => f.key === s.group)) e(`The section “${s.name}” groups by a field that does not exist.`); }
  // tags are for the library only (the app does not use them): up to six, lower case words
  const tags = Array.isArray(raw.tags) ? raw.tags : raw.tags === undefined ? [] : null;
  if (tags === null) e('"tags" must be a list of words, like ["study", "school"].');
  else {
    if (tags.length > TAGS_MAX) e(`At most ${TAGS_MAX} tags.`);
    for (const t of tags) if (typeof t !== 'string' || !TAG_RE.test(t) || t.length > 24) e(`The tag ${JSON.stringify(t)} must be lower-case words joined by hyphens (24 characters at most).`);
    if (!tags.length) w('The pack has no tags, so it will be hard to find by topic. Add one to six in "tags".');
  }
  // themes: readable text matters more than taste
  for (const t of p.themes) {
    const bg = parseColour(t.vars['--bg']), fg = parseColour(t.vars['--text']), acc = parseColour(t.vars['--acc']), onAcc = parseColour(t.vars['--on-acc']), side = parseColour(t.vars['--side']), muted = parseColour(t.vars['--muted']);
    if (bg && fg) { const c = contrast(bg, fg); if (c < 3) e(`The theme “${t.name}”: the text colour on the background has a contrast of ${c.toFixed(1)}:1. It is hard to read; aim for 4.5:1 or more.`); else if (c < 4.5) w(`The theme “${t.name}”: text on the background has a contrast of ${c.toFixed(1)}:1 (4.5:1 or more is recommended).`); }
    if (side && fg) { const c = contrast(side, fg); if (c < 3) e(`The theme “${t.name}”: text on the sidebar has a contrast of ${c.toFixed(1)}:1.`); }
    if (bg && muted && contrast(bg, muted) < 3) w(`The theme “${t.name}”: the “muted” text colour is hard to see on the background (${contrast(bg, muted).toFixed(1)}:1).`);
    if (acc && onAcc && contrast(acc, onAcc) < 3) e(`The theme “${t.name}”: text on the accent colour (buttons) has a contrast of ${contrast(acc, onAcc).toFixed(1)}:1.`);
    if (bg && acc && contrast(bg, acc) < 1.5) w(`The theme “${t.name}”: the accent colour is almost the same as the background.`);
  }
  // things a person would not want published by accident (a reviewer decides)
  const pd = personalData(allStrings(proseOf(raw))); if (pd.length) w('It contains what looks like personal data: ' + pd.join('; ') + '. Packs must not contain anyone’s personal details.');
  const links = allStrings(raw.sections || []).filter(s => /^https?:\/\//i.test(s)).length; if (links) w(`${links} link(s) in the entries: the reviewer will look at where they lead.`);
  const entries = p.sections.reduce((n, s) => n + s.entries.length, 0);
  // format 6 (OpenTick 0.11): panels, a kit for drawings, theme extras. A panel with its own code is allowed, and a reviewer is told to read it: it runs in a sandbox with no network,
  // but it is still code somebody wrote. Everything else is data.
  const panels = p.panels || [], codePanels = panels.filter(x => !x.embed), kit = p.draw ? (p.draw.palettes || []).length + (p.draw.papers || []).length + (p.draw.stencils || []).length : 0, looks = p.themes.filter(t => t.look).length;
  if (codePanels.length) w(`${codePanels.length} panel(s) run their own code (${codePanels.map(x => x.name).join(', ')}). It runs in a sandbox without internet and only does what the pack's permissions allow, but the reviewer reads every line before publishing.`);
  if (codePanels.length && !(p.permissions && Object.keys(p.permissions).length) && !(raw.permissions && Object.keys(raw.permissions).length)) w('The code of a panel can only use what the pack asks permission for, and this pack asks for nothing: check that the panel is meant to work without any data.');
  const row = errors.length ? null : {
    code: codeFor(id), id, file, name: p.name, version: p.version, author: p.author, description: p.description, license: p.license, sections: p.sections.length, themes: p.themes.length, entries, tags: tags || [],
    ...(sets.icons.length ? { icons: sets.icons.length } : {}), ...(sets.extras.length ? { extras: sets.extras.length } : {}), ...(sets.buttons.length ? { buttons: sets.buttons.length } : {}),
    ...(panels.length ? { panels: panels.length } : {}), ...(codePanels.length ? { codePanels: codePanels.length } : {}), ...(kit ? { draw: kit } : {}), ...(looks ? { looks } : {}), ...(Number(raw.format) ? { format: Number(raw.format) } : {}),
    size: bytes.length, sha256: sha256(bytes),
  };
  return { id, ok: !errors.length, errors, warnings, row, pack: p };
}

/* A bundle: bundles/<id>.json, a short list of packs from this library that belong together, with a code of its own.
   file: 'bundles/<id>.json'   bytes: a Buffer   readBundle: OpenTick's own reading of a bundle (app.bundle)   packIds: the ids of the packs in the library that pass the rules
   -> { id, ok, errors, warnings, row, bundle } */
export function inspectBundle(file, bytes, readBundle, packIds) {
  const errors = [], warnings = [], e = m => errors.push(m), w = m => warnings.push(m);
  const mm = /^bundles\/([^/]+)\.json$/.exec(file), id = mm ? mm[1] : '';
  const bad = () => ({ id, ok: false, errors, warnings, row: null });
  if (!mm) { e('A bundle file must be directly inside bundles/ and end in .json.'); return bad(); }
  if (!ID_RE.test(id) || id.length > 40) e('The file name (the bundle’s id) must be lower-case words joined by hyphens, at most 40 characters: like "study-kit".');
  if (bytes.length > BUNDLE_FILE_MAX) e(`The file is ${Math.round(bytes.length / 1024)} KB; the limit for a bundle is ${BUNDLE_FILE_MAX / 1024} KB. A bundle is only a list.`);
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) e('The file starts with a byte-order mark (BOM). Save it as plain UTF-8 without one.');
  let text; try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch (x) { e('The file is not valid UTF-8 text.'); return bad(); }
  let raw; try { raw = JSON.parse(text); } catch (x) { e('The file is not valid JSON: ' + x.message); return bad(); }
  let r; try { r = readBundle(raw); } catch (x) { e('OpenTick does not accept this file: ' + (x && x.message || x)); return bad(); }
  const b = r.bundle;
  for (const m of r.warnings) e('OpenTick had to change something while reading it: ' + m);
  if (raw.format !== 1) e('"format" must be 1.');
  if (b.id !== id) e(`The bundle says id "${b.id}" but the file is called ${id}.json. They must be the same.`);
  if (!SEMVER.test(b.version)) e(`The version "${b.version}" is not like 1.2.3.`);
  if (!LICENSES.includes(b.license)) e(`The licence "${b.license}" is not one of: ${LICENSES.join(', ')}.`);
  if (!b.author) e('The author is missing.');
  if (b.name.length < 3) e('The name is too short.');
  if (b.description.length < 10) e('The description is missing or too short (say what the bundle is for, in a sentence).');
  if (b.packs.length < 2) e('A bundle needs at least two packs; for one pack, share the pack.');
  if (b.packs.length > BUNDLE_MAX) e(`At most ${BUNDLE_MAX} packs.`);
  for (const x of b.packs) if (!packIds.has(x.id)) e(`It lists the pack "${x.id}", which is not in this library (or does not pass the rules).`);
  if (b.packs.length && b.packs.every(x => x.optional)) w('Every pack in it is optional, so nothing is ticked when it is opened.');
  if (b.packs.some(x => !x.note)) w('Some packs have no "note": a few words on why each is in the bundle help people choose.');
  const tags = Array.isArray(raw.tags) ? raw.tags : raw.tags === undefined ? [] : null;
  if (tags === null) e('"tags" must be a list of words, like ["study", "school"].');
  else { if (tags.length > TAGS_MAX) e(`At most ${TAGS_MAX} tags.`); for (const t of tags) if (typeof t !== 'string' || !TAG_RE.test(t) || t.length > 24) e(`The tag ${JSON.stringify(t)} must be lower-case words joined by hyphens (24 characters at most).`); if (!tags.length) w('The bundle has no tags, so it will be hard to find by topic. Add one to six in "tags".'); }
  const pd = personalData(allStrings(raw)); if (pd.length) w('It contains what looks like personal data: ' + pd.join('; ') + '.');
  const row = errors.length ? null : { code: codeForBundle(id), id, file, name: b.name, version: b.version, author: b.author, description: b.description, license: b.license, packs: b.packs.map(x => x.id), tags: tags || [], size: bytes.length, sha256: sha256(bytes) };
  return { id, ok: !errors.length, errors, warnings, row, bundle: b };
}

/* What an UPDATE changes, for the person who reviews it.
   A pull request that edits a published pack or bundle gets every check a new one gets (the whole file is read again and judged by the same rules above) and, because
   people already have the old version, a comparison with it: the things that decide whether installed copies keep working, and the things that ask more of the person.
   oldPack / newPack: OpenTick's reading of the two files (what parse(...).pack gives). -> { warnings }   (nothing here stops a pull request: a reviewer decides) */
const byKey = (list, k = 'key') => new Map((Array.isArray(list) ? list : []).filter(x => x && x[k] !== undefined).map(x => [x[k], x]));
const names = (ids, max = 6) => ids.slice(0, max).map(x => `“${x}”`).join(', ') + (ids.length > max ? ` and ${ids.length - max} more` : '');
const hostsIn = v => { const out = new Set(); for (const s of allStrings(v)) for (const m of s.match(/https?:\/\/[^\s"'<>)\]]+/gi) || []) { try { out.add(new URL(m).hostname.toLowerCase()); } catch (e) { /* not an address */ } } return out; };
const capMap = p => { const m = new Map(); for (const s of (p.permissions && p.permissions.sections) || []) for (const c of s.capabilities || []) m.set(`${s.id}.${c.id}`, c); return m; };
// is scope b wider than scope a? (a field it did not name, or records widened from "made by the pack" to "linked to it")
function wider(a, b) {
  a = a || {}; b = b || {};
  if (Array.isArray(b.fields) && b.fields.some(f => !(a.fields || []).includes(f))) return true;
  if (b.records && b.records !== a.records && !(b.records === 'pack-created' && a.records === 'pack-linked')) return true;
  return false;
}
export function inspectUpdate(oldP, newP, kind = 'pack') {
  const warnings = [], w = m => warnings.push(m), was = `version ${oldP.version}`;
  if (kind === 'bundle') {
    const o = byKey(oldP.packs, 'id'), n = byKey(newP.packs, 'id');
    const gone = [...o.keys()].filter(id => !n.has(id)), added = [...n.keys()].filter(id => !o.has(id));
    if (gone.length) w(`Compared with ${was}: it no longer lists ${names(gone)}. People who already added the bundle keep those packs.`);
    if (added.length) w(`Compared with ${was}: it now also lists ${names(added)}. Check that each is worth suggesting to everyone who opens this bundle.`);
    return { warnings };
  }
  // sections: the key is what ties an installed section to the pack, so a removed (or renamed) key means installed copies keep an orphan and get a second section
  const os = byKey(oldP.sections), ns = byKey(newP.sections);
  const goneS = [...os.keys()].filter(k => !ns.has(k)), addedS = [...ns.keys()].filter(k => !os.has(k));
  if (goneS.length) w(`Compared with ${was}: the section${goneS.length > 1 ? 's' : ''} ${names(goneS)} ${goneS.length > 1 ? 'are' : 'is'} gone. People who installed it keep ${goneS.length > 1 ? 'them' : 'it'} but ${goneS.length > 1 ? 'they' : 'it'} will not be updated${addedS.length ? '; if a key was only renamed (' + names(addedS) + '), installed copies get a second section instead of an update. Keep the old key.' : '.'}`);
  const fieldChanges = (label, oldFields, newFields) => {
    const of = byKey(oldFields), nf = byKey(newFields), lost = [...of.keys()].filter(k => !nf.has(k));
    if (lost.length) w(`Compared with ${was}: ${label} no longer has the field${lost.length > 1 ? 's' : ''} ${names(lost)}. People who already have the pack keep the field, and what they typed in it, as their own; new installs do not get it.`);
    for (const [k, f] of nf) { const g = of.get(k); if (!g) continue;
      if (g.type !== f.type) w(`Compared with ${was}: in ${label} the field “${k}” changed from ${g.type} to ${f.type}; values people already entered may not fit.`);
      else if (Array.isArray(g.opts) && Array.isArray(f.opts)) { const dropped = g.opts.filter(x => !f.opts.includes(x)); if (dropped.length) w(`Compared with ${was}: in ${label} the field “${k}” no longer offers ${names(dropped)}; entries that use ${dropped.length > 1 ? 'them' : 'it'} keep the old text.`); } }
  };
  for (const [k, s] of ns) { const o = os.get(k); if (o) fieldChanges(`the section “${k}”`, o.fields, s.fields); }
  const ox = byKey(oldP.extends, 'key'), nx = byKey(newP.extends, 'key'); // task and note fields
  const goneX = [...ox.keys()].filter(k => !nx.has(k)); if (goneX.length) w(`Compared with ${was}: the task or note field group${goneX.length > 1 ? 's' : ''} ${names(goneX)} ${goneX.length > 1 ? 'are' : 'is'} gone.`);
  for (const [k, x] of nx) { const o = ox.get(k); if (o) fieldChanges(`the field group “${k}”`, o.fields, x.fields); }
  for (const [what, a, b] of [['theme', oldP.themes, newP.themes], ['icon set', oldP.icons, newP.icons], ['button', oldP.buttons, newP.buttons]]) {
    const key = what === 'theme' ? 'name' : 'key', o = byKey(a, key), n = byKey(b, key), lost = [...o.keys()].filter(k => !n.has(k));
    if (lost.length) w(`Compared with ${was}: the ${what}${lost.length > 1 ? 's' : ''} ${names(lost)} ${lost.length > 1 ? 'are' : 'is'} not in this version any more; the update screen tells people so.`);
  }
  // what the pack can DO: a new action, and anything it now asks the person to allow (OpenTick asks again for these; it never applies them quietly)
  const ops = p => new Set((p.sections || []).flatMap(s => (s.actions || []).map(a => a.op)).filter(Boolean)), oo = ops(oldP), newOps = [...ops(newP)].filter(x => !oo.has(x));
  if (newOps.length) w(`Compared with ${was}: it adds the action${newOps.length > 1 ? 's' : ''} ${names(newOps)}.`);
  const oc = capMap(oldP), nc = capMap(newP), newCaps = [], widerCaps = [];
  for (const [k, c] of nc) { const o = oc.get(k); if (!o) newCaps.push(c.required ? k + ' (required)' : k); else if (wider(o.scope, c.scope)) widerCaps.push(k); }
  if (newCaps.length) w(`Compared with ${was}: it asks for NEW permission${newCaps.length > 1 ? 's' : ''}: ${names(newCaps, 8)}. OpenTick will ask people before an update that wants more, and never applies it quietly; check that each permission is explained to the person in its “reason”.`);
  if (widerCaps.length) w(`Compared with ${was}: it asks for a WIDER scope on ${names(widerCaps, 8)} (more fields, or more records). OpenTick asks again; check that it is needed.`);
  const goneCaps = [...oc.keys()].filter(k => !nc.has(k)); if (goneCaps.length) w(`Compared with ${was}: it no longer asks for ${names(goneCaps, 8)}.`);
  const osl = byKey(oldP.permissions && oldP.permissions.slots, 'id'), nsl = byKey(newP.permissions && newP.permissions.slots, 'id');
  const slotsGone = [...osl.keys()].filter(k => !nsl.has(k)), slotsNew = [...nsl.keys()].filter(k => !osl.has(k));
  if (slotsNew.length) w(`Compared with ${was}: it adds the slot${slotsNew.length > 1 ? 's' : ''} ${names(slotsNew)} (the person picks which section each one means).`);
  if (slotsGone.length) w(`Compared with ${was}: the slot${slotsGone.length > 1 ? 's' : ''} ${names(slotsGone)} ${slotsGone.length > 1 ? 'are' : 'is'} gone. Nothing in the pack may still point at ${slotsGone.length > 1 ? 'them' : 'it'}; OpenTick refuses a reference field aimed at a slot the pack does not declare.`);
  // links, licence, size
  const oh = hostsIn(oldP.sections), newHosts = [...hostsIn(newP.sections)].filter(h => !oh.has(h)); if (newHosts.length) w(`Compared with ${was}: it now links to ${newHosts.slice(0, 6).join(', ')}${newHosts.length > 6 ? ' and more' : ''}, which the old version did not. The reviewer will look at where they lead.`);
  if (oldP.license !== newP.license) w(`The licence changed from ${oldP.license} to ${newP.license}. People who already have the old version keep the old terms.`);
  return { warnings };
}
