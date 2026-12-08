// OpenTick (the app's own code, in its own test harness from OPENTICK_DIR) against the REAL library service (usage/v1.mjs through the Worker, on a real SQLite database,
// with the real signature check): linking a device by pairing, the optional installed-pack list, unlinking, "Delete all data", install counts, and "Report a problem".
// What this proves that neither side's own tests can: the two halves agree on every byte that is signed, and the app never sends more than it says it does.
// What it cannot prove: a real webview's IndexedDB (here a structured clone of the key is stored, which is what IndexedDB does), a deployed Worker, a live GitHub.
process.env.TZ = 'UTC';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { openTickDir } from '../scripts/lib/app.mjs';
import { d1, b64u } from './service-kit.mjs';
import { handle, resetState } from '../usage/worker.mjs';

const od = openTickDir(), { makeApp, fakeIndexedDB, clock } = await import(pathToFileURL(join(od, 'test', 'harness.mjs')).href);
const SERVICE = 'https://lib.test', LIBRARY = 'https://jebbycodes.github.io/OpenTick-Packs/index.json', UA = 'Secret-Browser-UA/9.9 (private-agent)', IP = '203.0.113.7', IP_SITE = '198.51.100.23';
const J = o => (o === undefined ? undefined : JSON.parse(JSON.stringify(o))), q = JSON.stringify;
const WORKER_INDEX = { opentick: 'pack-index', format: 1, packs: [
  { id: 'garden-journal', name: 'Garden journal', version: '1.0.0', file: 'packs/garden-journal.json' },
  { id: 'study-planner', name: 'Study planner', version: '1.0.0', file: 'packs/study-planner.json' },
  { id: 'home-maintenance', name: 'Home maintenance', version: '1.0.0', file: 'packs/home-maintenance.json' }], bundles: [] };
let service = true; // false: the service cannot be reached
const out = { gh: [] }; // what the Worker itself asks of GitHub
globalThis.fetch = async (u, o = {}) => {
  u = String(u);
  if (u.startsWith('https://example.test/index.json')) return new Response(JSON.stringify(WORKER_INDEX), { status: 200 });
  if (u.startsWith('https://api.github.com/')) { out.gh.push({ u, body: o.body }); return new Response(JSON.stringify({ number: 77, html_url: 'https://github.com/JebbyCodes/OpenTick-Packs/issues/77' }), { status: 201 }); }
  throw new Error('the Worker asked for an address it should not: ' + u);
};
resetState();
const env = { DB: d1(), INDEX_URL: 'https://example.test/index.json', SITE_ORIGINS: 'https://site.test', SESSION_PEPPER: 'pepper-for-tests-0123456789', MOD_TOKEN: 'mod-token-for-tests', GITHUB_TOKEN: 'gh-token-for-tests', GITHUB_REPO: 'JebbyCodes/OpenTick-Packs', MAX_PER_PACK_HOUR: '1000' };
let skew = 0; // how far the Worker's clock is from the device's
const work = (method, path, { body, headers = {}, ip = IP_SITE } = {}) => handle(new Request(SERVICE + path, { method, headers: { 'cf-connecting-ip': ip, 'user-agent': UA, ...(body !== undefined && !Object.keys(headers).some(k => k.toLowerCase() === 'content-type') ? { 'content-type': 'application/json' } : {}), ...headers }, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) }), env, { waitUntil() {} }, clock.t + skew);
const jj = async r => { const t = await r.text(); try { return t ? JSON.parse(t) : null; } catch (e) { return t; } };

