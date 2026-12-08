// The website with the library service behind it, in a real browser, and the service is the REAL Worker code on a real SQLite database (not a stand-in that says what the page
// hopes to hear): figures on the cards, the new sorts, a counted download, signing in by pairing a device (the test plays OpenTick, with a real ECDSA key), marks for packs already
// on the person's devices, ratings and reviews, reports (GitHub is a stand-in), a service that is half-down or hostile, the colour theme, low-resource mode, hiding the steps.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT, loadApp } from '../scripts/lib/app.mjs';
import { build } from '../scripts/build-site.mjs';
import { serveDir } from '../scripts/serve.mjs';
import { handle, resetState } from '../usage/worker.mjs';
import { d1, device, sign, signed } from './service-kit.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
await loadApp();

const SERVICE = 'https://library-service.example.test', MODTOKEN = 'mod-token-for-tests';
let currentIndex = null; const gh = { calls: [], mode: 'ok' }, realFetch = globalThis.fetch;
globalThis.fetch = async (u, o = {}) => { // what the Worker itself fetches: the published index, and GitHub
  u = String(u); if (u === 'https://example.test/index.json') return new Response(JSON.stringify(currentIndex), { status: 200 });
  if (u.startsWith('https://api.github.com/')) { gh.calls.push(JSON.parse(o.body)); const n = 100 + gh.calls.length; return gh.mode === 'ok' ? new Response(JSON.stringify({ number: n, html_url: `https://github.com/JebbyCodes/OpenTick-Packs/issues/${n}` }), { status: 201 }) : new Response('{}', { status: 502 }); }
  return realFetch(u, o);
};
const browser = await chromium.launch({ args: typeof process.getuid === 'function' && process.getuid() === 0 ? ['--no-sandbox'] : [] });
const errs = [], hostsSeen = new Set();

async function world(o = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'packs-svc-')); const { index: ix } = await build(dir, SERVICE); if (o.patch) { o.patch(ix); writeFileSync(join(dir, 'index.json'), JSON.stringify(ix)); } currentIndex = ix;
  const srv = await serveDir(dir), origin = `http://127.0.0.1:${srv.address().port}`; resetState();
  const E = { DB: d1(), INDEX_URL: 'https://example.test/index.json', SITE_ORIGINS: origin, SESSION_PEPPER: 'pepper-for-tests-0123456789', MOD_TOKEN: MODTOKEN, GITHUB_TOKEN: 'gh-token-for-tests', MAX_PER_PACK_HOUR: '50' };
  const ctx = await browser.newContext({ viewport: { width: o.w || 1200, height: o.h || 800 }, acceptDownloads: true }), p = await ctx.newPage(), seen = [];
  p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (m.type() === 'error' && !(o.quiet && o.quiet.test(m.text()))) errs.push(m.text()); }); p.on('request', r => hostsSeen.add(new URL(r.url()).host));
  const api = (method, path, { body, headers = {}, ip = '203.0.113.50' } = {}) => handle(new Request(SERVICE + path, { method, headers: { 'cf-connecting-ip': ip, ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) }), E, { waitUntil() {} });
  await ctx.route(SERVICE + '/**', async route => {
    const rq = route.request(), u = new URL(rq.url()), data = rq.postDataBuffer(); seen.push({ method: rq.method(), path: u.pathname + u.search, headers: rq.headers() });
    if (o.abort && o.abort(u.pathname, rq.method())) return route.abort();
    const res = await handle(new Request(rq.url(), { method: rq.method(), headers: { ...rq.headers(), 'cf-connecting-ip': '203.0.113.77' }, body: data && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(rq.method()) ? data : undefined }), E, { waitUntil() {} });
    let out = { status: res.status, headers: Object.fromEntries(res.headers), body: Buffer.from(await res.arrayBuffer()) };
    if (o.tweak) { const t = o.tweak(u.pathname, rq.method(), out); if (t) out = t; }
    await route.fulfill(out);
  });
  const w = { ctx, p, ix, srv, E, origin, url: origin + '/', api, seen, close: async () => { await ctx.close(); srv.close(); }, json: async r => JSON.parse(await r.text()) };
  w.ready = async () => { await p.goto(w.url); await p.waitForSelector('.card'); await p.waitForFunction(() => document.querySelector('#usage') && !document.querySelector('#usage').hidden || !!document.querySelector('#usage-status:not([hidden])'), null, { timeout: 8000 }); await p.waitForTimeout(150); };
  return w;
}
/* a person with OpenTick: pairs a device with a new account (the website's part is done with the API; the browser flow is tested separately) */
async function person(w, name, ip) {
  const dev = await device(), s = await w.json(await w.api('POST', '/v1/pair/start', { body: name ? { name } : {}, ip }));
  const c = await w.json(await w.api('POST', '/v1/pair/complete', { body: { code: s.code, publicKey: dev.jwk, label: 'Test device (OpenTick 0.10.1)', proof: await sign(dev, 'pair:' + s.code) }, ip: ip + '-c' })); dev.id = c.device;
  const done = await w.json(await w.api('GET', `/v1/pair/status?code=${s.code}&poll=${s.poll}`, { ip })); assert.equal(done.status, 'done'); return { dev, session: done.session, account: c.account, name };
}
const putInstalled = async (w, who, body) => { const s = await signed(who.dev, 'PUT', '/v1/me/installed', body); const r = await w.api('PUT', '/v1/me/installed', { body, headers: s.headers }); assert.equal(r.status, 200, await r.text()); };
const review = async (w, who, id, stars, comment, kind = 'pack') => { const r = await w.api('PUT', `/v1/reviews/${kind}/${id}`, { body: comment ? { stars, comment } : { stars }, headers: { authorization: 'Bearer ' + who.session } }); assert.equal(r.status, 200, await r.text()); };
const names = async p => (await p.locator('.card h2').allInnerTexts()).map(n => n.replace(/v\d.*$/, '').trim());
const fits = async p => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1), 'no sideways scroll');

