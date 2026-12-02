// scripts/validate.mjs as a pull request would run it: in a copy of the repository with git history, changing things and checking what it says.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { sandbox, countIn } from './helpers.mjs';
const NP = countIn('packs'), NB = countIn('bundles');
const sb = sandbox(), run = (...a) => { const r = sb.node('validate.mjs', ...a); return { ...r, md: sb.exists('report/validate.md') ? sb.read('report/validate.md') : '', json: sb.exists('report/validate.json') ? sb.json('report/validate.json') : null }; };
const edit = (id, fn) => { const p = sb.json(`packs/${id}.json`); fn(p); sb.write(`packs/${id}.json`, JSON.stringify(p, null, 2) + '\n'); };

{ const r = run(); assert.equal(r.status, 0, r.out); assert.match(r.md, /passed/); assert.equal(r.json.packs.length, NP); assert.equal(r.json.bundles.length, NB); assert.ok(r.json.bundles.every(b => /^[0-9A-Z]{4}-[0-9A-Z]{4}$/.test(b.code)), 'bundles have codes too'); assert.ok(r.json.packs.every(p => /^[0-9A-Z]{4}-[0-9A-Z]{4}$/.test(p.code))); }
{ const r = run('--base', 'HEAD'); assert.equal(r.status, 0, r.out); assert.match(r.md, /No pack or bundle files changed/); assert.deepEqual(r.json.perfTargets, [], 'nothing changed, nothing to measure'); }
// changing a published pack without raising its version (the versions are read from the pack, so bumping a bundled pack never breaks this test)
const cur = sb.json('packs/study-planner.json').version, next = cur.replace(/(\d+)$/, n => +n + 1), esc = v => v.replace(/\./g, '\\.');
edit('study-planner', p => { p.description = 'Topics to learn and revise, now with an even better description.'; });
{ const r = run('--base', 'HEAD'); assert.equal(r.status, 1, r.out); assert.match(r.md, new RegExp(`already published as version ${esc(cur)}\\. Raise "version" \\(to ${esc(next)}`)); assert.match(r.md, /❌/); assert.deepEqual(r.json.changed, ['study-planner']); }
edit('study-planner', p => { p.version = next; });
{ const r = run('--base', 'HEAD'); assert.equal(r.status, 0, r.out); assert.match(r.md, /`study-planner` \| `HN6G-1CE5`/, 'the comment shows the code'); assert.deepEqual(r.json.perfTargets, ['study-planner']); assert.ok(!/garden-journal/.test(r.md), 'only what changed is listed'); }
edit('study-planner', p => { p.version = '0.9.0'; }); { const r = run('--base', 'HEAD'); assert.equal(r.status, 1); assert.match(r.md, new RegExp(`already published as version ${esc(cur)}`)); }
edit('study-planner', p => { p.version = next; p.author = 'Someone Else'; }); { const r = run('--base', 'HEAD'); assert.equal(r.status, 0); assert.match(r.md, /author changed from “OpenTick” to “Someone Else”/); }
sb.reset();
// a new pack gets its code before it is merged; its words are shown as text
{ const p = sb.json('packs/garden-journal.json'); p.id = 'my-new-pack'; p.name = 'My new pack'; sb.write('packs/my-new-pack.json', JSON.stringify(p, null, 2) + '\n');
  const r = run('--base', 'HEAD', '--strict-scope'); assert.equal(r.status, 0, r.out); assert.match(r.md, /`my-new-pack` \| `[0-9A-Z]{4}-[0-9A-Z]{4}`/); assert.deepEqual(r.json.perfTargets, ['my-new-pack']); assert.match(r.md, /code.*what people type into OpenTick/); sb.git('add', '-A'); sb.git('commit', '-qm', 'new'); }
{ edit('my-new-pack', p => { p.version = '1.0.1'; p.themes = [{ name: '<img src=x onerror=alert(1)> @octocat', vars: { '--bg': '#777777', '--text': '#808080', '--acc': '#5fbf8a', '--on-acc': '#0d1711' } }]; });
  const r = run('--base', 'HEAD'); assert.equal(r.status, 1, r.out); assert.ok(!/(^|[^\\])<img/.test(r.md), 'a name in a pack can not put markup in the comment (it is escaped)'); assert.match(r.md, /\\<img src=x/); }