// the app's network: the library's index file, and the service (through the real handler). Everything the app sends is kept.
const net = [];
let ipn = 0; const nextIp = () => '198.51.100.' + (++ipn % 250 + 1); // every device and every visit to the website comes from its own address, as in life (the limits are per address)
const fetchFor = ip => async (url, o = {}) => {
  url = String(url); const h = { ...(o.headers || {}) }; net.push({ method: o.method || 'GET', url, headers: h, body: o.body });
  if (url === LIBRARY) return new Response(JSON.stringify({ opentick: 'pack-index', format: 1, updated: '2026-11-19', packs: [], bundles: [], service: SERVICE, usage: SERVICE }), { status: 200 });
  if (url.startsWith(SERVICE + '/')) { if (!service) throw new TypeError('offline'); return work(o.method || 'GET', url.slice(SERVICE.length), { body: o.body, headers: h, ip }); }
  throw new TypeError('the app asked for an address it should not: ' + url);
};
const toService = () => net.filter(r => r.url.startsWith(SERVICE));
const fx = n => `${od}/test/fixtures/packs/${n}.json`;
import { readFileSync } from 'node:fs';
const mk = (prev = {}) => {
  const store = prev.store || {}, indexedDB = prev.indexedDB || fakeIndexedDB();
  if (!prev.indexedDB) { const set = indexedDB.kv.set.bind(indexedDB.kv); indexedDB.kv.set = (k, v) => set(k, structuredClone(v)); } // IndexedDB stores a structured CLONE, not the object: so does this
  const A = makeApp({ store, indexedDB, fetch: fetchFor(nextIp()), version: '0.10.1' }); A.store = store; A.indexedDB = indexedDB;
  A.__run(`globalThis.__said = []; toast = m => __said.push(m)`); A.said = () => J(A.__run('__said'));
  return A;
};
const addPack = (A, name, src = { kind: 'library', code: 'ABCD-EFGH', sha256: 'a'.repeat(64), size: 10 }) => { const r = A.packParse(readFileSync(fx(name), 'utf8')); A.packInstall(r.pack, src); A.flush(); return r.pack; };
const settle = (ms = 25) => new Promise(r => setTimeout(r, ms));
const startPairing = async (ip = nextIp()) => { const r = await work('POST', '/v1/pair/start', { body: {}, ip }); assert.equal(r.status, 200); return { ...(await jj(r)), ip }; };
const status = async s => jj(await work('GET', `/v1/pair/status?code=${s.code}&poll=${s.poll}`, { ip: s.ip }));
const me = async session => { const r = await work('GET', '/v1/me', { headers: { authorization: 'Bearer ' + session } }); assert.equal(r.status, 200); return jj(r); };
/* link a device the way a person does: the website shows a code, the app is given it and confirms; the website's page, which waited, gets a session */
const link = async (A, name = 'Work laptop') => {
  const s = await startPairing(); net.length = 0; const r = await A.__run(`lacctLink({ code: ${q(s.code)}, site: ${q(SERVICE)}, name: ${q(name)} })`); assert.equal(r.ok, true, r.error);
  const done = await status(s); assert.equal(done.status, 'done'); return { s, session: done.session, label: r.label };
};
clock.t = Date.UTC(2026, 11, 7, 10, 0, 0);

/* ---------- 1. nothing is linked, nothing is sent ---------- */
{
  const A = mk(); net.length = 0;
  assert.equal(A.__run('laCfg()'), null); assert.match(A.__run('lacctSettingsHtml()'), /Not linked/); assert.match(A.__run('lacctSettingsHtml()'), /Nothing is sent until you link a device/);
  await A.__run('lacctPush(true)'); A.__run('lacctChanged()'); await settle(); assert.deepEqual(net, [], 'not linked: not one request, whatever happens to the packs');
  addPack(A, 'garden-journal'); await settle(); assert.deepEqual(net, [], 'adding a pack while not linked sends nothing');
  assert.equal(A.store['opentick.libacct.v1'], undefined, 'nothing is stored');
}

