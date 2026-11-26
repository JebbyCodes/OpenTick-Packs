// The website in a real browser: it lists the packs, searches and filters, opens a pack (code, buttons, a look inside), follows a #CODE link, fits a phone,
// and shows a hostile index and pack as plain text only.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, mkdirSync, writeFileSync, cpSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT, loadApp } from '../scripts/lib/app.mjs';
import { build } from '../scripts/build-site.mjs';
import { serveDir } from '../scripts/serve.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
await loadApp(); // (says clearly if OpenTick's source is missing)

const out = mkdtempSync(join(tmpdir(), 'packs-site-')), { index } = await build(out, ''), server = await serveDir(out), base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ args: typeof process.getuid === 'function' && process.getuid() === 0 ? ['--no-sandbox'] : [] });
const errs = [];
async function page(w = 1200, h = 800, url = base) { const ctx = await browser.newContext({ viewport: { width: w, height: h } }), p = await ctx.newPage(); p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); await p.goto(url); return { ctx, p }; }
const fits = async p => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1), 'no sideways scroll');

{ // the library as it is
  const { ctx, p } = await page();
  await p.waitForSelector('.card'); assert.equal(await p.locator('.card').count(), index.packs.length);
  assert.match(await p.innerText('#status'), new RegExp(`${index.packs.length} packs?`));
  const first = index.packs.find(r => r.id === 'study-planner');
  await p.fill('#q', 'garden'); assert.equal(await p.locator('.card').count(), 1); assert.match(await p.innerText('.card'), /Garden journal/);
  await p.fill('#q', first.code.toLowerCase().replace('-', '')); assert.equal(await p.locator('.card').count(), 1, 'a code, in any case and without the dash, finds its pack');
  await p.fill('#q', 'zzzz nothing'); assert.equal(await p.locator('.card').count(), 0); assert.match(await p.innerText('#status'), /Nothing matches/);
  await p.fill('#q', ''); await p.click('#kinds button:has-text("Themes")'); assert.equal(await p.locator('.card').count(), index.packs.filter(r => r.themes).length);
  await p.click('#kinds button:has-text("All")'); const tag = await p.locator('#tags .chip').first().innerText(); await p.click('#tags .chip >> nth=0'); assert.ok(await p.locator('.card').count() >= 1 && await p.locator('#tags .chip[aria-pressed=true]').count() === 1, 'a topic filters'); await p.click('#tags .chip >> nth=0');
  await p.selectOption('#sort', 'name'); const names = await p.locator('.card h2').allInnerTexts(); assert.deepEqual(names.map(n => n.replace(/v\d.*$/, '').trim()), [...names.map(n => n.replace(/v\d.*$/, '').trim())].sort((a, b) => a.localeCompare(b)));
  // a pack opens
  await p.click(`.card[aria-label*="${first.code}"]`); await p.waitForSelector('#dlg[open] .code strong'); assert.equal(await p.innerText('#dlg .code strong'), first.code); assert.ok(p.url().endsWith('#' + first.code), 'the link can be shared');
  await p.waitForSelector('#dlg .sec'); assert.match(await p.innerText('#dlg'), /Study planner/); assert.ok(await p.locator('#dlg .f').count() >= 3, 'its fields are listed'); assert.ok(await p.locator('#dlg tbody tr').count() >= 1, 'and some of its entries');
  assert.match(await p.getAttribute('#dlg a:has-text("Open in OpenTick")', 'href'), new RegExp(`^https://jebbycodes\\.github\\.io/OpenTick/\\?pack=${first.code}$`));
  assert.equal(await p.getAttribute('#dlg a[download]', 'href'), first.file); assert.equal((await (await fetch(base + first.file)).text()), readFileSync(join(ROOT, first.file), 'utf8'), 'the download is the file in the repository');
  await p.click('#dlg .close'); await p.waitForFunction(() => !location.hash, null, { timeout: 3000 }); assert.ok(!p.url().includes('#'), 'closing clears the link');
  const theme = index.packs.find(r => r.themes); await p.click(`.card[aria-label*="${theme.code}"]`); await p.waitForSelector('#dlg .th'); assert.equal(await p.locator('#dlg .th').count(), theme.themes, 'themes are shown as colour previews'); await p.keyboard.press('Escape');
  await ctx.close();
}
{ // a #CODE link opens that pack, in any case
  const code = index.packs[0].code, { ctx, p } = await page(1200, 800, base + '#' + code.toLowerCase());
  await p.waitForSelector('#dlg[open] .code strong'); assert.equal(await p.innerText('#dlg .code strong'), code); await ctx.close();
}
{ // a phone: nothing runs off the side, with the dialog open too
  const { ctx, p } = await page(360, 740); await p.waitForSelector('.card'); await fits(p); await p.click('.card >> nth=0'); await p.waitForSelector('#dlg[open] .code strong'); await p.waitForTimeout(300); await fits(p);
  const box = await p.locator('#dlg').boundingBox(); assert.ok(box.x >= 0 && box.x + box.width <= 361, 'the dialog fits the screen'); await ctx.close();
}
{ // a hostile library: text is text
  const evil = mkdtempSync(join(tmpdir(), 'packs-evil-')); cpSync(out, evil, { recursive: true }); mkdirSync(join(evil, 'packs'), { recursive: true });
  const x = '<img src=x onerror="window.__pwn=1">', row = { code: 'ABCD-EFGH', id: 'evil', file: 'packs/evil.json', name: x, version: x, author: x, description: x + '<script>window.__pwn=2</script>', license: x, sections: 1, themes: 1, entries: 1, tags: [x, 'ok'] };
  writeFileSync(join(evil, 'index.json'), JSON.stringify({ opentick: 'pack-index', format: 1, packs: [row, { ...row, code: 'JJJJ-KKKK', id: '../x', file: 'packs/../x.json' }, { ...row, code: 'bad code' }] }));
  writeFileSync(join(evil, 'packs', 'evil.json'), JSON.stringify({ opentick: 'pack', format: 1, id: 'evil', name: x, homepage: 'javascript:window.__pwn=3', sections: [{ name: x, title: x, fields: [{ name: x, type: x, key: 'a' }], entries: [{ title: x, vals: { a: x } }] }], themes: [{ name: x, vars: { '--bg': 'red;background:url(//evil.example/x)', '--text': 'expression(alert(1))', '--acc': '#fff' } }] }));
  const es = await serveDir(evil), { ctx, p } = await page(1200, 800, `http://127.0.0.1:${es.address().port}/`); await p.waitForSelector('.card');
  assert.equal(await p.locator('.card').count(), 1, 'a row with a bad code, a path outside packs/ or a bad id is dropped');
  assert.equal(await p.locator('main img, dialog img').count(), 0, 'no library text becomes an image (the logo in the header is the page\'s own)'); await p.click('.card'); await p.waitForSelector('#dlg .sec'); await p.waitForTimeout(200);
  assert.equal(await p.locator('#dlg img, #dlg script').count(), 0, 'nothing in a pack becomes an element'); assert.equal(await p.evaluate(() => window.__pwn), undefined, 'nothing ran');
  assert.equal(await p.locator('#dlg a[href^="javascript"]').count(), 0, 'a javascript: link is never used');
  assert.ok(!(await p.evaluate(() => document.querySelector('#dlg .th .pv').getAttribute('style'))).includes('evil.example'), 'a colour that is not a colour is replaced'); await ctx.close(); es.close();
}