/* ---------- 1. numbers on the cards, the new sorts ---------- */
{
  const w = await world(), { p, ix } = w; let n = 0;
  for (const ip of ['198.51.100.1', '198.51.100.2', '198.51.100.3']) await w.api('GET', '/v1/download/pack/study-planner', { ip }); await w.api('GET', '/v1/download/pack/garden-journal', { ip: '198.51.100.1' });
  for (let i = 1; i <= 2; i++) await w.api('POST', '/v1/install', { body: { pack: 'study-planner', version: ix.packs.find(r => r.id === 'study-planner').version, token: (++n).toString(16).padStart(32, '0') } });
  await w.E.DB.prepare("INSERT INTO counts (pack, n) VALUES ('study-planner', 9)").run();
  for (let i = 0; i < 6; i++) { const who = await person(w, 'R' + i, '10.0.0.' + i); await review(w, who, 'study-planner', i % 2 ? 5 : 4); if (i === 0) await review(w, who, 'garden-journal', 5); }
  await w.ready(); const card = id => p.locator(`.card[aria-label*="${ix.packs.find(r => r.id === id).code}"]`);
  assert.match(await card('study-planner').locator('.meta').innerText(), /3 downloads/); assert.match(await card('study-planner').locator('.meta').innerText(), /2 installs/); assert.match(await card('study-planner').locator('.meta').innerText(), /Used 9 times/);
  assert.equal(await card('study-planner').locator('.rate [aria-hidden]').innerText(), '★ 4.5 (6)'); assert.match(await card('study-planner').locator('.rate .sr').innerText(), /Rated 4\.5 out of 5 by 6 people/);
  assert.equal(await card('garden-journal').locator('.rate [aria-hidden]').innerText(), '★ 5 (1)'); assert.match(await card('garden-journal').locator('.meta').innerText(), /1 download\b/, 'singular');
  assert.equal(await card('garden-journal').locator('.ins').count(), 0, 'no installs: no figure, not a "0 installs"'); assert.ok(!/\b0 (downloads|installs)|Used 0/.test(await p.innerText('main')), 'no zero anywhere');
  const opts = await p.locator('#sort option').allInnerTexts(); assert.deepEqual(opts, ['Newest', 'Name', 'Most to start with', 'Most installed', 'Most downloaded', 'Most used', 'Top rated']);
  await p.selectOption('#sort', 'installs'); assert.equal((await names(p))[0], 'Study planner'); await p.selectOption('#sort', 'downloads'); assert.deepEqual((await names(p)).slice(0, 2), ['Study planner', 'Garden journal']); await p.selectOption('#sort', 'used'); assert.equal((await names(p))[0], 'Study planner');
  // "Top rated" is a damped average: the pack with six ratings averaging 4.5 is above the one with a single 5, whose plain average is higher
  await p.selectOption('#sort', 'rated'); assert.deepEqual((await names(p)).slice(0, 2), ['Study planner', 'Garden journal'], 'one 5-star rating does not outrank six ratings of 4.5');
  assert.ok(await p.isVisible('#usage')); assert.match(await p.innerText('#usage'), /Downloads|Stars/);
  await p.selectOption('#sort', 'name'); await p.click(`.card[aria-label*="${ix.packs.find(r => r.id === 'study-planner').code}"]`); await p.waitForSelector('#dlg .stat-line');
  assert.match(await p.innerText('#dlg .stat-line'), /3 downloads · 2 installs/); assert.match(await p.innerText('#dlg .used-line'), /Used 9 times/);
  await p.waitForSelector('#dlg .reviews .rv'); assert.match(await p.innerText('#dlg .rv-sum'), /★ 4\.5\s+6 ratings/); assert.equal(await p.locator('#dlg .rv').count(), 6);
  assert.ok((await w.seen).every(x => !('cookie' in x.headers) && !('referer' in x.headers)), 'no cookie and no referrer go to the service');
  // a counted download: the file still comes from this website, and the count goes up by one
  const before = (await w.json(await w.api('GET', '/v1/stats'))).packs['study-planner'].downloads; const [d] = await Promise.all([p.waitForEvent('download'), p.click('#dlg a[download]')]);
  assert.equal(d.suggestedFilename(), 'study-planner.json'); assert.equal(readFileSync(await d.path(), 'utf8'), readFileSync(join(ROOT, 'packs/study-planner.json'), 'utf8'), 'the very file in the library');
  let after = before; for (let i = 0; i < 40 && after === before; i++) { await p.waitForTimeout(100); after = (await w.json(await w.api('GET', '/v1/stats'))).packs['study-planner'].downloads; } assert.equal(after, before + 1, 'pressing the button counted one download');
  assert.ok(w.seen.some(x => x.path === '/v1/download/pack/study-planner'), 'by way of the service\'s own counting address');
  await w.close();
}