/* ---------- 2. linking: the code, the key, the proof, and exactly what the service learns ---------- */
{
  const A = mk(); const s = await startPairing(); net.length = 0;
  const r = await A.__run(`lacctLink({ code: ${q(s.code.toLowerCase().replace('-', ' '))}, site: ${q(SERVICE)}, name: ${q('Work\u0000 laptop')} })`); assert.equal(r.ok, true, r.error);
  const reqs = toService(); assert.deepEqual(reqs.map(x => x.method + ' ' + x.url.slice(SERVICE.length)), ['POST /v1/pair/complete'], 'one request to the service');
  assert.equal(net[0].url, LIBRARY, 'the service address came from the library\'s own index file (the only place it is taken from)');
  const body = JSON.parse(reqs[0].body); assert.deepEqual(Object.keys(body).sort(), ['code', 'label', 'proof', 'publicKey'], 'the code, a label, the PUBLIC key and a proof');
  assert.deepEqual(Object.keys(body.publicKey).sort(), ['crv', 'kty', 'x', 'y'], 'no private part of the key (no "d")');
  assert.equal(body.label, 'Work laptop (OpenTick 0.10.1)', 'control characters are removed, the version is added'); assert.ok(Object.keys(reqs[0].headers).every(k => k === 'Content-Type'), 'no cookie, no authorisation');
  const done = await status(s); assert.equal(done.status, 'done'); assert.match(done.session, /^[A-Za-z0-9_-]{43}$/, 'the website\'s page that waited gets its session');
  const acct = await me(done.session); assert.equal(acct.devices.length, 1); assert.equal(acct.devices[0].label, body.label); assert.deepEqual(J(acct.installed), { packs: [], bundles: [] }, 'nothing about packs yet');
  // the key: made on the device, cannot be exported, is not in the data, the settings, a backup or a sync payload
  const key = await A.__run('laKeyGet()'); assert.ok(key, 'the key is kept (as IndexedDB keeps it: a structured copy)'); assert.equal(key.extractable, false); assert.equal(key.type, 'private');
  await assert.rejects(() => crypto.subtle.exportKey('jwk', key), 'a key made non-extractable cannot be read back, not even by OpenTick');
  const cfg = JSON.parse(A.store['opentick.libacct.v1']); assert.deepEqual(Object.keys(cfg).sort(), ['at', 'device', 'label', 'share', 'site', 'sent'].sort()); assert.equal(cfg.share, false, 'the installed list is OFF after linking'); assert.equal(cfg.device, acct.devices[0].id);
  const everything = JSON.stringify([A.buildPayload(), A.snapshot(), J(A.S.settings)]); for (const t of [cfg.device, body.proof, body.publicKey.x, done.session, 'libacct']) assert.ok(!everything.includes(t), 'never in the data, a sync payload or a backup: ' + t.slice(0, 12));
  assert.ok(!('libacct' in J(A.__run('PREF_SYNC'))), 'not a synced preference');
  assert.match(A.__run('lacctSettingsHtml()'), /Linked/); assert.match(A.__run('lacctSettingsHtml()'), /Not shared\. The website cannot see which packs you have/);
  // already linked: no second link, nothing sent
  net.length = 0; const again = await A.__run(`lacctLink({ code: ${q(s.code)}, site: ${q(SERVICE)} })`); assert.equal(again.ok, false); assert.deepEqual(net, [], 'already linked: no request');
  // the code can be used once: another device with the same code is refused and keeps no key
  const B = mk(); net.length = 0; const reuse = await B.__run(`lacctLink({ code: ${q(s.code)}, site: ${q(SERVICE)} })`); assert.equal(reuse.ok, false); assert.match(reuse.error, /not valid any more/);
  assert.equal(await B.__run('laKeyGet()'), null, 'a failed link leaves no key behind'); assert.equal(B.store['opentick.libacct.v1'], undefined);
}

/* ---------- 3. what is refused before anything is sent ---------- */
{
  const A = mk(), s = await startPairing(); net.length = 0;
  const wrongSite = await A.__run(`lacctLink({ code: ${q(s.code)}, site: 'https://evil.example', name: 'x' })`); assert.equal(wrongSite.ok, false); assert.match(wrongSite.error, /different service than the one the library publishes \(evil\.example\)/);
  assert.ok(!net.some(r => /evil/.test(r.url)), 'nothing is ever sent to the address a link named'); assert.deepEqual(toService(), [], 'and nothing to the real service either: the code was not spent');
  assert.equal(await A.__run('laKeyGet()'), null); assert.equal(A.store['opentick.libacct.v1'], undefined);
  for (const bad of ['', 'ABCD', 'ABCD-EFGH-IJKL', 'UUUU-UUUU', null, 1234, '../etc']) { net.length = 0; const r = await A.__run(`lacctLink({ code: ${q(bad)}, site: ${q(SERVICE)} })`); assert.equal(r.ok, false); assert.deepEqual(net, [], 'a code that is not a code is never sent: ' + String(bad)); }
  const ok = await A.__run(`lacctLink({ code: ${q(s.code)}, site: ${q(SERVICE)} })`); assert.equal(ok.ok, true, 'and the code still works afterwards');
  // the service cannot be reached: a plain message, no key left
  const B = mk(); service = false; const off = await B.__run(`lacctLink({ code: 'ABCD-EFGH', site: ${q(SERVICE)} })`); service = true; assert.equal(off.ok, false); assert.equal(await B.__run('laKeyGet()'), null); assert.equal(B.store['opentick.libacct.v1'], undefined);
  // a wrong code that the service has never issued
  const C = mk(); const bad = await C.__run(`lacctLink({ code: 'ZZZZ-ZZZZ', site: ${q(SERVICE)} })`); assert.equal(bad.ok, false); assert.match(bad.error, /not valid/); assert.equal(await C.__run('laKeyGet()'), null);
}

