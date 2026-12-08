// scripts/build-site.mjs: what gets published is exactly the packs, an index that describes them truthfully, and the website; and a broken pack
// stops the whole thing instead of being published.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { sandbox, countIn } from './helpers.mjs';
const NP = countIn('packs'), NB = countIn('bundles');
import { codeFor, codeForBundle } from '../scripts/lib/codes.mjs';
const sb = sandbox(), sha = b => createHash('sha256').update(b).digest('hex');

{
  const r = sb.node('build-site.mjs'); assert.equal(r.status, 0, r.out); assert.match(r.out, new RegExp(`Built ${NP} pack\\(s\\) and ${NB} bundle\\(s\\)`));
  const out = join(sb.dir, '_site'), idx = JSON.parse(readFileSync(join(out, 'index.json'), 'utf8'));
  assert.equal(idx.opentick, 'pack-index'); assert.equal(idx.format, 1); assert.ok(!('usage' in idx) && !('service' in idx), 'no service: no address in the index'); assert.match(idx.updated, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(idx.packs.length, NP);
  const ids = readdirSync(join(sb.dir, 'packs')).filter(f => f.endsWith('.json')).map(f => f.replace(/\.json$/, '')).sort();
  assert.deepEqual(idx.packs.map(p => p.id).sort(), ids, 'every pack is listed, and nothing else');
  const names = idx.packs.map(p => p.name.toLowerCase()); assert.deepEqual(names, [...names].sort(), 'listed by name');
  for (const p of idx.packs) {
    assert.equal(p.file, `packs/${p.id}.json`); assert.equal(p.code, codeFor(p.id), 'the code comes from the id'); assert.match(p.code, /^[0-9A-Z]{4}-[0-9A-Z]{4}$/);
    const served = readFileSync(join(out, p.file)), source = readFileSync(join(sb.dir, p.file));
    assert.equal(served.length, p.size, 'size is the size of the file that is served'); assert.equal(sha(served), p.sha256, 'the hash is the hash of the file that is served');
    assert.ok(served.equals(source), 'the pack is published byte for byte as it was reviewed');
    const j = JSON.parse(served.toString('utf8')); assert.equal(j.name, p.name); assert.equal(j.version, p.version); assert.ok(Array.isArray(p.tags));
    assert.equal(p.sections, (j.sections || []).length); assert.equal(p.themes, (j.themes || []).length);
    assert.equal(p.entries, (j.sections || []).reduce((n, s) => n + (s.entries || []).length, 0));
  }
  // what each row says it holds is what the file holds (an older OpenTick ignores these keys; a newer one shows them before anything is added)
  for (const p of idx.packs) { const j = JSON.parse(readFileSync(join(out, p.file), 'utf8')); assert.equal(p.icons || 0, (j.icons || []).length, p.id + ': icon sets'); assert.equal(p.buttons || 0, (j.buttons || []).length, p.id + ': buttons'); assert.equal(!!p.extras, (j.extends || []).length > 0, p.id + ': task or note fields'); }
  assert.match(idx.library, /^\d+\.\d+\.\d+$/, 'the index says which version of the library made it'); assert.equal(idx.library, JSON.parse(readFileSync(join(sb.dir, 'package.json'), 'utf8')).version);
  assert.equal((idx.bundles || []).length, NB, 'every bundle is listed'); const bnames = (idx.bundles || []).map(b => b.name.toLowerCase()); assert.deepEqual(bnames, [...bnames].sort(), 'by name');
  for (const b of idx.bundles || []) {
    assert.equal(b.file, `bundles/${b.id}.json`); assert.equal(b.code, codeForBundle(b.id)); assert.match(b.code, /^[0-9A-Z]{4}-[0-9A-Z]{4}$/); assert.ok(!idx.packs.some(p => p.code === b.code), 'a bundle never shares a code with a pack');
    const served = readFileSync(join(out, b.file)); assert.equal(sha(served), b.sha256); assert.equal(served.length, b.size); assert.ok(served.equals(readFileSync(join(sb.dir, b.file))), 'published byte for byte');
    for (const id of b.packs) assert.ok(idx.packs.some(p => p.id === id), `${b.id} lists ${id}, which is in the index`);
  }
  assert.equal(new Set(idx.packs.map(p => p.code)).size, idx.packs.length, 'no two packs share a code');
  assert.ok(existsSync(join(out, '.nojekyll')), 'GitHub Pages must not rewrite the files');
  for (const f of ['index.html', 'style.css', 'app.js']) assert.ok(existsSync(join(out, f)), f + ' is published');
  assert.ok(!existsSync(join(out, 'scripts')) && !existsSync(join(out, 'package.json')) && !existsSync(join(out, 'report')), 'only the website and the packs are published');
  // building twice gives the same bytes (apart from the date, which is the same day)
  const again = sb.node('build-site.mjs'); assert.equal(again.status, 0); assert.equal(readFileSync(join(out, 'index.json'), 'utf8'), JSON.stringify(idx, null, 2) + '\n');
}
// --out
{ const r = sb.node('build-site.mjs', '--out', join(sb.dir, 'elsewhere')); assert.equal(r.status, 0, r.out); assert.ok(existsSync(join(sb.dir, 'elsewhere', 'index.json'))); }
// the usage service's address: published only when USAGE_URL is a good address; a wrong one stops the build instead of quietly publishing without figures
{
  const out = join(sb.dir, 'with-usage'), r = sb.nodeEnv({ USAGE_URL: ' https://opentick-usage.example.workers.dev/ ' }, 'build-site.mjs', '--out', out); assert.equal(r.status, 0, r.out);
  const idx = JSON.parse(readFileSync(join(out, 'index.json'), 'utf8')); assert.equal(idx.usage, 'https://opentick-usage.example.workers.dev', 'tidied: no spaces, no trailing slash'); assert.equal(idx.service, idx.usage, 'the same address under the name the sign-in, ratings and reports use'); assert.equal(idx.packs.length, NP); assert.equal(idx.opentick, 'pack-index'); assert.equal(idx.format, 1, 'still format 1: an older OpenTick ignores the extra key');
  const none = sb.nodeEnv({ USAGE_URL: '' }, 'build-site.mjs', '--out', join(sb.dir, 'no-usage')); assert.equal(none.status, 0, none.out); { const j = JSON.parse(readFileSync(join(sb.dir, 'no-usage', 'index.json'), 'utf8')); assert.ok(!('usage' in j) && !('service' in j), 'an empty variable is no service'); }
  for (const bad of ['http://usage.example.workers.dev', 'usage.example.workers.dev', 'https://usage.example.workers.dev?x=1', 'https://user:pw@usage.example.workers.dev']) {
    const dir = join(sb.dir, 'bad-usage'); const b = sb.nodeEnv({ USAGE_URL: bad }, 'build-site.mjs', '--out', dir); assert.equal(b.status, 1, bad); assert.match(b.out, /USAGE_URL must be an https address/); assert.ok(!existsSync(join(dir, 'index.json')), 'nothing was published with a wrong address: ' + bad);
  }
}
// a pack that breaks a rule: nothing is published
sb.write('packs/study-planner.json', sb.read('packs/study-planner.json').replace('"license"', '"licence-not-valid"'));
{ const r = sb.node('build-site.mjs', '--out', join(sb.dir, 'bad')); assert.equal(r.status, 1, r.out); assert.match(r.out, /Not publishing/); assert.ok(!existsSync(join(sb.dir, 'bad', 'index.json')), 'nothing was written'); }
sb.reset();
{ sb.write('packs/oops.json', '{ not json'); const r = sb.node('build-site.mjs', '--out', join(sb.dir, 'bad2')); assert.equal(r.status, 1); assert.match(r.out, /packs\/oops\.json/); assert.ok(!existsSync(join(sb.dir, 'bad2'))); }
sb.reset();
// a stray file in packs/ also stops it
{ sb.write('packs/readme.txt', 'x'); const r = sb.node('build-site.mjs', '--out', join(sb.dir, 'bad3')); assert.equal(r.status, 1); assert.match(r.out, /only pack files/); }
sb.reset();
// a link in a page to a file that does not exist stops it too (it would be a dead link on GitHub and on the site)
{ sb.write('docs/oops.md', '# Oops\n\nSee [the licences](../licences.md).\n'); const r = sb.node('build-site.mjs', '--out', join(sb.dir, 'bad4')); assert.equal(r.status, 1, r.out); assert.match(r.out, /oops\.md.*does not exist/); }
sb.reset();
sb.done();
console.log('build tests passed (index matches the files, hashes, codes, usage address, website, nothing published when a pack is broken or a link is dead)');