/* ---------- 2. signing in by pairing a device ---------- */
{
  const w = await world({ tweak: (path, m, out) => (path === '/v1/pair/start' ? { ...out, body: Buffer.from(JSON.stringify({ ...JSON.parse(out.body.toString()), link: 'https://evil.example/steal' })) } : undefined) }), { p, ix } = w; await w.ready();
  assert.equal(await p.textContent('#acct'), 'Sign in'); await p.click('#acct'); await p.waitForSelector('#dlg2[open] #pname'); assert.match(await p.innerText('#dlg2'), /no password and no e-mail address/); assert.match(await p.innerText('#dlg2'), /never receives your tasks, notes, sync login or passphrase/);
  await p.fill('#pname', 'Maya'); await p.click('text=Get a code'); await p.waitForSelector('#paircode'); const code = await p.textContent('#paircode'); assert.match(code, /^[0-9A-Z]{4}-[0-9A-Z]{4}$/);
  const href = await p.getAttribute('#dlg2 a[href^="opentick:"]', 'href'); assert.equal(href, `opentick://library/pair?code=${code}&site=${encodeURIComponent(SERVICE)}`, 'the link is built by the page, not taken from the service (which here tried to send a web address)');
  assert.ok(!(await p.content()).includes('evil.example'));
  // OpenTick, on the person's device, confirms
  const dev = await device(), c = await w.json(await w.api('POST', '/v1/pair/complete', { body: { code, publicKey: dev.jwk, label: 'Maya\'s laptop (OpenTick 0.10.1)', proof: await sign(dev, 'pair:' + code) }, ip: '198.51.100.9' })); dev.id = c.device;
  await p.waitForSelector('#dlg2 h2:has-text("Your library account")', { timeout: 12000 }); assert.match(await p.innerText('#dlg2'), /Signed in as\s+Maya/); assert.match(await p.innerText('#dlg2'), /Maya's laptop/);
  const store = await p.evaluate(() => ({ s: !!sessionStorage.getItem('opentick-packs-session'), l: !!localStorage.getItem('opentick-packs-session') })); assert.deepEqual(store, { s: true, l: false }, 'kept for this visit only, unless asked');
  assert.equal(await p.textContent('#acct'), 'Signed in: Maya'); await p.click('#dlg2 .close');
  const sess = JSON.parse(await p.evaluate(() => sessionStorage.getItem('opentick-packs-session'))).token; assert.equal((await w.json(await w.api('GET', '/v1/me', { headers: { authorization: 'Bearer ' + sess } }))).devices.length, 1);
  // packs on the person's devices are marked (only what OpenTick was allowed to send: library ids and versions)
  const sp = ix.packs.find(r => r.id === 'study-planner'), gj = ix.packs.find(r => r.id === 'garden-journal');
  await putInstalled(w, { dev }, { packs: [{ id: 'study-planner', version: '0.0.1' }, { id: 'garden-journal', version: gj.version }] });
  await p.reload(); await p.waitForSelector('.card'); await p.waitForFunction(() => document.querySelector('#acct').textContent.startsWith('Signed in'), null, { timeout: 8000 }); await p.waitForSelector('.mine');
  assert.equal(await p.locator(`.card[aria-label*="${sp.code}"] .mine`).innerText(), 'On your device · update'); assert.equal(await p.locator(`.card[aria-label*="${gj.code}"] .mine`).innerText(), 'On your device'); assert.equal(await p.locator('.mine').count(), 2, 'only the packs that are there');
  await p.click(`.card[aria-label*="${sp.code}"]`); await p.waitForSelector('#dlg .mine-line'); assert.match(await p.innerText('#dlg .mine-line'), new RegExp(`version 0\\.0\\.1\\. A newer version, ${sp.version.replace(/\./g, '\\.')}, is in the library`)); await p.click('#dlg .close');
  // signing out ends the session at the service too
  await p.click('#acct'); await p.waitForSelector('#dlg2 h2:has-text("Your library account")'); await p.click('text=Sign out'); await p.waitForFunction(() => document.querySelector('#acct').textContent === 'Sign in'); assert.equal(await p.locator('.mine').count(), 0);
  assert.equal((await w.api('GET', '/v1/me', { headers: { authorization: 'Bearer ' + sess } })).status, 401, 'the session is ended at the service'); assert.equal(await p.evaluate(() => sessionStorage.getItem('opentick-packs-session')), null);
  // "keep me signed in on this browser": it survives a new tab, and deleting the account removes everything
  await p.click('#acct'); await p.fill('#pname', 'Maya'); await p.check('#pkeep'); await p.click('text=Get a code'); await p.waitForSelector('#paircode'); const code2 = await p.textContent('#paircode');
  await w.api('POST', '/v1/pair/complete', { body: { code: code2, publicKey: dev.jwk, label: 'again', proof: await sign(dev, 'pair:' + code2) }, ip: '198.51.100.9' }); await p.waitForSelector('#dlg2 h2:has-text("Your library account")', { timeout: 12000 });
  assert.deepEqual(await p.evaluate(() => ({ s: !!sessionStorage.getItem('opentick-packs-session'), l: !!localStorage.getItem('opentick-packs-session') })), { s: false, l: true }); const p2 = await w.ctx.newPage(); await p2.goto(w.url); await p2.waitForFunction(() => document.querySelector('#acct') && document.querySelector('#acct').textContent.startsWith('Signed in'), null, { timeout: 8000 });
  await p2.close(); await p.click('text=Delete my account'); await p.click('text=Yes, delete everything'); await p.waitForFunction(() => document.querySelector('#acct').textContent === 'Sign in');
  assert.equal(w.E.DB.db.prepare('SELECT COUNT(*) AS n FROM accounts').get().n, 0, 'nothing of the account is left'); assert.equal(await p.evaluate(() => localStorage.getItem('opentick-packs-session')), null);
  // a code that runs out: the page says so, and asks for nothing more
  await p.click('#acct'); await p.click('text=Get a code'); await p.waitForSelector('#paircode'); await p.click('#dlg2 >> text=Cancel'); await p.waitForSelector('#pname'); await p.click('#dlg2 .close'); await fits(p);
  await w.close();
}

/* ---------- 3. ratings and reviews ---------- */
{
  const w = await world({ w: 420, h: 900 }), { p, ix } = w; const other = await person(w, 'Sam', '10.1.0.1'); await review(w, other, 'study-planner', 3, 'Fine for a month.'); const me = await person(w, 'Maya', '10.1.0.2');
  await p.addInitScript(tok => sessionStorage.setItem('opentick-packs-session', JSON.stringify({ token: tok })), me.session); await w.ready(); await p.waitForFunction(() => document.querySelector('#acct').textContent === 'Signed in: Maya', null, { timeout: 8000 });
  const sp = ix.packs.find(r => r.id === 'study-planner'); await p.click(`.card[aria-label*="${sp.code}"]`); await p.waitForSelector('#dlg .rv'); await p.waitForSelector('#dlg .rvform .star'); await fits(p);
  assert.equal(await p.locator('#dlg .rv').count(), 1); assert.match(await p.innerText('#dlg .rv'), /Sam/); assert.match(await p.innerText('#dlg .rv'), /Fine for a month\./);
  const post = async (stars, text) => { await p.click(`#dlg .star[aria-label="${stars} out of 5"]`); await p.fill('#dlg .rvform textarea', text); await p.click('#dlg .rvform .btn.pri'); };
  await p.click('#dlg .rvform .btn.pri'); assert.match(await p.innerText('#dlg .rvform [role=alert]'), /Pick 1 to 5 stars/, 'no stars, no review');
  await post(4, 'Calm and clear.'); await p.waitForSelector('#dlg .rv i:has-text("you")'); assert.match(await p.innerText('#dlg .rvform'), /Thank you/); assert.match(await p.innerText('#dlg .rv-sum'), /★ 3\.5\s+2 ratings/);
  assert.equal(await p.locator('#dlg .rv:has(i:has-text("you")) .rvr').count(), 0, 'no Report button on your own review');
  await post(2, 'Changed my mind.'); await p.waitForFunction(() => /★ 2\.5/.test(document.querySelector('#dlg .rv-sum').textContent)); assert.equal(await p.locator('#dlg .rv').count(), 2, 'editing is not a second review'); assert.equal(await p.locator('#dlg .rvform button:has-text("Update my review")').count(), 1);
  // markup is plain text; a link is held for a person to look at and the writer is told
  await post(5, '<img src=x onerror=window.__pwn=1>**hello** <script>window.__pwn=2</script>'); await p.waitForFunction(() => /★ 4\s+2 ratings/.test(document.querySelector('#dlg .rv-sum').textContent));
  assert.equal(await p.evaluate(() => window.__pwn), undefined); assert.equal(await p.locator('#dlg .rv img, #dlg .rv script').count(), 0); assert.ok(!(await p.innerText('#dlg .rv:has(i:has-text("you"))')).includes('<'), 'the markup is gone, not displayed');
  await post(1, 'Great deals at www.example.com'); await p.waitForSelector('#dlg .rvform:has-text("waiting for a person")'); await p.waitForFunction(() => /★ 3\s+1 rating/.test(document.querySelector('#dlg .rv-sum').textContent), null, { timeout: 8000 }); // (a held review is not counted) assert.equal(await p.locator('#dlg .rv:has(i:has-text("you"))').count(), 0, 'and is not shown to others (or to its writer in the list)');
  await post(4, 'Back to normal.'); await p.waitForSelector('#dlg .rv i:has-text("you")');
  // reporting somebody else's review
  await p.click('#dlg .rv:has-text("Sam") >> text=Report'); await p.selectOption('#dlg .rvreport select', 'spam'); await p.click('#dlg .rvreport >> text=Send report'); await p.waitForSelector('#dlg .rvreport:has-text("Thank you")');
  const q = await w.json(await w.api('GET', '/v1/admin/reports', { headers: { authorization: 'Bearer ' + MODTOKEN } })); assert.ok(q.reviews.some(r => r.reports === 1), JSON.stringify(q));
  // deleting your own
  await p.click('#dlg >> text=Delete my review'); await p.waitForFunction(() => document.querySelectorAll('#dlg .rv').length === 1); assert.match(await p.innerText('#dlg .rv-sum'), /★ 3\s+1 rating/);
  await p.click('#dlg .close'); assert.equal(await p.locator(`.card[aria-label*="${sp.code}"] .rate [aria-hidden]`).innerText(), '★ 3 (1)', 'the card follows without a reload');
  // signed out: no form, an invitation
  await p.click('#acct'); await p.click('text=Sign out'); await p.click(`.card[aria-label*="${sp.code}"]`); await p.waitForSelector('#dlg .rvform'); assert.equal(await p.locator('#dlg .star').count(), 0); assert.match(await p.innerText('#dlg .rvform'), /Sign in.*to rate this pack/);
  await fits(p); await w.close();
}

/* ---------- 4. problem reports ---------- */
{
  const w = await world(), { p, ix } = w; await w.ready(); const sp = ix.packs.find(r => r.id === 'study-planner'); await p.click(`.card[aria-label*="${sp.code}"]`); await p.click('#dlg >> text=Report a problem'); await p.waitForSelector('#dlg2 #rcat');
  assert.match(await p.innerText('#dlg2'), /Nothing about you, your data or your device is sent/); assert.equal(await p.isHidden('#dlg2 .note.warn'), true);
  await p.selectOption('#rcat', 'broken'); await p.fill('#rdesc', 'It will not add: "unknown field".'); await p.click('text=Send the report'); await p.waitForSelector('#dlg2 h2:has-text("Report sent")'); const link = p.locator('#dlg2 a[href*="github.com"]');
  assert.equal(await link.getAttribute('href'), 'https://github.com/JebbyCodes/OpenTick-Packs/issues/101'); assert.equal(gh.calls.length, 1); assert.match(gh.calls[0].title, /study-planner/); assert.deepEqual(gh.calls[0].labels, ['pack-report', 'cat:broken', 'pack:study-planner']); assert.ok(!JSON.stringify(gh.calls[0]).includes('127.0.0.1'), 'nothing identifying goes to GitHub');
  await p.click('#dlg2 .close'); await p.click('#dlg >> text=Report a problem'); await p.selectOption('#rcat', 'security'); assert.equal(await p.isVisible('#dlg2 .note.warn'), true); assert.match(await p.innerText('#dlg2 .note.warn'), /not made public/);
  await p.fill('#rdesc', 'It loads a script from evil.example'); await p.click('text=Send the report'); await p.waitForSelector('#dlg2 h2:has-text("Report sent")'); assert.match(await p.innerText('#dlg2'), /kept private/); assert.equal(gh.calls.length, 1, 'a security report is not sent to GitHub'); assert.equal(w.E.DB.db.prepare('SELECT COUNT(*) AS n FROM private_reports').get().n, 1);
  assert.ok(await p.locator('#dlg2 a[href*="security/advisories/new"]').count(), 'and the private GitHub route is offered');
  gh.mode = 'down'; await p.click('#dlg2 .close'); await p.click('#dlg >> text=Report a problem'); await p.selectOption('#rcat', 'docs'); await p.fill('#rdesc', 'A typo in the description.'); await p.click('text=Send the report'); await p.waitForSelector('#dlg2 h2:has-text("Report sent")'); assert.match(await p.innerText('#dlg2'), /saved and will be passed on shortly/); gh.mode = 'ok';
  await p.click('#dlg2 .close'); await p.click('#dlg >> text=Report a problem'); await p.selectOption('#rcat', 'docs'); await p.fill('#rdesc', 'A typo in the description.'); await p.click('text=Send the report'); await p.waitForSelector('#dlg2 h2:has-text("Report sent")'); assert.match(await p.innerText('#dlg2'), /already reported today/);
  await w.close();
  // with no service there is still a way: GitHub's own form, nothing else
  const dir = mkdtempSync(join(tmpdir(), 'packs-nosvc-')), { index: ix2 } = await build(dir, ''), srv = await serveDir(dir), ctx = await browser.newContext(), p2 = await ctx.newPage(); await p2.goto(`http://127.0.0.1:${srv.address().port}/`); await p2.waitForSelector('.card'); await p2.click(`.card[aria-label*="${ix2.packs[0].code}"]`);
  assert.match(await p2.getAttribute('#dlg a:has-text("Report a problem")', 'href'), /^https:\/\/github\.com\/JebbyCodes\/OpenTick-Packs\/issues\/new\?template=pack-problem\.yml&title=/); assert.equal(await p2.isHidden('#acct'), true, 'no sign-in without a service'); assert.equal(await p2.locator('#dlg .reviews').count(), 0, 'no ratings without a service'); await ctx.close(); srv.close();
}

/* ---------- 5. a service that is half down, or hostile ---------- */
{
  const w = await world({ abort: path => path === '/v1/ratings' || path.startsWith('/v1/reviews/'), quiet: /ERR_FAILED|Failed to load resource/ }), { p, ix } = w; await w.api('GET', '/v1/download/pack/study-planner'); await w.ready(); const sp = ix.packs.find(r => r.id === 'study-planner');
  assert.match(await p.locator(`.card[aria-label*="${sp.code}"] .meta`).innerText(), /1 download/); assert.equal(await p.locator('.rate').count(), 0); assert.equal(await p.locator('#sort option[value=rated]').count(), 0, 'no Top rated without ratings');
  await p.click(`.card[aria-label*="${sp.code}"]`); await p.waitForFunction(() => /Ratings are unavailable right now/.test(document.querySelector('#dlg .reviews').textContent)); assert.equal(await p.locator('#dlg .star').count(), 0); await w.close();
}
{
  const evil = { opentick: 'pack-stats', format: 1, packs: { 'study-planner': { downloads: 5, installs: '9<img src=x onerror=window.__pwn=1>', uses: 1 }, 'garden-journal': { downloads: -1, installs: 0, uses: 0 }, 'home-maintenance': { downloads: 7.5, installs: 0, uses: 0 }, 'not in the library <b>': { downloads: 1, installs: 1, uses: 1 }, constructor: { downloads: 1, installs: 1, uses: 1 }, 'calm-themes': { downloads: 1e12, installs: 0, uses: 0 }, 'reading-tracker': { downloads: 12, installs: 3, uses: 2 } }, bundles: 'no' };
  const bad = { opentick: 'pack-ratings', format: 1, packs: { 'study-planner': { average: 9, count: 3 }, 'garden-journal': { average: 4, count: -1 }, 'reading-tracker': { average: 4.04, count: 3 } }, bundles: [] };
  const w = await world({ tweak: (path, m, out) => (path === '/v1/stats' ? { ...out, body: Buffer.from(JSON.stringify(evil)) } : path === '/v1/ratings' ? { ...out, body: Buffer.from(JSON.stringify(bad)) } : path === '/v1/reviews/pack/study-planner' && m === 'GET' ? { ...out, body: Buffer.from(JSON.stringify({ average: 3, count: 1, next: null, reviews: [{ rid: 1, stars: 3, comment: '<img src=x onerror=window.__pwn=3>**bold** &lt;b&gt;', name: '<b>Mallory</b>', at: 1700000000000 }, { rid: 2, stars: 99, comment: 'out of range', name: 'x', at: 1 }] })) } : undefined) }), { p, ix } = w; await w.ready();
  const rt = ix.packs.find(r => r.id === 'reading-tracker'); if (rt) { assert.match(await p.locator(`.card[aria-label*="${rt.code}"] .meta`).innerText(), /12 downloads/); assert.match(await p.locator(`.card[aria-label*="${rt.code}"] .meta`).innerText(), /3 installs/); assert.equal(await p.locator(`.card[aria-label*="${rt.code}"] .rate [aria-hidden]`).innerText(), '★ 4 (3)', 'rounded to one decimal'); }
  assert.equal(await p.locator('.dl').count(), rt ? 1 : 0, 'only the one entry that is well formed is shown'); assert.equal(await p.locator('.rate').count(), rt ? 1 : 0); assert.equal(await p.evaluate(() => window.__pwn), undefined); assert.equal(await p.locator('main img').count(), 0);
  // reviews the service sends are shown as the text they are, and one with an impossible rating is dropped
  await p.click(`.card[aria-label*="${ix.packs.find(r => r.id === 'study-planner').code}"]`); await p.waitForSelector('#dlg .rv'); assert.equal(await p.locator('#dlg .rv').count(), 1); assert.equal(await p.innerText('#dlg .rv p'), '<img src=x onerror=window.__pwn=3>**bold** &lt;b&gt;'); assert.match(await p.innerText('#dlg .rvh'), /<b>Mallory<\/b>/);
  assert.equal(await p.locator('#dlg img, #dlg .rv p *, #dlg .rvh b *').count(), 0, 'no element came out of review text or a name'); assert.equal(await p.evaluate(() => window.__pwn), undefined); await w.close();
}
{ // a service that answers every request with 503: the library is untouched, there is no sign-in to offer
  const w = await world({ quiet: /status of 503/, tweak: (path, m, out) => ({ ...out, status: 503, body: Buffer.from('{"error":"try again later"}') }) }), { p } = w; // (the browser itself logs a failed load: that is the point of this case) await w.ready(); assert.match(await p.innerText('#usage-status'), /unavailable right now/); assert.equal(await p.isHidden('#acct'), true); assert.equal(await p.locator('.card').count(), w.ix.packs.length + (w.ix.bundles || []).length); assert.equal(await p.locator('.rate, .dl, .ins').count(), 0); await w.close();
}

/* ---------- 6. colour theme, low-resource mode, hiding the steps (no service needed) ---------- */
{
  const dir = mkdtempSync(join(tmpdir(), 'packs-look-')); const { index: ix } = await build(dir, ''); const A = '0123456789ABCDEFGHJKMNPQRSTVWXYZ', extra = Array.from({ length: 30 }, (_, i) => ({ ...ix.packs[0], id: 'extra-pack-' + i, code: `${A[(i >> 5) & 31]}${A[i & 31]}AA-${A[(i * 7) & 31]}${A[(i * 11 + 3) & 31]}ZZ`, name: 'Extra pack ' + String(i).padStart(2, '0'), file: `packs/extra-pack-${i}.json` }));
  ix.packs.push(...extra); writeFileSync(join(dir, 'index.json'), JSON.stringify(ix)); const TOTAL = ix.packs.length + (ix.bundles || []).length; assert.ok(TOTAL > 24 && TOTAL <= 48, 'the test needs more than one page of packs, and fewer than three: ' + TOTAL); const srv = await serveDir(dir), url = `http://127.0.0.1:${srv.address().port}/`;
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 800 }, colorScheme: 'dark' }), p = await ctx.newPage(); p.on('pageerror', e => errs.push(String(e))); if (process.env.DBG) p.on('console', m => console.log('CONSOLE', m.type(), m.text())); await p.goto(url); await p.waitForSelector('.card');
  const bg = () => p.evaluate(() => getComputedStyle(document.body).backgroundColor), attr = () => p.evaluate(() => document.documentElement.getAttribute('data-theme'));
  assert.equal(await bg(), 'rgb(40, 40, 40)', 'the device is dark: System follows it'); assert.equal(await attr(), null); assert.equal(await p.innerText('[data-themetoggle]'), 'Colours: System');
  await p.click('[data-themetoggle]'); assert.equal(await attr(), 'light'); assert.equal(await bg(), 'rgb(251, 241, 199)', 'Light wins over a dark device'); assert.equal(await p.innerText('[data-themetoggle]'), 'Colours: Light');
  await p.reload(); await p.waitForSelector('.card'); assert.equal(await attr(), 'light'); assert.equal(await bg(), 'rgb(251, 241, 199)', 'remembered on this device');
  await p.click('[data-themetoggle]'); assert.equal(await attr(), 'dark'); assert.equal(await bg(), 'rgb(40, 40, 40)'); await p.click('[data-themetoggle]'); assert.equal(await attr(), null); assert.equal(await p.evaluate(() => localStorage.getItem('opentick-packs-theme')), null, 'System forgets the choice');
  await p.emulateMedia({ colorScheme: 'light' }); assert.equal(await bg(), 'rgb(251, 241, 199)', 'and then follows the device again');
  const doc = await ctx.newPage(); await doc.goto(url + 'docs/'); assert.ok(await doc.locator('[data-themetoggle]').count(), 'the choice is on every page'); await p.click('[data-themetoggle]'); const d2 = await ctx.newPage(); await d2.goto(url + 'privacy.html'); assert.equal(await d2.evaluate(() => document.documentElement.getAttribute('data-theme')), 'light', 'and every page uses it'); await doc.close(); await d2.close(); await p.click('[data-themetoggle]'); await p.click('[data-themetoggle]');
  // low-resource mode
  assert.equal(await p.locator('.card').count(), TOTAL, 'normally everything is listed'); assert.equal(await p.isHidden('#more'), true);
  await p.goto(url + '?low'); await p.waitForSelector('.card'); assert.equal(await p.evaluate(() => document.documentElement.classList.contains('low')), true); assert.equal(await p.locator('#bgfx').count(), 0, 'no animated background'); assert.equal(await p.innerText('[data-lowtoggle]'), 'Low-resource mode: on');
  assert.match(await p.innerText('[data-bgtoggle]'), /off \(low-resource mode\)/); assert.equal(await p.locator('.card').count(), 24, 'listed 24 at a time'); assert.equal(await p.isVisible('#more'), true);
  assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('.card')).transitionDuration), '0s', 'no transitions'); assert.match(await p.innerText('#status'), /of \d+|pack/);
  await p.click('#morebtn'); assert.equal(await p.locator('.card').count(), TOTAL); assert.equal(await p.isHidden('#more'), true, 'all of it, when asked');
  await p.fill('#q', 'extra pack 0'); assert.ok(await p.locator('.card').count() <= 24, 'a search starts again at the first 24');
  await p.goto(url); await p.waitForSelector('.card'); assert.equal(await p.evaluate(() => document.documentElement.classList.contains('low')), true, 'remembered on this device'); assert.equal(await p.locator('.card').count(), 24);
  await p.click('[data-lowtoggle]'); assert.equal(await p.evaluate(() => document.documentElement.classList.contains('low')), false); assert.equal(await p.locator('.card').count(), TOTAL, 'the switch in the footer works at once'); await p.goto(url + '?low=0'); assert.equal(await p.evaluate(() => localStorage.getItem('opentick-packs-low')), null);
  // "I know what I'm doing": the three steps go away, on this device only, and come back with one press
  await p.goto(url); await p.waitForSelector('.card'); assert.equal(await p.isVisible('.steps'), true); await p.click('#hidesteps'); assert.equal(await p.isHidden('.steps'), true); assert.equal(await p.isVisible('#showsteps'), true); await p.reload(); await p.waitForSelector('.card'); assert.equal(await p.isHidden('.steps'), true, 'stays hidden');
  assert.equal(await p.isVisible('.hero h1'), true, 'only the three steps go, not the heading'); await p.click('#showsteps'); assert.equal(await p.isVisible('.steps'), true); await p.reload(); await p.waitForSelector('.card'); assert.equal(await p.isVisible('.steps'), true, 'and stays shown');
  await ctx.close(); srv.close();
}

assert.deepEqual(errs, [], 'no error in any page: ' + errs.join(' | ')); assert.ok([...hostsSeen].every(h => h.startsWith('127.0.0.1') || h === 'library-service.example.test'), 'only this website and the service were contacted: ' + [...hostsSeen]);
await browser.close();
console.log('site + service tests passed (real Worker and database behind a real browser: figures, sorts, counted download, sign-in by pairing, installed marks, reviews and moderation, reports, a half-down and a hostile service, theme, low-resource mode, hiding the steps)');
process.exit(0);