/* ---------- 4. the link on the page: opentick://library/pair?… only OFFERS ---------- */
{
  const A = mk(); A.__run(`globalThis.__offers = []; lacctOffer = (g) => { __offers.push(g); }`);
  const u = `opentick://library/pair?code=ABCD-EFGH&site=${encodeURIComponent(SERVICE)}`;
  assert.deepEqual(J(A.__run(`llParse(${q(u)})`)), { pair: { code: 'ABCD-EFGH', site: SERVICE } });
  for (const bad of ['opentick://library/pair', 'opentick://library/pair?code=ABCD-EFGH', 'opentick://library/pair?site=https%3A%2F%2Flib.test', `opentick://library/pair?code=UUUU-UUUU&site=${encodeURIComponent(SERVICE)}`, 'opentick://library/pair/extra?code=ABCD-EFGH&site=https%3A%2F%2Flib.test', 'opentick://library/pair?code=ABCD-EFGH&site=javascript%3Aalert(1)'])
    { const r = J(A.__run(`llParse(${q(bad)})`)); assert.ok(!r || r.bad || !r.pair || typeof r.pair !== 'object', 'not an offer: ' + bad); }
  net.length = 0; assert.equal(await A.bridgeHandleUrl(u), true); await settle(); assert.deepEqual(J(A.__run('__offers')), [{ code: 'ABCD-EFGH', site: SERVICE }], 'the screen is offered, with who asked'); assert.deepEqual(net, [], 'the link itself sends nothing and links nothing');
  assert.equal(A.store['opentick.libacct.v1'], undefined);
}

