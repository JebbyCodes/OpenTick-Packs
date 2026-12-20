// The pictures: scripts/lib/shots.mjs reads a folder of screenshots safely, the site build copies them and lists them in the index, and the website shows them:
// a small picture on each card, a picture with look buttons in a pack's window, the look that matches the visitor (their device, what they picked, or what their OpenTick
// said after the # of the address), a hello that is read only when it is well formed and is removed from the address, a missing picture that takes itself away.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadApp } from '../scripts/lib/app.mjs';
import { build } from '../scripts/build-site.mjs';
import { readShots } from '../scripts/lib/shots.mjs';
import { serveDir } from '../scripts/serve.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
await loadApp();

// a folder like the one scripts/screenshots.mjs makes (a 1×1 picture stands in for each; the real ones are checked by hand and by scripts/screenshots.mjs --check)
const JPEG = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=', 'base64');
const BIG = Buffer.concat([JPEG, Buffer.alloc(1000)]); // (a real picture is far bigger than 500 bytes; a stub smaller than that counts as empty)
const dir = mkdtempSync(join(tmpdir(), 'packs-shots-'));
const make = (id, looks) => { mkdirSync(join(dir, id), { recursive: true }); for (const l of looks) writeFileSync(join(dir, id, l + '.jpg'), BIG); };
make('study-planner', ['dark', 'light', 'glass']); make('calm-themes', ['theme-0', 'theme-1']); make('focus-kit', ['dark', 'glass']); make('Bad_Id', ['dark']); make('garden-journal', ['dark']);
writeFileSync(join(dir, 'garden-journal', 'dark.jpg'), Buffer.alloc(10)); // empty: not listed
writeFileSync(join(dir, 'manifest.json'), JSON.stringify({ opentick: 'pack-shots', format: 1, items: {
  'study-planner': { kind: 'pack', looks: [{ id: 'dark', name: 'Dark', kind: 'app' }, { id: 'light', name: 'Light', kind: 'app' }, { id: 'glass', name: 'Glass', kind: 'app' }, { id: 'theme-3', name: 'Missing', kind: 'pack' }, { id: '../x', name: 'Bad' }] },
  'calm-themes': { kind: 'pack', looks: [{ id: 'theme-0', name: 'Forest <b>x</b>', kind: 'pack' }, { id: 'theme-1', name: 'Dusk', kind: 'pack' }] },
  'focus-kit': { kind: 'bundle', looks: [{ id: 'dark', name: 'Dark', kind: 'app' }, { id: 'glass', name: 'Glass', kind: 'app' }] },
  'Bad_Id': { kind: 'pack', looks: [{ id: 'dark', name: 'Dark' }] }, 'garden-journal': { kind: 'pack', looks: [{ id: 'dark', name: 'Dark', kind: 'app' }] }, 'nobody-here': { kind: 'pack', looks: [{ id: 'dark', name: 'Dark' }] } }, skipped: {} }));

// 1. reading the folder
const read = readShots(dir);
assert.deepEqual(Object.keys(read).sort(), ['calm-themes', 'focus-kit', 'study-planner'], 'only ids that are safe and have at least one real picture');
assert.ok(!('Bad_Id' in read) && !('garden-journal' in read), 'an unsafe id, and a picture that is empty, are left out'); assert.ok(!('nobody-here' in read), 'a picture that is not there is not listed');
assert.deepEqual(read['study-planner'].map(l => l.id), ['dark', 'light', 'glass'], 'a look with no file, and an odd id, are left out'); assert.equal(read['calm-themes'][0].name, 'Forest <b>x</b>', 'a name is kept as text (the page shows it as text)');
assert.deepEqual(readShots(join(dir, 'nowhere')), {}); assert.deepEqual(readShots(''), {});

// 2. the build copies them and lists them
const out = mkdtempSync(join(tmpdir(), 'packs-site-shots-')), { index } = await build(out, '', dir);
const row = id => [...index.packs, ...(index.bundles || [])].find(r => r.id === id);
assert.deepEqual(row('study-planner').shots.map(s => s.id), ['dark', 'light', 'glass']); assert.deepEqual(row('focus-kit').shots.map(s => s.id), ['dark', 'glass'], 'a bundle has them too'); assert.equal(row('garden-journal').shots, undefined, 'no pictures, no list');
assert.ok(existsSync(join(out, 'shots', 'study-planner', 'glass.jpg')) && !existsSync(join(out, 'shots', 'Bad_Id')) && !existsSync(join(out, 'shots', 'nobody-here')), 'only what the index lists is published');
assert.equal(row('study-planner').code.length, 9, 'a row keeps its own code (a count once overwrote it)');
const plain = await build(mkdtempSync(join(tmpdir(), 'packs-site-plain-')), '', ''); assert.ok(plain.index.packs.every(r => !r.shots), 'without a folder, the index is as before');

