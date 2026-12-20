// The screenshot maker, on a few real packs: the right looks for each kind of pack, real pictures (different from one look to the next), a pack OpenTick refuses is reported
// and not photographed, and it never reaches the internet.
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, existsSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT, openTickDir } from '../scripts/lib/app.mjs';
import { shoot, readShots, SIZE } from '../scripts/screenshots.mjs';

const app = join(openTickDir(), 'dist', 'index.html'); assert.ok(existsSync(app), 'OpenTick is built (node build-app.mjs in its folder)');
const out = mkdtempSync(join(tmpdir(), 'packs-shots-run-')), bad = join(out, 'broken.json'); writeFileSync(bad, '{ this is not a pack');
const m = await shoot({ app, out, packs: [{ id: 'reading-tracker', file: join(ROOT, 'packs', 'reading-tracker.json') }, { id: 'calm-themes', file: join(ROOT, 'packs', 'calm-themes.json') }, { id: 'broken', file: bad }], bundles: [{ id: 'focus-kit', file: join(ROOT, 'bundles', 'focus-kit.json') }], records: 6 });
const ids = o => o.looks.map(l => l.id);
assert.deepEqual(ids(m.items['reading-tracker']), ['dark', 'light', 'glass'], 'a pack with sections: the three looks of OpenTick (and the themes it has, if any)');
assert.ok(ids(m.items['calm-themes']).length >= 2 && ids(m.items['calm-themes']).every(i => /^theme-\d$/.test(i)), 'a theme pack: only its own themes: ' + ids(m.items['calm-themes']));
assert.ok(m.items['calm-themes'].looks.every(l => l.kind === 'pack') && m.items['reading-tracker'].looks.every(l => l.kind === 'app'));
assert.ok(ids(m.items['focus-kit']).includes('dark') && m.items['focus-kit'].kind === 'bundle', 'a bundle is photographed with all of its packs in');
assert.ok(m.skipped.broken && !existsSync(join(out, 'broken')), 'a pack OpenTick cannot take is reported, and has no folder: ' + JSON.stringify(m.skipped));
const bytes = (id, look) => readFileSync(join(out, id, look + '.jpg')), sha = b => createHash('sha256').update(b).digest('hex');
for (const [id, it] of Object.entries(m.items)) for (const l of it.looks) { const b = bytes(id, l.id); assert.ok(b.length > 8000 && b[0] === 0xff && b[1] === 0xd8, `${id}/${l.id} is a real JPEG (${b.length} bytes)`); }
const rt = ['dark', 'light', 'glass'].map(l => sha(bytes('reading-tracker', l))); assert.equal(new Set(rt).size, 3, 'each look is a different picture');
assert.equal(new Set(m.items['calm-themes'].looks.map(l => sha(bytes('calm-themes', l.id)))).size, m.items['calm-themes'].looks.length, 'and so is each theme');
assert.ok(Object.values(m.items).every(it => !it.notes), 'no page error while taking them: ' + JSON.stringify(Object.values(m.items).map(i => i.notes)));
assert.equal(m.width, SIZE.width); assert.ok(statSync(join(out, 'manifest.json')).size > 100);
const read = readShots(out); assert.deepEqual(Object.keys(read).sort(), ['calm-themes', 'focus-kit', 'reading-tracker'], 'what the site build reads is what was made');
console.log('screenshots: ok');