/* ---------- 5. the installed list: OFF until switched on; library packs only; signed; replay and tampering fail ---------- */
{
  const A = mk(), { session } = await link(A); addPack(A, 'garden-journal'); addPack(A, 'study-planner', { kind: 'file' }); addPack(A, 'home-maintenance');
  net.length = 0; A.__run('lacctChanged()'); await settle(); await A.__run('lacctPush(false)'); assert.deepEqual(toService(), [], 'linked but not sharing: nothing about the packs is sent');
  assert.deepEqual((await me(session)).installed?.packs || [], [], 'and the website has nothing');
  A.__run('LA.timeout = 5000'); await A.__run('laSetShare(true)');
  const puts = toService().filter(r => r.method === 'PUT'); assert.equal(puts.length, 1, 'switching it on sends the list once'); assert.equal(puts[0].url, SERVICE + '/v1/me/installed');
  assert.match(puts[0].headers.Authorization, /^OTDevice dev_[0-9A-HJKMNP-TV-Z]{20}\.\d{10}\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]{86}$/, 'signed by the device');
  assert.deepEqual(JSON.parse(puts[0].body), { packs: [{ id: 'garden-journal', version: '1.0.0' }, { id: 'home-maintenance', version: '1.0.0' }], bundles: [] }, 'library packs only: id and version, nothing else, and not the pack that came from a file');
  let acct = await me(session); assert.deepEqual(J(acct.installed.packs).map(p => p.id).sort(), ['garden-journal', 'home-maintenance']); assert.ok(!JSON.stringify(acct).includes('study-planner'));
  assert.match(A.__run('lacctSettingsHtml()'), /Last sent .*2 packs/); assert.equal(JSON.parse(A.store['opentick.libacct.v1']).share, true);
  // a stolen copy of that very request does nothing (one-time number), and a changed copy does not verify
  const r1 = await work('PUT', '/v1/me/installed', { body: puts[0].body, headers: { authorization: puts[0].headers.Authorization }, ip: IP }); assert.equal(r1.status, 401, 'replay refused');
  const evil = JSON.stringify({ packs: [{ id: 'garden-journal', version: '9.9.9' }], bundles: [] });
  const sig2 = await A.__run(`(async () => { const c = laCfg(); const ts = Math.floor(Date.now() / 1000), nonce = 'nonce-for-tamper-test'; const key = await laKeyGet(); const body = JSON.stringify({ packs: [], bundles: [] }); const hash = laHex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(body))); return { h: 'OTDevice ' + c.device + '.' + ts + '.' + nonce + '.' + await laSign(key, 'PUT\\n/v1/me/installed\\n' + ts + '\\n' + nonce + '\\n' + hash) }; })()`);
  assert.equal((await work('PUT', '/v1/me/installed', { body: evil, headers: { authorization: sig2.h }, ip: IP })).status, 401, 'a signature for one body does not verify another');
  // unchanged: not sent again; changed: sent after a pause; a pack added from a file: not in it
  net.length = 0; await A.__run('lacctPush(false)'); assert.deepEqual(toService(), [], 'nothing changed: nothing sent');
  addPack(A, 'calm-themes'); net.length = 0; await A.__run('lacctPush(false)'); const p2 = toService().filter(r => r.method === 'PUT'); assert.equal(p2.length, 1); assert.deepEqual(JSON.parse(p2[0].body).packs.map(p => p.id), ['calm-themes', 'garden-journal', 'home-maintenance']);
  // removing a pack: the list follows
  A.__run(`pksSetState('garden-journal', 'removed')`); net.length = 0; await A.__run('lacctPush(false)'); assert.deepEqual(JSON.parse(toService().find(r => r.method === 'PUT').body).packs.map(p => p.id), ['calm-themes', 'home-maintenance'], 'a removed pack leaves the list');
  // locked (encryption): nothing is read, nothing is sent
  A.__run('Vault.locked = true'); net.length = 0; await A.__run('lacctPush(true)'); assert.deepEqual(net, [], 'locked: not one request'); A.__run('Vault.locked = false');
  // the service cannot be reached: said plainly, tried again later, nothing lost
  service = false; await A.__run('lacctPush(true)'); service = true; let cfg = J(A.__run('laCfg()')); assert.equal(cfg.sent.ok, false); assert.match(cfg.sent.why, /could not be reached/); assert.match(A.__run('lacctSettingsHtml()'), /Could not send: The library could not be reached\. It is tried again later/);
  A.__run('clearTimeout(LA.timer)');
  // the Worker's clock is far off: the service refuses (it will not accept an old or future request) and the person is told why
  skew = 20 * 60e3; await A.__run('lacctPush(true)'); skew = 0; cfg = J(A.__run('laCfg()')); assert.equal(cfg.sent.ok, false); assert.match(cfg.sent.why, /clock/); A.__run('clearTimeout(LA.timer)');
  await A.__run('lacctPush(true)'); assert.equal(J(A.__run('laCfg()')).sent.ok, true, 'and it works again once the clocks agree');
  // switching it off empties the list at the library and stops sending
  net.length = 0; await A.__run('laSetShare(false)'); assert.ok(toService().some(r => r.method === 'DELETE' && r.url === SERVICE + '/v1/me/installed'), 'the list at the library is emptied'); acct = await me(session); assert.deepEqual(acct.installed?.packs || [], []);
  net.length = 0; addPack(A, 'study-planner'); A.__run('lacctChanged()'); await A.__run('lacctPush(false)'); assert.deepEqual(toService(), [], 'off: nothing is sent when packs change');
  A.__run('clearTimeout(LA.timer); clearTimeout(LA.debounce)');
}

/* ---------- 6. the website removes the device: the app notices and lets go of its key ---------- */
{
  const A = mk(), { session } = await link(A, 'Phone'); await A.__run('laSetShare(true)'); const dev = J(A.__run('laCfg()')).device;
  assert.equal((await work('DELETE', `/v1/devices/${dev}`, { headers: { authorization: 'Bearer ' + session } })).status, 204, 'removed on the website');
  addPack(A, 'garden-journal'); await A.__run('lacctPush(true)'); assert.equal(A.__run('laCfg()'), null, 'the next time the app talks to the service it learns, and unlinks itself'); assert.equal(await A.__run('laKeyGet()'), null, 'the key is deleted');
  assert.ok(A.said().some(m => /removed from your library account/.test(m)), 'and says so');
}