/* ---------- usage figures ("Used N times"): only real numbers, never a made-up zero ---------- */
const USAGE = 'https://usage.example.test';
{ // no usage service: nothing about usage appears and nothing is requested from anywhere else
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } }), p = await ctx.newPage(), hosts = new Set(); p.on('request', r => hosts.add(new URL(r.url()).host)); p.on('pageerror', e => errs.push(String(e)));
  await p.goto(base); await p.waitForSelector('.card'); await p.waitForTimeout(300);
  assert.equal(await p.locator('.used').count(), 0, 'no figures without a usage service'); assert.equal(await p.locator('#sort option[value=used]').count(), 0, 'and no Most used');
  assert.equal(await p.isHidden('#usage'), true); assert.equal(await p.isHidden('#usage-status'), true, 'no "unavailable" note either: there is nothing to be unavailable');
  await p.click('.card >> nth=0'); await p.waitForSelector('#dlg .code strong'); assert.equal(await p.locator('#dlg .used-line').count(), 0, 'nor in a pack\'s window'); assert.ok(![...hosts].some(h => h !== new URL(base).host), 'only this site is contacted: ' + [...hosts]);
  assert.ok(!/\bUsed\b/.test(await p.innerText('main')), 'the word is nowhere on the page'); await ctx.close();
}
const withUsage = async (counts, { status = 200, w = 1200, h = 800, raw, abort, patch } = {}) => { // a build that publishes a usage address, with that address answered by the test
  const dir = mkdtempSync(join(tmpdir(), 'packs-usage-')); const { index: ix } = await build(dir, USAGE); if (patch) { patch(ix); writeFileSync(join(dir, 'index.json'), JSON.stringify(ix)); } const srv = await serveDir(dir), url = `http://127.0.0.1:${srv.address().port}/`; // (patch: the test edits the published index, for dates and for an address a build would never publish)
  const ctx = await browser.newContext({ viewport: { width: w, height: h } }), p = await ctx.newPage(), seen = []; p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await ctx.route(USAGE + '/**', route => { seen.push({ url: route.request().url(), headers: route.request().headers() }); if (abort) return route.abort(); route.fulfill({ status, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' }, body: raw !== undefined ? raw : JSON.stringify({ opentick: 'pack-usage', format: 1, updated: '2026-11-25T10:00:00Z', counts }) }); });
  await p.goto(url); await p.waitForSelector('.card'); return { ctx, p, ix, srv, seen };
};
{ // the numbers
  const { ctx, p, ix, srv, seen } = await withUsage({ 'study-planner': 1245, 'garden-journal': 1, 'calm-themes': 0, 'home-maintenance': 2 }); await p.waitForSelector('.used'); await p.waitForTimeout(150);
  const by = Object.fromEntries(JSON.parse(await p.evaluate(() => JSON.stringify([...document.querySelectorAll('.card')].map(c => [c.querySelector('h2').childNodes[0].textContent.trim(), (c.querySelector('.used') || {}).textContent || ''])))));
  assert.equal(by['Study planner'], 'Used 1,245 times'); assert.equal(by['Garden journal'], 'Used 1 time', 'singular'); assert.equal(by['Home maintenance'], 'Used 2 times'); assert.equal(by['Calm themes'], '', 'a pack with a count of 0 shows nothing: not a "Used 0 times"');
  assert.ok(!(await p.innerText('main')).includes('Used 0'), 'no zero anywhere');
  assert.equal(seen.length, 1); assert.equal(seen[0].url, USAGE + '/counts'); assert.ok(!('cookie' in seen[0].headers) && !('authorization' in seen[0].headers) && !('referer' in seen[0].headers), 'asked anonymously: no cookie, no login, no referrer');
  assert.ok(await p.isVisible('#usage'), 'the explanation is shown'); const about = await p.innerText('#usage'); assert.match(about, /not counted/); assert.match(about, /opt-in|chose to turn on/); assert.match(about, /not a download count/); assert.match(about, /random code/);
  assert.match(await p.getAttribute('.used', 'title'), /Downloads and adding a pack are not counted/);
  // Most used: those with a count first, most first; the rest after them, by newest then name
  assert.equal(await p.locator('#sort option[value=used]').innerText(), 'Most used'); await p.selectOption('#sort', 'used');
  const names = (await p.locator('.card h2').allInnerTexts()).map(n => n.replace(/v\d.*$/, '').trim()); assert.deepEqual(names.slice(0, 3), ['Study planner', 'Home maintenance', 'Garden journal'], names.join(', ')); assert.equal(names.length, ix.packs.length);
  assert.equal(names[3], 'Calm themes', 'a pack with no count comes after every pack that has one');
  await p.selectOption('#sort', 'name'); const byName = (await p.locator('.card h2').allInnerTexts()).map(n => n.replace(/v\d.*$/, '').trim()); assert.deepEqual(byName, [...byName].sort((a, b) => a.localeCompare(b)), 'the other sorts still work');
  // a pack's window
  const sp = ix.packs.find(r => r.id === 'study-planner'), ct = ix.packs.find(r => r.id === 'calm-themes');
  await p.click(`.card[aria-label*="${sp.code}"]`); await p.waitForSelector('#dlg .used-line'); assert.match(await p.innerText('#dlg .used-line'), /Used 1,245 times/); assert.match(await p.innerText('#dlg .used-line'), /people who turned on usage counts/);
  await p.click('#dlg .close'); await p.click(`.card[aria-label*="${ct.code}"]`); await p.waitForSelector('#dlg .used-line'); assert.equal((await p.innerText('#dlg .used-line')).trim(), 'No usage reported yet.', 'no count: said in words, not as 0'); assert.ok(!/Used 0/.test(await p.innerText('#dlg')));
  await ctx.close(); srv.close();
}
{ // the service answers late, while a window is open: the window is updated
  const dir = mkdtempSync(join(tmpdir(), 'packs-usage-')); const { index: ix } = await build(dir, USAGE), srv = await serveDir(dir), url = `http://127.0.0.1:${srv.address().port}/`; let release;
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } }), p = await ctx.newPage(); p.on('pageerror', e => errs.push(String(e)));
  await ctx.route(USAGE + '/**', async route => { await new Promise(r => { release = r; }); route.fulfill({ status: 200, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' }, body: JSON.stringify({ opentick: 'pack-usage', format: 1, counts: { 'study-planner': 7 } }) }); });
  const sp = ix.packs.find(r => r.id === 'study-planner'); await p.goto(url + '#' + sp.code); await p.waitForSelector('#dlg[open] .used-line');
  assert.match(await p.innerText('#dlg .used-line'), /Loading usage figures/, 'while it loads: no number'); assert.equal(await p.locator('.used').count(), 0);
  await p.waitForFunction(() => !!window.__x || true); for (let i = 0; i < 50 && !release; i++) await p.waitForTimeout(50); release(); await p.waitForFunction(() => /Used 7 times/.test(document.querySelector('#dlg .used-line').textContent), null, { timeout: 5000 });
  await ctx.close(); srv.close();
}
for (const [why, opts] of [['the service answers 503', { status: 503 }], ['it cannot be reached', { abort: true }], ['it answers something that is not figures', { raw: '<html>oops</html>' }], ['a different kind of file', { raw: JSON.stringify({ opentick: 'marketplace', format: 1, counts: { 'study-planner': 5 } }) }],
  ['a format from the future', { raw: JSON.stringify({ opentick: 'pack-usage', format: 2, counts: { 'study-planner': 5 } }) }], ['counts that are a list', { raw: JSON.stringify({ opentick: 'pack-usage', format: 1, counts: [5, 6] }) }], ['null', { raw: 'null' }]]) {
  const { ctx, p, ix, srv } = await withUsage({}, opts); await p.waitForSelector('#usage-status:not([hidden])'); await p.waitForTimeout(100);
  assert.match(await p.innerText('#usage-status'), /unavailable right now/, why); assert.equal(await p.locator('.used').count(), 0, why + ': no number on any card'); assert.equal(await p.locator('#sort option[value=used]').count(), 0, why + ': no Most used');
  assert.ok(!/Used \d/.test(await p.innerText('main')), why + ': no figure, and certainly no zero'); assert.equal(await p.locator('.card').count(), ix.packs.length, 'the library itself is unaffected');
  await p.click('.card >> nth=0'); await p.waitForSelector('#dlg .used-line'); assert.match(await p.innerText('#dlg .used-line'), /unavailable right now/, why); assert.ok(!/No usage reported/.test(await p.innerText('#dlg')), 'it does not claim "no usage" when it simply does not know');
  await ctx.close(); srv.close();
}
{ // equal counts: the newer pack first, then by name; packs with no count after, by name (the index's dates are set by the test, as the sandbox has no git history)
  const { ctx, p, srv } = await withUsage({ 'study-planner': 3, 'garden-journal': 3 }, { patch: ix => { for (const r of ix.packs) r.updated = r.id === 'study-planner' ? '2026-06-01' : r.id === 'garden-journal' ? '2026-01-01' : r.id === 'home-maintenance' ? '2026-09-09' : '2026-03-03'; } });
  await p.waitForSelector('.used'); await p.selectOption('#sort', 'used'); const nm = (await p.locator('.card h2').allInnerTexts()).map(n => n.replace(/v\d.*$/, '').trim());
  assert.deepEqual(nm, ['Study planner', 'Garden journal', 'Home maintenance', 'Calm themes', 'Reading tracker'], 'same count: newest first; no count: after them, newest first, and by name when the dates are equal'); await ctx.close(); srv.close();
}
{ // an address that is not https is not believed, however it got into the index: nothing is requested and nothing is shown
  const { ctx, p, srv, seen } = await withUsage({ 'study-planner': 5 }, { patch: ix => { ix.usage = 'http://usage.example.test'; } }); await p.waitForTimeout(400);
  assert.equal(seen.length, 0, 'no request'); assert.equal(await p.locator('.used').count(), 0); assert.equal(await p.isHidden('#usage'), true); assert.equal(await p.isHidden('#usage-status'), true); assert.equal(await p.locator('#sort option[value=used]').count(), 0); await ctx.close(); srv.close();
}
{ // figures that are not figures are ignored one by one (a hostile or broken service cannot put anything but whole numbers on the page)
  const evil = { 'study-planner': 5, 'garden-journal': -3, 'home-maintenance': 2.5, 'calm-themes': '9<img src=x onerror=window.__pwn=1>', 'not-in-the-library': 99, '__proto__': 7, constructor: 8, '<b>x</b>': 4 };
  const { ctx, p, srv } = await withUsage({}, { raw: JSON.stringify({ opentick: 'pack-usage', format: 1, counts: evil }).replace('"__proto__"', '"__proto__"') }); await p.waitForSelector('.used'); await p.waitForTimeout(100);
  assert.deepEqual(await p.locator('.used').allInnerTexts(), ['Used 5 times'], 'only the one real figure is shown'); assert.equal(await p.locator('main img').count(), 0); assert.equal(await p.evaluate(() => window.__pwn), undefined);
  const huge = await withUsage({ 'study-planner': 1e12, 'garden-journal': 1e9 }); await huge.p.waitForTimeout(300); assert.deepEqual(await huge.p.locator('.used').allInnerTexts(), ['Used 1,000,000,000 times'], 'a number beyond a billion is not believed');
  await ctx.close(); srv.close(); await huge.ctx.close(); huge.srv.close();
}
{ // a phone, with figures: nothing runs off the side, window included
  const { ctx, p, srv } = await withUsage({ 'study-planner': 1245678, 'garden-journal': 12 }, { w: 360, h: 740 }); await p.waitForSelector('.used'); await fits(p);
  await p.click('.card >> nth=0'); await p.waitForSelector('#dlg[open] .used-line'); await p.waitForTimeout(300); await fits(p); const box = await p.locator('#dlg').boundingBox(); assert.ok(box.x >= 0 && box.x + box.width <= 361, 'the window fits'); await ctx.close(); srv.close();
}
{ // the footer no longer says packs can never read anything
  const { ctx, p } = await page(); await p.waitForSelector('.card'); const foot = await p.innerText('footer'); assert.ok(!/cannot read anything/.test(foot), 'a pack that asks for a permission is not "unable to read anything"'); assert.match(foot, /data only/); assert.match(foot, /asks for a permission/); assert.match(foot, /you choose what to allow/); await ctx.close();
}

await browser.close(); server.close();
const bad = errs.filter(e => !/Failed to load resource|favicon/i.test(e)); assert.deepEqual(bad, [], 'no errors on the page');
console.log('site tests passed (list, search, filters, a pack, #CODE links, phone, hostile library, usage figures: numbers, Most used, service down or sending junk, never a made-up zero)');