// 3. the website
const server = await serveDir(out), base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ args: typeof process.getuid === 'function' && process.getuid() === 0 ? ['--no-sandbox'] : [] });
const errs = [], foreign = [];
async function open(opts = {}, url = base, w = 1200, h = 800) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: opts.scheme || 'dark', ...(opts.storage ? { storageState: opts.storage } : {}) }), p = await ctx.newPage();
  p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) errs.push(m.text()); });
  p.on('request', r => { if (!/^(http:\/\/127\.0\.0\.1:|data:|about:)/.test(r.url())) foreign.push(r.url()); });
  await p.goto(url); await p.waitForSelector('.card'); return { ctx, p };
}
const hello = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const src = async (p, id) => (await p.getAttribute(`.card[aria-label*="${row(id).code}"] .thumb`, 'src')) || '';
const fits = async p => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1), 'no sideways scroll');

{ // the device decides when nothing else does
  const dark = await open({ scheme: 'dark' }); await dark.p.waitForSelector('.thumb');
  assert.equal(await dark.p.locator('.card .thumb').count(), 3, 'a small picture on each card that has pictures (a pack, a bundle, a theme pack)');
  assert.match(await src(dark.p, 'study-planner'), /shots\/study-planner\/dark\.jpg$/); assert.match(await src(dark.p, 'focus-kit'), /shots\/focus-kit\/dark\.jpg$/); assert.match(await src(dark.p, 'calm-themes'), /shots\/calm-themes\/theme-0\.jpg$/, 'a theme pack shows its own theme');
  assert.equal(await dark.p.locator(`.card[aria-label*="${row('garden-journal').code}"] .thumb`).count(), 0, 'a card with no pictures has none');
  await dark.p.click(`.card[aria-label*="${row('study-planner').code}"]`); await dark.p.waitForSelector('#dlg .shot .shot-img');
  assert.equal(await dark.p.locator('#dlg .shot-t').count(), 3); assert.equal(await dark.p.locator('#dlg .shot-t[aria-pressed=true]').innerText(), 'Dark');
  await dark.p.waitForFunction(() => { const i = document.querySelector('#dlg .shot-img'); return i && i.complete && i.naturalWidth > 0; });
  assert.match(await dark.p.getAttribute('#dlg .shot-img', 'alt'), /Study planner in the Dark look/); assert.doesNotMatch(await dark.p.innerText('#dlg .shot figcaption'), /Matches your OpenTick/, 'no hello, no claim');
  await dark.p.click('#dlg .shot-t:has-text("Glass")'); assert.match(await dark.p.getAttribute('#dlg .shot-img', 'src'), /glass\.jpg$/); assert.equal(await dark.p.locator('#dlg .shot-t[aria-pressed=true]').innerText(), 'Glass');
  assert.equal(await dark.p.evaluate(() => localStorage.getItem('opentick-packs-look')), 'glass', 'what they picked is remembered (one word)'); 
  const keys = await dark.p.evaluate(() => Object.keys(localStorage)); assert.ok(keys.every(k => /^opentick/.test(k)), 'nothing else is stored: ' + keys);
  await dark.p.click('#dlg .close'); await dark.p.waitForTimeout(100); assert.match(await src(dark.p, 'study-planner'), /glass\.jpg$/, 'the small pictures follow the look they picked');
  await dark.p.reload(); await dark.p.waitForSelector('.thumb'); assert.match(await src(dark.p, 'study-planner'), /glass\.jpg$/, 'and it is still the look next time');
  const light = await open({ scheme: 'light' }); await light.p.waitForSelector('.thumb'); assert.match(await src(light.p, 'study-planner'), /light\.jpg$/, 'a light device starts with Light');
  assert.match(await src(light.p, 'focus-kit'), /glass\.jpg$|dark\.jpg$/, 'a bundle with no Light picture falls back to the nearest look: ' + await src(light.p, 'focus-kit'));
  await dark.ctx.close(); await light.ctx.close();
}
{ // the hello from OpenTick: after the #, read, kept for the tab, and taken out of the address
  const { ctx, p } = await open({ scheme: 'dark' }, base + '#&ot=' + hello({ v: 1, look: 'glass', name: 'Glass' })); await p.waitForSelector('.thumb');
  assert.equal(await p.evaluate(() => location.hash), '', 'the address is cleaned as soon as it is read'); assert.match(await src(p, 'study-planner'), /glass\.jpg$/, 'the look of their OpenTick wins over their device');
  await p.click(`.card[aria-label*="${row('study-planner').code}"]`); await p.waitForSelector('#dlg .shot-img'); assert.equal(await p.locator('#dlg .shot-t[aria-pressed=true]').innerText(), 'Glass');
  assert.match(await p.innerText('#dlg .shot figcaption'), /Matches your OpenTick \(Glass\)/); assert.equal(await p.evaluate(() => localStorage.getItem('opentick-packs-look')), null, 'it is not stored for next time (only what they pick here is)');
  await p.click('#dlg .shot-t:has-text("Light")'); assert.doesNotMatch(await p.innerText('#dlg .shot figcaption'), /Matches your OpenTick/, 'they picked another look: no claim'); await p.click('#dlg .close');
  await p.reload(); await p.waitForSelector('.thumb'); assert.match(await src(p, 'study-planner'), /light\.jpg$/, 'what they picked here comes before what OpenTick said');
  await ctx.close();
  // a code and a hello together: the pack opens, the hello is removed, the code stays
  const b = await open({ scheme: 'light' }, base + '#' + row('study-planner').code + '&ot=' + hello({ v: 1, look: 'dark', name: 'Gruvbox Dark' })); await b.p.waitForSelector('#dlg[open] .shot-img');
  assert.equal(await b.p.evaluate(() => location.hash), '#' + row('study-planner').code); assert.equal(await b.p.locator('#dlg .shot-t[aria-pressed=true]').innerText(), 'Dark'); assert.match(await b.p.innerText('#dlg .shot figcaption'), /Matches your OpenTick \(Gruvbox Dark\)/);
  await b.ctx.close();
  // the same tab remembers (and a new tab does not)
  const c = await open({ scheme: 'light' }, base + '#&ot=' + hello({ v: 1, look: 'glass', name: 'Glass' })); await c.p.waitForSelector('.thumb'); await c.p.reload(); await c.p.waitForSelector('.thumb'); assert.match(await src(c.p, 'study-planner'), /glass\.jpg$/, 'still known after a reload in the same tab');
  const c2 = await c.ctx.newPage(); await c2.goto(base); await c2.waitForSelector('.thumb'); assert.match(await c2.getAttribute(`.card[aria-label*="${row('study-planner').code}"] .thumb`, 'src'), /light\.jpg$/, 'a new tab starts from the device again'); await c.ctx.close();
}
{ // a hello that is not well formed is not read (and does not break anything), and a name cannot be markup
  for (const bad of ['!!!', 'e30', hello({ v: 2, look: 'dark' }), hello({ v: 1, look: 'neon' }), hello({ v: 1 }), hello('x'), 'A'.repeat(900)]) {
    const { ctx, p } = await open({ scheme: 'light' }, base + '#&ot=' + bad); await p.waitForSelector('.thumb'); assert.match(await src(p, 'study-planner'), /light\.jpg$/, 'ignored: ' + bad.slice(0, 20)); await ctx.close();
  }
  const { ctx, p } = await open({ scheme: 'light' }, base + '#&ot=' + hello({ v: 1, look: 'dark', name: '<img src=x onerror=window.__pwn=1>Evil' })); await p.waitForSelector('.thumb');
  await p.click(`.card[aria-label*="${row('study-planner').code}"]`); await p.waitForSelector('#dlg .shot-img'); assert.equal(await p.locator('#dlg .shot img').count(), 1, 'a name is text, never a tag'); assert.equal(await p.evaluate(() => window.__pwn), undefined);
  assert.doesNotMatch(await p.innerText('#dlg .shot figcaption'), /[<>]/); await ctx.close();
  // a theme name in a picture's button is text too
  const t = await open({ scheme: 'light' }); await t.p.click(`.card[aria-label*="${row('calm-themes').code}"]`); await t.p.waitForSelector('#dlg .shot-t'); assert.equal(await t.p.locator('#dlg .shot-t >> nth=0').innerText(), 'Forest <b>x</b>'); assert.equal(await t.p.locator('#dlg .shot b').count(), 0); await t.ctx.close();
}
{ // a picture that cannot be had takes itself away; the page keeps working
  server.close(); const s2 = await serveDir(out), base2 = `http://127.0.0.1:${s2.address().port}/`;
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } }), p = await ctx.newPage(); p.on('pageerror', e => errs.push(String(e)));
  await p.route('**/shots/**', r => r.fulfill({ status: 404, body: '' })); await p.goto(base2); await p.waitForSelector('.card'); await p.waitForTimeout(500);
  assert.equal(await p.locator('.card .thumb').count(), 0, 'no broken picture is left on a card');
  await p.click(`.card[aria-label*="${row('study-planner').code}"]`); await p.waitForSelector('#dlg .code strong'); await p.waitForTimeout(500); assert.equal(await p.locator('#dlg .shot').count(), 0, 'or in a window'); assert.match(await p.innerText('#dlg'), /Study planner/);
  await ctx.close(); await s2.close();
}
{ // a phone, and low-resource mode (no small pictures on cards)
  const s3 = await serveDir(out), base3 = `http://127.0.0.1:${s3.address().port}/`;
  const m = await open({ scheme: 'dark' }, base3, 390, 800); await m.p.waitForSelector('.thumb'); await fits(m.p); await m.p.click(`.card[aria-label*="${row('study-planner').code}"]`); await m.p.waitForSelector('#dlg .shot-img'); await fits(m.p);
  const r = await m.p.evaluate(() => { const d = document.querySelector('#dlg').getBoundingClientRect(), i = document.querySelector('#dlg .shot-img').getBoundingClientRect(); return i.left >= d.left && i.right <= d.right + 1; }); assert.ok(r, 'the picture fits its window on a phone'); await m.ctx.close();
  await s3.close();
}
assert.deepEqual(foreign, [], 'nothing was asked of any other address');
assert.deepEqual(errs, [], 'no page error');
await browser.close();
console.log('shots: ok');