/* ---------- 7. unlinking, with and without a connection; "Delete all data" unlinks too ---------- */
{
  const A = mk(), { session } = await link(A, 'Tablet'); const dev = J(A.__run('laCfg()')).device;
  net.length = 0; const r = await A.__run('lacctUnlink()'); assert.equal(r.told, true);
  const dels = toService(); assert.deepEqual(dels.map(x => x.method + ' ' + x.url.slice(SERVICE.length)), ['DELETE /v1/device/self'], 'one signed request'); assert.match(dels[0].headers.Authorization, /^OTDevice /);
  assert.equal(A.__run('laCfg()'), null); assert.equal(await A.__run('laKeyGet()'), null, 'the key is gone from the device'); assert.equal(A.store['opentick.libacct.v1'], undefined);
  assert.equal((await me(session)).devices.find(d => d.id === dev), undefined, 'and the device is gone at the service');
  assert.match(A.__run('lacctSettingsHtml()'), /Not linked/);
  // offline: still unlinked here, and told so
  const B = mk(); await link(B, 'Desk'); service = false; const o = await B.__run('lacctUnlink()'); service = true; assert.equal(o.told, false); assert.equal(B.__run('laCfg()'), null); assert.equal(await B.__run('laKeyGet()'), null, 'offline: the key is deleted anyway');
  // Delete all data
  const C = mk(), c = await link(C, 'Delete test'); const cd = J(C.__run('laCfg()')).device; addPack(C, 'garden-journal');
  await C.wipeAll({}); await settle(60); assert.equal(C.__run('laCfg()'), null, 'delete everything: this device is unlinked'); assert.equal(await C.__run('laKeyGet()'), null);
  assert.equal((await me(c.session)).devices.find(d => d.id === cd), undefined, 'and removed at the library');
}

/* ---------- 8. install counts reach the service, once, only when counting is on, and never for a file ---------- */
{
  const A = mk(); net.length = 0; addPack(A, 'garden-journal'); await settle(); assert.deepEqual(toService(), [], 'counting is off: nothing');
  const B = mk(); B.__run('pkstSetOn(true)'); await settle(); net.length = 0;
  addPack(B, 'garden-journal'); addPack(B, 'study-planner', { kind: 'file' }); await settle(60);
  const inst = toService().filter(r => /\/v1\/install$/.test(r.url)); assert.equal(inst.length, 1, 'one install, not the file'); assert.deepEqual(Object.keys(JSON.parse(inst[0].body)).sort(), ['pack', 'token', 'version']);
  const st = await jj(await work('GET', '/v1/stats')); assert.equal(st.packs['garden-journal'].installs, 1, 'the service counted it'); assert.equal(st.packs['study-planner']?.installs ?? 0, 0);
  net.length = 0; const again = B.packParse(readFileSync(fx('garden-journal'), 'utf8')).pack; B.packInstall(again, { kind: 'library', code: 'ABCD-EFGH', sha256: 'a'.repeat(64), size: 10 }); await settle(); assert.deepEqual(toService().filter(r => /install/.test(r.url)), [], 'added again on the same device: not counted again');
  assert.equal((await jj(await work('GET', '/v1/stats'))).packs['garden-journal'].installs, 1);
  // another device that turns counting on counts once more (a device, not a person)
  const C = mk(); C.__run('pkstSetOn(true)'); await settle(); addPack(C, 'garden-journal'); await settle(60); assert.equal((await jj(await work('GET', '/v1/stats'))).packs['garden-journal'].installs, 2);
  // the opt-in is the "Pack usage counts" switch and not the account: a linked device that shares its list still counts nothing unless that is on
  const D = mk(); await link(D); await D.__run('laSetShare(true)'); net.length = 0; addPack(D, 'home-maintenance'); await settle(60); assert.deepEqual(toService().filter(r => /\/v1\/install$/.test(r.url)), [], 'linking and sharing are not counting');
  D.__run('clearTimeout(LA.timer); clearTimeout(LA.debounce)');
}