sb.reset();
// the machinery changed, not a pack: everything is measured again; and a stranger may not change it
sb.write('site/app.js', sb.read('site/app.js') + '\n// changed\n');
{ const r = run('--base', 'HEAD'); assert.equal(r.status, 0, r.out); assert.equal(r.json.perfTargets.length, NP + 1, 'every pack is measured when the machinery changes (those of the library and the new one)'); }
{ const r = run('--base', 'HEAD', '--strict-scope'); assert.equal(r.status, 1); assert.match(r.md, /site\/app\.js: a pull request from outside the maintainers may only change files in packs\/ and bundles\//); }
sb.reset();
// deleting a pack, and files that do not belong in packs/
sb.remove('packs/calm-themes.json'); { const r = run('--base', 'HEAD', '--strict-scope'); assert.equal(r.status, 0, r.out); assert.match(r.md, /calm-themes\.json\*\* is deleted: its code stops working/); } sb.reset();
sb.write('packs/notes.txt', 'hello'); { const r = run(); assert.equal(r.status, 1); assert.match(r.md, /only pack files \(\.json\) belong in packs/); } sb.reset();
// a broken pack, with and without git
sb.write('packs/broken.json', '{ nope'); { const r = run(); assert.equal(r.status, 1); assert.match(r.md, /packs\/broken\.json:\*\* The file is not valid JSON/); } sb.reset();
// bundles: a list of packs of this library, with a code of its own
const bundleFile = (id, over = {}) => JSON.stringify({ opentick: 'bundle', format: 1, id, name: 'Test kit', version: '1.0.0', author: 'OpenTick', license: 'Unlicense', description: 'Two packs that go well together.', tags: ['test'], packs: [{ id: 'calm-themes', note: 'Colours' }, { id: 'study-planner', note: 'A section' }], ...over }, null, 2) + '\n';
{ sb.write('bundles/test-kit.json', bundleFile('test-kit'));
  const r = run('--base', 'HEAD', '--strict-scope'); assert.equal(r.status, 0, r.out); assert.match(r.md, /`test-kit` \| `[0-9A-Z]{4}-[0-9A-Z]{4}`/, 'a new bundle gets its code in the comment'); assert.deepEqual(r.json.changedBundles, ['test-kit']); assert.deepEqual(r.json.perfTargets, [], 'a bundle is only a list: nothing to measure'); assert.equal(r.json.bundles.length, NB + 1);
  sb.git('add', '-A'); sb.git('commit', '-qm', 'bundle'); }
{ sb.write('bundles/test-kit.json', bundleFile('test-kit', { description: 'Two packs that go well together, now described better.' })); const r = run('--base', 'HEAD'); assert.equal(r.status, 1, r.out); assert.match(r.md, /This bundle is already published as version 1\.0\.0\. Raise "version"/); }
sb.reset();
for (const [what, over, re] of [
  ['a pack that is not in the library', { packs: [{ id: 'calm-themes' }, { id: 'no-such-pack' }] }, /lists the pack "no-such-pack", which is not in this library/],
  ['a single pack', { packs: [{ id: 'calm-themes' }] }, /needs at least two packs/],
  ['a repeated pack', { packs: [{ id: 'calm-themes' }, { id: 'calm-themes' }, { id: 'study-planner' }] }, /could not be used and was left out/],
  ['an id that is not the file name', { id: 'other-kit' }, /says id "other-kit" but the file is called test-kit\.json/],
  ['a licence that is not allowed', { license: 'All rights reserved' }, /licence/i],
  ['a wrong format number', { format: 2 }, /"format" must be 1/],
  ['too many tags', { tags: ['a', 'b', 'c', 'd', 'e', 'f', 'g'] }, /At most 6 tags/],
]) { sb.write('bundles/test-kit.json', bundleFile('test-kit', over)); const r = run(); assert.equal(r.status, 1, what + ': ' + r.out); assert.match(r.md, re, what); sb.reset(); }
sb.write('bundles/readme.txt', 'x'); { const r = run(); assert.equal(r.status, 1); assert.match(r.md, /only bundle files \(\.json\) belong in bundles|bundles\/readme\.txt/); } sb.reset();
sb.write('bundles/Bad Name.json', bundleFile('bad-name')); { const r = run(); assert.equal(r.status, 1); assert.match(r.md, /lower-case words joined by hyphens/); } sb.reset();
// taking a pack out of the library while a bundle lists it is caught before it can break the bundle
sb.remove('packs/soft-icons.json'); { const r = run('--base', 'HEAD'); assert.equal(r.status, 1, r.out); assert.match(r.md, /bundles\/focus-kit\.json:\*\* It lists the pack "soft-icons", which is not in this library/); } sb.reset();
// a bundle pointing at a pack that needs an OpenTick that is newer than the bundle's other packs is fine; one that holds a pack that fails the rules is not
sb.write('packs/study-planner.json', sb.read('packs/study-planner.json').replace('"license"', '"licence-not-valid"')); sb.write('bundles/test-kit.json', bundleFile('test-kit')); { const r = run(); assert.equal(r.status, 1); assert.match(r.md, /bundles\/test-kit\.json:\*\* It lists the pack "study-planner", which is not in this library \(or does not pass the rules\)/); } sb.reset();
// icon packs kept as SVG files: the compiled file must match, and an outside contributor may change the SVG files too
{ const svg = 'sources/soft-icons/soft/replace/bell.svg'; sb.write(svg, sb.read(svg).replace('<path', '<path data-x="1"'));
  let r = run(); assert.equal(r.status, 1, r.out); assert.match(r.md, /packs\/soft-icons\.json: it is not what sources\/soft-icons\/ compiles to/, 'a drawing changed without compiling is caught'); sb.reset(); }
{ const svg = 'sources/soft-icons/soft/replace/bell.svg'; sb.write(svg, sb.read(svg).replace('M6 16.5', 'M6 16.4')); const r = run('--base', 'HEAD', '--strict-scope'); assert.equal(r.status, 1, r.out); assert.doesNotMatch(r.md, /may only change files/, 'the SVG files of an icon pack are in scope for outsiders'); sb.reset(); }
sb.write('sources/soft-icons/notes.txt', 'x'); { const r = run('--base', 'HEAD', '--strict-scope'); assert.equal(r.status, 1); assert.match(r.md, /sources\/soft-icons\/notes\.txt: a pull request from outside the maintainers may only change files/); } sb.reset();
// OpenTick's source missing: a plain message, not a crash
{ const r = sb.nodeEnv({ OPENTICK_DIR: join(sb.dir, 'no-such-opentick') }, 'validate.mjs'); assert.equal(r.status, 2); assert.match(r.out, /OpenTick's source was not found/); assert.ok(!/at file:|\n\s+at /.test(r.out), 'a plain message, not a stack trace'); }
sb.done();
console.log('validate tests passed (version bump, author change, new pack code, escaping, scope, deletions, broken files, bundles, OpenTick missing)');