/* ---------- 9. Report a problem ---------- */
{
  const A = mk(); out.gh.length = 0; net.length = 0;
  const pack = { kind: 'pack', id: 'garden-journal', version: '1.0.0', name: 'Garden journal', format: 3, warnings: ['An unknown field was ignored'] };
  let r = await A.__run(`lacctSendReport(${q(pack)}, { category: 'bug', description: 'The tick box does not save', details: true })`); assert.equal(r.done, true, r.msg); assert.match(r.msg, /public on GitHub as issue #77/);
  const sent = JSON.parse(toService().find(x => /\/v1\/issues$/.test(x.url)).body); assert.deepEqual(sent, { kind: 'pack', id: 'garden-journal', version: '1.0.0', category: 'bug', description: 'The tick box does not save', diagnostics: { app: '0.10.1', platform: 'web', format: 3, warnings: ['An unknown field was ignored'] } }, 'exactly what the dialog says, nothing from the person\'s data');
  assert.ok(!Object.keys(toService().find(x => /\/v1\/issues$/.test(x.url)).headers).some(k => /^(authorization|cookie)$/i.test(k)), 'a report needs no account and sends no identifier');
  assert.equal(out.gh.length, 1, 'the service made the issue (the app never talks to GitHub)'); assert.ok(!/gh-token|authorization/i.test(JSON.stringify(sent)));
  // without technical details: none are sent
  net.length = 0; r = await A.__run(`lacctSendReport(${q({ ...pack, id: 'study-planner' })}, { category: 'docs', description: '', details: false })`); assert.equal(r.done, true); const s2 = JSON.parse(toService().find(x => /\/v1\/issues$/.test(x.url)).body); assert.deepEqual(s2, { kind: 'pack', id: 'study-planner', version: '1.0.0', category: 'docs' });
  // the same report twice in a day
  net.length = 0; r = await A.__run(`lacctSendReport(${q(pack)}, { category: 'bug', description: 'The tick box does not save', details: true })`); assert.equal(r.done, true); assert.match(r.msg, /already reported today/);
  // a security report is not made public
  out.gh.length = 0; r = await A.__run(`lacctSendReport(${q({ ...pack, id: 'home-maintenance' })}, { category: 'security', description: 'It reads something it should not', details: true })`); assert.equal(r.done, true); assert.match(r.msg, /kept private/); assert.equal(out.gh.length, 0, 'nothing was made public');
  const priv = await jj(await work('GET', '/v1/admin/reports?private=1', { headers: { authorization: 'Bearer mod-token-for-tests' } })); assert.ok(JSON.stringify(priv).includes('home-maintenance'), 'it is kept for the maintainers');
  // a category the app does not know becomes "other"; a pack id that is not an id is never sent
  net.length = 0; r = await A.__run(`lacctSendReport(${q({ ...pack, id: 'garden-journal' })}, { category: '<script>', description: 'x'.repeat(5000), details: false })`); const s3 = JSON.parse(toService().find(x => /\/v1\/issues$/.test(x.url))?.body || '{}'); assert.ok(s3.category === 'other' && s3.description.length === 2000 || r.bad, 'unknown category, long text: made safe');
  net.length = 0; r = await A.__run(`lacctSendReport({ kind: 'pack', id: '../../x' }, { category: 'bug' })`); assert.equal(r.bad, true); assert.deepEqual(net, []);
  // the service is down: a plain sentence; no library service: GitHub's own form instead
  service = false; r = await A.__run(`lacctSendReport(${q({ ...pack, id: 'study-planner' })}, { category: 'broken', description: 'down', details: true })`); service = true; assert.equal(r.bad, true); assert.match(r.msg, /could not be reached/);
}

/* ---------- 10. what is written to the diagnostic log (at its most detailed level) never holds a secret or anything the person wrote ---------- */
{
  const A = mk(); A.__run(`lgSetCfg({ level: 'trace' })`);
  const NAME = 'PRIVATE-device-name-31f7', WORDS = 'PRIVATE-report-words-77ac';
  const { session } = await link(A, NAME); const code = JSON.parse(net.find(r => /pair\/complete/.test(r.url)).body);
  addPack(A, 'garden-journal'); await A.__run('laSetShare(true)'); const auth = toService().find(r => r.method === 'PUT').headers.Authorization;
  await A.__run(`lacctSendReport({ kind: 'pack', id: 'garden-journal', version: '1.0.0', format: 3 }, { category: 'bug', description: ${q(WORDS)}, details: true })`);
  const cfg = J(A.__run('laCfg()')); service = false; await A.__run('lacctPush(true)'); service = true; A.__run('clearTimeout(LA.timer)'); await A.__run('lacctUnlink()');
  const text = await A.__run('lgReadAll()'); assert.ok(/library/.test(text), 'the library area is in the log: ' + text.length + ' characters');
  assert.match(text, /linked this device|device linked|library account/i, 'what an engineer needs: that linking happened'); assert.match(text, /unlink/i, 'and unlinking');
  for (const bad of [session, auth, auth.split('.').pop(), code.proof, code.publicKey.x, code.publicKey.y, NAME, WORDS, cfg.device, 'OTDevice', 'Authorization'])
    assert.ok(bad && bad.length > 3 && !text.includes(bad), 'must not be in the log: ' + String(bad).slice(0, 14));
}

console.log('app + service: linking, key, signing, installed list, unlink, delete-all, install counts and reports agree, byte for byte');
process.exit(0);
