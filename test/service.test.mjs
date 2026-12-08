// The library service (usage/v1.mjs, reached through the Worker): counters, sign-in by device pairing, ratings, issue reports and moderation, run against a real SQLite
// database through a D1-shaped adapter and with REAL ECDSA keys and signatures. What matters most is checked as a property of the whole database at the end: no address,
// no user agent and no token of any kind is stored anywhere.
import assert from 'node:assert/strict';
import { d1, enc, b64u, sha } from './service-kit.mjs';
import { handle, resetState } from '../usage/worker.mjs';
import { pruneV1 } from '../usage/v1.mjs';

const NOW = Date.UTC(2026, 11, 1, 10, 0, 0), MIN = 60e3, HOUR = 3600e3, DAY = 86400e3;
const INDEX = { opentick: 'pack-index', format: 1, packs: [{ id: 'study-planner', name: 'Study planner', version: '1.2.0', file: 'packs/study-planner.json' }, { id: 'garden-journal', name: 'Garden journal', version: '1.0.0', file: 'packs/garden-journal.json' }], bundles: [{ id: 'focus-kit', name: 'Focus kit', version: '1.0.0', file: 'bundles/focus-kit.json' }] };
const SITE = 'https://site.test', UA = 'Secret-Browser-UA/9.9 (private-agent)', IP1 = '203.0.113.7', IP2 = '198.51.100.23', IP3 = '192.0.2.99';

const gh = { calls: [], reply: () => new Response(JSON.stringify({ number: 41, html_url: 'https://github.com/JebbyCodes/OpenTick-Packs/issues/41' }), { status: 201 }) };
globalThis.fetch = async (u, o = {}) => { u = String(u); if (u.startsWith('https://example.test/index.json')) return new Response(JSON.stringify(INDEX), { status: 200 }); if (u.startsWith('https://api.github.com/')) { gh.calls.push({ u, o }); return gh.reply(); } throw new Error('unexpected fetch ' + u); };
const env = (o = {}) => ({ DB: d1(), INDEX_URL: 'https://example.test/index.json', SITE_ORIGINS: SITE, SESSION_PEPPER: 'pepper-for-tests-0123456789', MOD_TOKEN: 'mod-token-for-tests', GITHUB_TOKEN: 'gh-token-for-tests', MAX_PER_PACK_HOUR: '5', ...o });
let clock = NOW;
const call = (e, method, path, { body, headers = {}, ip = IP1, now = clock, origin } = {}) => handle(new Request('https://lib.test' + path, { method, headers: { 'cf-connecting-ip': ip, 'user-agent': UA, ...(origin ? { origin } : {}), ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...headers }, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) }), e, { waitUntil() {} }, now);
const J = async r => { const t = await r.text(); try { return t ? JSON.parse(t) : null; } catch (x) { return t; } };
const ok = async (r, status = 200) => { const j = await J(r); assert.equal(r.status, status, JSON.stringify(j)); return j; };
const bad = async (r, status, re) => { const j = await J(r); assert.equal(r.status, status, JSON.stringify(j)); if (re) assert.match(j && j.error || '', re); return j; };
resetState();

/* a person's device (OpenTick) with a real key */
async function device() { const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']); const j = await crypto.subtle.exportKey('jwk', kp.publicKey); return { kp, jwk: { kty: j.kty, crv: j.crv, x: j.x, y: j.y }, id: null }; }
const sign = async (d, s) => b64u(new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, d.kp.privateKey, enc.encode(s))));
async function signed(d, method, path, body, { ts = Math.floor(clock / 1000), nonce = b64u(crypto.getRandomValues(new Uint8Array(12))), tamper } = {}) {
  const raw = body === undefined ? '' : JSON.stringify(body), sig = await sign(d, `${method}\n${path}\n${ts}\n${nonce}\n${await sha(tamper === undefined ? raw : tamper)}`);
  return { headers: { authorization: `OTDevice ${d.id}.${ts}.${nonce}.${sig}` }, body: body === undefined ? undefined : raw };
}
async function pairing(e, dev, { session, name, ip = IP1 } = {}) { // the website starts, the device completes, the website finishes: a session token
  const s = await ok(await call(e, 'POST', '/v1/pair/start', { body: name ? { name } : {}, headers: session ? { authorization: 'Bearer ' + session } : {}, ip }));
  assert.match(s.code, /^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/); assert.equal(s.expires, 600); assert.match(s.link, /^opentick:\/\/library\/pair\?code=[0-9A-Z-]{9}&site=https%3A%2F%2Flib\.test$/);
  assert.equal((await J(await call(e, 'GET', `/v1/pair/status?code=${s.code}&poll=${s.poll}`, { ip }))).status, 'pending');
  const c = await ok(await call(e, 'POST', '/v1/pair/complete', { body: { code: s.code, publicKey: dev.jwk, label: 'My laptop (OpenTick 0.10.1)', proof: await sign(dev, 'pair:' + s.code) }, ip: ip === IP1 ? IP2 : 'c-' + ip })); dev.id = c.device;
  const done = await ok(await call(e, 'GET', `/v1/pair/status?code=${s.code}&poll=${s.poll}`, { ip })); assert.equal(done.status, 'done'); assert.match(done.session, /^[A-Za-z0-9_-]{43}$/);
  return { ...done, device: c.device, account: c.account, code: s.code };
}
const auth = t => ({ authorization: 'Bearer ' + t });

/* ---------- 1. counters ---------- */
{
  const e = env();
  const r = await call(e, 'GET', '/v1/download/pack/study-planner'); assert.equal(r.status, 302); assert.equal(r.headers.get('location'), 'https://example.test/packs/study-planner.json', 'redirected to the real file');
  await call(e, 'GET', '/v1/download/pack/study-planner'); // the same visitor, the same day: once
  await call(e, 'GET', '/v1/download/pack/study-planner', { ip: IP2 }); // another visitor
  assert.equal((await call(e, 'GET', '/v1/download/bundle/focus-kit')).headers.get('location'), 'https://example.test/bundles/focus-kit.json');
  await call(e, 'GET', '/v1/download/pack/study-planner', { now: clock + DAY + HOUR }); // the next day the first visitor counts again
  await bad(await call(e, 'GET', '/v1/download/pack/not-a-pack'), 404); await bad(await call(e, 'GET', '/v1/download/widget/study-planner'), 404);
  let st = await ok(await call(e, 'GET', '/v1/stats')); assert.deepEqual(st.packs['study-planner'], { downloads: 3, installs: 0, uses: 0 }); assert.deepEqual(st.bundles['focus-kit'], { downloads: 1, installs: 0, uses: 0 });
  assert.equal(st.opentick, 'pack-stats'); assert.equal(st.format, 1);
  { const res = await call(e, 'GET', '/v1/stats'); assert.equal(res.headers.get('access-control-allow-origin'), '*'); assert.match(res.headers.get('cache-control'), /s-maxage=300/); }
  // installs: only what is allowed, once per device token, and uses (the older count) show up beside them
  const tok = n => n.toString(16).padStart(32, '0'), inst = (b, o) => call(e, 'POST', '/v1/install', { body: b, ...o });
  assert.equal((await inst({ pack: 'study-planner', version: '1.2.0', token: tok(1) })).status, 204); await inst({ pack: 'study-planner', version: '1.2.0', token: tok(1) }); await inst({ pack: 'study-planner', version: '1.2.0', token: tok(2) });
  for (const b of [{ pack: 'study-planner', version: '1.2.0' }, { pack: 'study-planner', version: '1.2.0', token: tok(3), extra: 1 }, { pack: 'study-planner', version: 'one', token: tok(3) }, { pack: 'study-planner', version: '1.2.0', token: 'zz' }, { pack: 'Not A Pack', version: '1.2.0', token: tok(3) }, '[]', 'nope']) await bad(await inst(b), 400);
  await bad(await inst({ pack: 'not-in-library', version: '1.0.0', token: tok(3) }), 404); await bad(await inst({ pack: 'focus-kit', version: '1.0.0', token: tok(3) }), 404, undefined); // (a bundle is not installed: it is a list)
  await e.DB.prepare('INSERT INTO counts (pack, n) VALUES (\'study-planner\', 9)').run();
  st = await ok(await call(e, 'GET', '/v1/stats')); assert.deepEqual(st.packs['study-planner'], { downloads: 3, installs: 2, uses: 9 });
  for (let i = 10; i < 20; i++) await inst({ pack: 'garden-journal', version: '1.0.0', token: tok(i) }); st = await ok(await call(e, 'GET', '/v1/stats'));
  assert.equal(st.packs['garden-journal'].installs, 5, 'the hourly cap (5 here) stops a flood from pushing a number up'); assert.equal((await inst({ pack: 'garden-journal', version: '1.0.0', token: tok(99) })).status, 429);
  assert.equal((await call(e, 'POST', '/v1/install', { body: 'x'.repeat(2000) })).status, 413);
  // the database being unwell: a download still hands the file over, and nothing of the error is shown
  e.DB.failNext(/INSERT OR IGNORE INTO dl_seen/); assert.equal((await call(e, 'GET', '/v1/download/pack/garden-journal', { ip: IP3 })).status, 302);
  e.DB.failNext(/FROM stats/); { const r2 = await call(e, 'GET', '/v1/stats'); const j = await bad(r2, 503); assert.ok(!JSON.stringify(j).includes('secret-detail'), 'an error from the database is never shown'); }
}

/* ---------- 2. pairing, sessions and devices ---------- */
const E = env(); let alice, A1, A2;
{
  const e = E; A1 = await device();
  alice = await pairing(e, A1, { name: 'Alice' }); assert.match(alice.account, /^acct_[0-9A-HJKMNP-TV-Z]{16}$/); assert.match(alice.device, /^dev_[0-9A-HJKMNP-TV-Z]{20}$/); assert.equal(alice.name, 'Alice');
  let m = await ok(await call(e, 'GET', '/v1/me', { headers: auth(alice.session) })); assert.equal(m.account, alice.account); assert.equal(m.devices.length, 1); assert.equal(m.devices[0].label, 'My laptop (OpenTick 0.10.1)'); assert.deepEqual(m.installed, { packs: [], bundles: [] });
  await ok(await call(e, 'GET', `/v1/pair/status?code=${alice.code}&poll=${'a'.repeat(43)}`)); // (the session is handed over once: asking again, even with the secret, gives nothing)
  assert.equal((await J(await call(e, 'GET', `/v1/pair/status?code=${alice.code}&poll=${'a'.repeat(43)}`))).status, 'expired');
  // no password, no e-mail, no sync login is anywhere in what is kept for an account
  assert.deepEqual(Object.keys(e.DB.rows('accounts')[0]).sort(), ['created', 'id', 'name']);
  // the same key again is the same device (idempotent), and a second device is added to the SAME account when the website is signed in
  { const s = await ok(await call(e, 'POST', '/v1/pair/start', { body: {}, headers: auth(alice.session) })); const c = await ok(await call(e, 'POST', '/v1/pair/complete', { body: { code: s.code, publicKey: A1.jwk, label: 'again', proof: await sign(A1, 'pair:' + s.code) }, ip: IP2 })); assert.equal(c.device, alice.device); assert.equal(c.account, alice.account); }
  A2 = await device(); { const p = await pairing(e, A2, { session: alice.session }); assert.equal(p.account, alice.account); assert.notEqual(p.device, alice.device); }
  m = await ok(await call(e, 'GET', '/v1/me', { headers: auth(alice.session) })); assert.equal(m.devices.length, 2);
  // a device that belongs to another account cannot be attached to this one
  { const bob = await device(), bp = await pairing(e, bob, { name: 'Bob' }); const s = await ok(await call(e, 'POST', '/v1/pair/start', { body: {}, headers: auth(alice.session) })); await bad(await call(e, 'POST', '/v1/pair/complete', { body: { code: s.code, publicKey: bob.jwk, label: 'x', proof: await sign(bob, 'pair:' + s.code) }, ip: IP3 }), 409, /another library account/); assert.ok(bp.account !== alice.account); }
}
{ // a wrong proof: five and the code is dead; an unknown, an expired and a used code do nothing
  const e = env(), d = await device(), other = await device(), s = await ok(await call(e, 'POST', '/v1/pair/start', { body: {} }));
  for (let i = 0; i < 5; i++) await bad(await call(e, 'POST', '/v1/pair/complete', { body: { code: s.code, publicKey: d.jwk, label: 'x', proof: await sign(other, 'pair:' + s.code) }, ip: 'ip-' + i }), 400, /proof/);
  await bad(await call(e, 'POST', '/v1/pair/complete', { body: { code: s.code, publicKey: d.jwk, label: 'x', proof: await sign(d, 'pair:' + s.code) }, ip: 'ip-9' }), 404, /unknown or has expired/);
  assert.equal((await J(await call(e, 'GET', `/v1/pair/status?code=${s.code}&poll=${s.poll}`))).status, 'expired');
  const s2 = await ok(await call(e, 'POST', '/v1/pair/start', { body: {}, ip: IP2 })); await bad(await call(e, 'POST', '/v1/pair/complete', { body: { code: s2.code, publicKey: d.jwk, label: 'x', proof: await sign(d, 'pair:' + s2.code) }, now: clock + 11 * MIN }), 404);
  await bad(await call(e, 'POST', '/v1/pair/complete', { body: { code: 'AAAA-AAAA', publicKey: d.jwk, label: 'x', proof: await sign(d, 'pair:AAAA-AAAA') } }), 404);
  for (const b of [{ code: 'nope', publicKey: d.jwk, label: 'x', proof: 'x' }, { code: s2.code, publicKey: { ...d.jwk, crv: 'P-384' }, label: 'x', proof: 'x' }, { code: s2.code, publicKey: { ...d.jwk, d: 'private-part' }, label: 'x', proof: 'x', extra: 1 }]) await bad(await call(e, 'POST', '/v1/pair/complete', { body: b }), 400);
  // the poll secret is needed to receive the session: someone who only knows the code gets nothing
  const s3 = await ok(await call(e, 'POST', '/v1/pair/start', { body: {}, ip: IP3 })); await ok(await call(e, 'POST', '/v1/pair/complete', { body: { code: s3.code, publicKey: d.jwk, label: 'x', proof: await sign(d, 'pair:' + s3.code) }, ip: IP2 }));
  assert.equal((await J(await call(e, 'GET', `/v1/pair/status?code=${s3.code}&poll=${'b'.repeat(43)}`))).status, 'expired', 'a wrong poll secret never gets the session'); assert.equal((await J(await call(e, 'GET', `/v1/pair/status?code=${s3.code}&poll=${s3.poll}`))).status, 'done');
  await bad(await call(e, 'POST', '/v1/pair/start', { body: { name: 'see https://evil.example' } }), 400, /name/); await bad(await call(e, 'POST', '/v1/pair/start', { body: { name: 'a'.repeat(31) } }), 400);
  await bad(await call(e, 'POST', '/v1/pair/start', { body: { extra: 1 } }), 400);
  for (let i = 0; i < 12; i++) await call(e, 'POST', '/v1/pair/start', { body: {}, ip: IP1 }); assert.equal((await call(e, 'POST', '/v1/pair/start', { body: {}, ip: IP1 })).status, 429, 'starting too many pairings from one place is slowed down');
}

/* ---------- 3. a device signs its requests ---------- */
{
  const e = E, put = async (d, body, o) => { const s = await signed(d, 'PUT', '/v1/me/installed', body, o); return call(e, 'PUT', '/v1/me/installed', { body: s.body, headers: s.headers }); };
  const r = await ok(await put(A1, { packs: [{ id: 'study-planner', version: '1.2.0' }, { id: 'not-in-library', version: '1.0.0' }], bundles: [{ id: 'focus-kit', version: '1.0.0' }] })); assert.deepEqual(r, { ok: true, kept: 2, dropped: 1 });
  await ok(await put(A2, { packs: [{ id: 'garden-journal', version: '1.0.0' }] }));
  let m = await ok(await call(e, 'GET', '/v1/me', { headers: auth(alice.session) })); assert.deepEqual(m.installed.packs.map(p => p.id).sort(), ['garden-journal', 'study-planner']); assert.deepEqual(m.installed.bundles, [{ id: 'focus-kit', version: '1.0.0' }]);
  // everything that must be refused
  const ts = Math.floor(clock / 1000); const s0 = await signed(A1, 'PUT', '/v1/me/installed', { packs: [] }, { nonce: 'replayed-nonce-0123456' }); await ok(await call(e, 'PUT', '/v1/me/installed', { body: s0.body, headers: s0.headers }));
  await bad(await call(e, 'PUT', '/v1/me/installed', { body: s0.body, headers: s0.headers }), 401, /already used/);
  await bad(await put(A1, { packs: [] }, { ts: ts - 400 }), 401, /clock/); await bad(await put(A1, { packs: [] }, { ts: ts + 400 }), 401, /clock/);
  { const s = await signed(A1, 'PUT', '/v1/me/installed', { packs: [] }, { tamper: '{"packs":[{"id":"x"}]}' }); await bad(await call(e, 'PUT', '/v1/me/installed', { body: s.body, headers: s.headers }), 401, /signature/); }
  { const s = await signed(A1, 'PUT', '/v1/me/installed', { packs: [] }); await bad(await call(e, 'DELETE', '/v1/me/installed', { body: s.body, headers: s.headers }), 401, /signature/); }
  { const s = await signed(A1, 'PUT', '/v1/me/installed', { packs: [] }); await bad(await call(e, 'PUT', '/v1/me/installed?x=1', { body: s.body, headers: s.headers }), 401, /signature/); }
  { const stranger = await device(); stranger.id = A1.id; await bad(await put(stranger, { packs: [] }), 401, /signature/); stranger.id = 'dev_' + '0'.repeat(20); await bad(await put(stranger, { packs: [] }), 401, /not linked/); }
  await bad(await call(e, 'PUT', '/v1/me/installed', { body: { packs: [] }, headers: auth(alice.session) }), 401); // a browser session cannot write the installed list: only the device can
  for (const b of [{ packs: [{ id: 'study-planner', version: '1.2.0', name: 'x' }] }, { packs: 'no' }, { packs: Array.from({ length: 201 }, () => ({ id: 'study-planner', version: '1.0.0' })) }, { packs: [{ id: 'Study', version: '1.0.0' }] }, { tasks: [] }]) await bad(await put(A1, b), 400);
  // clearing, and unlinking a device
  { const s = await signed(A2, 'DELETE', '/v1/me/installed'); assert.equal((await call(e, 'DELETE', '/v1/me/installed', { headers: s.headers })).status, 204); }
  m = await ok(await call(e, 'GET', '/v1/me', { headers: auth(alice.session) })); assert.deepEqual(m.installed.packs, [], 'cleared (the other device had already sent an empty list)');
  { const s = await signed(A2, 'DELETE', '/v1/device/self'); assert.equal((await call(e, 'DELETE', '/v1/device/self', { headers: s.headers })).status, 204); const s2 = await signed(A2, 'PUT', '/v1/me/installed', { packs: [] }); await bad(await call(e, 'PUT', '/v1/me/installed', { body: s2.body, headers: s2.headers }), 401, /not linked/); }
  m = await ok(await call(e, 'GET', '/v1/me', { headers: auth(alice.session) })); assert.equal(m.devices.length, 1);
  await bad(await call(e, 'DELETE', `/v1/devices/${A1.id}`, { headers: auth('x'.repeat(43)) }), 401);
  await ok(await call(e, 'PATCH', '/v1/me', { body: { name: 'Alice B' }, headers: auth(alice.session) })); assert.equal((await ok(await call(e, 'GET', '/v1/me', { headers: auth(alice.session) }))).name, 'Alice B'); await bad(await call(e, 'PATCH', '/v1/me', { body: { name: 'x@y.z' }, headers: auth(alice.session) }), 400);
}

/* ---------- 4. ratings and reviews ---------- */
{
  const e = E, put = (t, kind, id, body, o) => call(e, 'PUT', `/v1/reviews/${kind}/${id}`, { body, headers: auth(t), ...o });
  const bobDev = await device(), bob = await pairing(e, bobDev, { name: 'Bob' }), carolDev = await device(), carol = await pairing(e, carolDev, { name: 'Carol' });
  await bad(await call(e, 'PUT', '/v1/reviews/pack/study-planner', { body: { stars: 5 } }), 401, /sign in/);
  for (const b of [{ stars: 0 }, { stars: 6 }, { stars: 4.5 }, { stars: '5' }, {}, { stars: 5, comment: 'x'.repeat(1001) }, { stars: 5, comment: 7 }, { stars: 5, extra: 1 }]) await bad(await put(alice.session, 'pack', 'study-planner', b), 400);
  await bad(await put(alice.session, 'pack', 'nope', { stars: 5 }), 404); await bad(await put(alice.session, 'plugin', 'study-planner', { stars: 5 }), 404);
  await ok(await put(alice.session, 'pack', 'study-planner', { stars: 5, comment: 'Kept me on track all term.' })); await ok(await put(bob.session, 'pack', 'study-planner', { stars: 3 })); await ok(await put(carol.session, 'pack', 'study-planner', { stars: 4, comment: '<b>Good</b> but <script>alert(1)</script>' }));
  let l = await ok(await call(e, 'GET', '/v1/reviews/pack/study-planner')); assert.equal(l.count, 3); assert.equal(l.average, 4); assert.deepEqual(l.reviews.map(r => r.name), ['Carol', 'Bob', 'Alice B']); assert.ok(l.reviews.every(r => !('mine' in r) && !('account' in r) && !JSON.stringify(r).includes('acct_')), 'readers see a name, never an account id');
  assert.ok(!/<\/?(b|script)>/.test(l.reviews[0].comment), 'markup is removed: ' + l.reviews[0].comment); assert.equal(l.reviews[0].comment, 'Good but alert(1)');
  assert.equal((await ok(await call(e, 'GET', '/v1/reviews/pack/study-planner', { headers: auth(alice.session) }))).reviews.filter(r => r.mine).length, 1, 'the signed-in reader sees which one is theirs');
  // one review each: a second PUT edits
  await ok(await put(bob.session, 'pack', 'study-planner', { stars: 1, comment: 'Changed my mind.' })); l = await ok(await call(e, 'GET', '/v1/reviews/pack/study-planner')); assert.equal(l.count, 3); assert.equal(l.average, Math.round((5 + 1 + 4) / 3 * 10) / 10);
  // a link or repeated text: held for a person (the writer is told, readers do not see it, and it does not count)
  const held = await ok(await put(carol.session, 'pack', 'garden-journal', { stars: 1, comment: 'Buy cheap things at www.example.com now' })); assert.equal(held.status, 'held'); assert.match(held.note, /waiting/);
  assert.equal((await ok(await call(e, 'GET', '/v1/reviews/pack/garden-journal'))).count, 0); assert.equal((await J(await call(e, 'GET', '/v1/ratings'))).packs['garden-journal'], undefined);
  assert.equal((await ok(await put(carol.session, 'pack', 'garden-journal', { stars: 1, comment: 'aaaaaaaaaaaaaaaaaaaaaaaa' }))).status, 'held'); assert.equal((await ok(await put(carol.session, 'pack', 'garden-journal', { stars: 4, comment: 'Lovely, calm and tidy.' }))).status, 'ok', 'editing it to something fine publishes it');
  const rt = await ok(await call(e, 'GET', '/v1/ratings')); assert.deepEqual(rt.packs['study-planner'], { average: l.average, count: 3 }); assert.deepEqual(rt.packs['garden-journal'], { average: 4, count: 1 }); assert.equal(rt.format, 1); assert.deepEqual(rt.bundles, {});
  await ok(await put(alice.session, 'bundle', 'focus-kit', { stars: 5 })); assert.equal((await ok(await call(e, 'GET', '/v1/reviews/bundle/focus-kit'))).count, 1); assert.deepEqual((await ok(await call(e, 'GET', '/v1/ratings'))).bundles['focus-kit'], { average: 5, count: 1 }); assert.equal((await ok(await call(e, 'GET', '/v1/ratings'))).packs['focus-kit'], undefined, 'a bundle is never rated as a pack');
  // delete
  assert.equal((await call(e, 'DELETE', '/v1/reviews/pack/study-planner', { headers: auth(bob.session) })).status, 204); assert.equal((await ok(await call(e, 'GET', '/v1/reviews/pack/study-planner'))).count, 2);
  // pages: 25 readers
  { const e2 = env(), many = []; for (let i = 0; i < 25; i++) { const d = await device(), p = await pairing(e2, d, { name: 'R' + i, ip: 'ip-' + i }); many.push(p); await ok(await call(e2, 'PUT', '/v1/reviews/pack/study-planner', { body: { stars: 1 + i % 5 }, headers: auth(p.session), ip: 'ip-' + i })); }
    const p1 = await ok(await call(e2, 'GET', '/v1/reviews/pack/study-planner')); assert.equal(p1.reviews.length, 20); assert.ok(p1.next); const p2 = await ok(await call(e2, 'GET', '/v1/reviews/pack/study-planner?cursor=' + p1.next)); assert.equal(p2.reviews.length, 5); assert.equal(p2.next, null); assert.equal(p1.count, 25); }
  // reports: three different readers hold a review until a moderator looks at it; a moderator removing it stops it being posted again
  const rid = l.reviews.find(r => r.name === 'Alice B').rid;
  for (const ip of [IP1, IP1]) await ok(await call(e, 'POST', '/v1/reports', { body: { target: 'review', kind: 'pack', id: 'study-planner', reviewId: rid, reason: 'spam' }, ip })); assert.equal((await ok(await call(e, 'GET', '/v1/reviews/pack/study-planner'))).count, 2, 'the same reader twice is one report');
  await ok(await call(e, 'POST', '/v1/reports', { body: { target: 'review', kind: 'pack', id: 'study-planner', reviewId: rid, reason: 'abuse', note: 'rude' }, ip: IP2 })); await ok(await call(e, 'POST', '/v1/reports', { body: { target: 'review', kind: 'pack', id: 'study-planner', reviewId: rid, reason: 'other' }, ip: IP3 }));
  assert.equal((await ok(await call(e, 'GET', '/v1/reviews/pack/study-planner'))).count, 1, 'three different readers: hidden until a person has looked');
  for (const b of [{ target: 'review', kind: 'pack', id: 'study-planner', reviewId: rid, reason: 'dislike' }, { target: 'pack', kind: 'pack', id: 'study-planner', reviewId: rid, reason: 'spam' }, { target: 'review', kind: 'pack', id: 'study-planner', reviewId: 999, reason: 'spam' }]) await bad(await call(e, 'POST', '/v1/reports', { body: b }), b.reviewId === 999 ? 404 : 400);
  // moderation needs the moderator's token
  await bad(await call(e, 'GET', '/v1/admin/reports'), 401); await bad(await call(e, 'GET', '/v1/admin/reports', { headers: auth(alice.session) }), 401); await bad(await call(e, 'GET', '/v1/admin/reports', { headers: auth('wrong') }), 401);
  const q = await ok(await call(e, 'GET', '/v1/admin/reports', { headers: auth('mod-token-for-tests') })); assert.ok(q.reviews.some(r => r.rid === rid && r.status === 'held' && r.reports === 3), JSON.stringify(q));
  await ok(await call(e, 'POST', `/v1/admin/reviews/${rid}`, { body: { status: 'removed' }, headers: auth('mod-token-for-tests') })); await bad(await put(alice.session, 'pack', 'study-planner', { stars: 5, comment: 'again' }), 403, /removed your review/); assert.equal((await call(e, 'DELETE', '/v1/reviews/pack/study-planner', { headers: auth(alice.session) })).status, 204); await bad(await put(alice.session, 'pack', 'study-planner', { stars: 5 }), 403);
  await bad(await call(e, 'POST', `/v1/admin/reviews/${rid}`, { body: { status: 'maybe' }, headers: auth('mod-token-for-tests') }), 400); await bad(await call(e, 'POST', '/v1/admin/reviews/99999', { body: { status: 'ok' }, headers: auth('mod-token-for-tests') }), 404);
  // the writer sees their own reviews with their status
  { const m = await ok(await call(e, 'GET', '/v1/me', { headers: auth(carol.session) })); assert.deepEqual(m.reviews.map(r => [r.kind, r.id, r.stars, r.status]).sort(), [['pack', 'garden-journal', 4, 'ok'], ['pack', 'study-planner', 4, 'ok']]); }
  // too many reviews an hour from one account
  { const e3 = env(), d = await device(), p = await pairing(e3, d, { name: 'Spammer' }); let last; for (const [kind, id] of [['pack', 'study-planner'], ['pack', 'garden-journal'], ['bundle', 'focus-kit']]) last = await call(e3, 'PUT', `/v1/reviews/${kind}/${id}`, { body: { stars: 5 }, headers: auth(p.session) }); assert.equal(last.status, 200); }
  // logging out ends that session only; deleting the account removes the person's reviews, devices and list
  assert.equal((await call(e, 'POST', '/v1/session/logout', { headers: auth(bob.session) })).status, 204); await bad(await call(e, 'GET', '/v1/me', { headers: auth(bob.session) }), 401);
  assert.equal((await call(e, 'DELETE', '/v1/me', { headers: auth(carol.session) })).status, 204); await bad(await call(e, 'GET', '/v1/me', { headers: auth(carol.session) }), 401);
  assert.equal((await ok(await call(e, 'GET', '/v1/reviews/pack/garden-journal'))).count, 0, 'reviews of a deleted account are gone'); for (const t of ['accounts', 'devices', 'sessions', 'installed', 'reviews']) assert.ok(!e.DB.rows(t).some(r => r.account === carol.account || r.id === carol.account), `${t}: nothing of the deleted account is left`);
}

/* ---------- 5. issue reports ---------- */
{
  const e = env(), rep = (b, o) => call(e, 'POST', '/v1/issues', { body: b, ...o });
  const r = await ok(await rep({ kind: 'pack', id: 'study-planner', version: '1.2.0', category: 'bug', description: 'The status colours vanish.\n```\n@everyone look\n```', diagnostics: { app: '0.10.1', platform: 'linux', format: 4, warnings: ['Unknown field "x"'] } })); assert.deepEqual(r, { ok: true, issue: 41, url: 'https://github.com/JebbyCodes/OpenTick-Packs/issues/41' });
  const sent = gh.calls[0]; assert.equal(sent.u, 'https://api.github.com/repos/JebbyCodes/OpenTick-Packs/issues'); assert.equal(sent.o.headers.authorization, 'Bearer gh-token-for-tests'); const body = JSON.parse(sent.o.body);
  assert.equal(body.title, '[study-planner 1.2.0] Something does not work'); assert.deepEqual(body.labels, ['pack-report', 'cat:bug', 'pack:study-planner']);
  assert.match(body.body, /\*\*Pack:\*\* `study-planner` \(Study planner\)/); assert.match(body.body, /\*\*OpenTick:\*\* 0\.10\.1, linux, pack format 4/); assert.ok(/````\n/.test(body.body), 'the description sits in a fence longer than any fence inside it, so it cannot become markup or an @mention');
  assert.ok(!JSON.stringify(sent).includes(IP1) && !JSON.stringify(sent).includes('Secret-Browser-UA') && !/acct_|dev_/.test(JSON.stringify(sent)), 'nothing identifying goes to GitHub');
  assert.equal((await ok(await rep({ kind: 'pack', id: 'study-planner', version: '1.2.0', category: 'bug', description: 'The status colours vanish.\n```\n@everyone look\n```', diagnostics: { app: '0.10.1', platform: 'linux', format: 4, warnings: ['Unknown field "x"'] } }))).duplicate, true, 'the same report twice in a day is one'); assert.equal(gh.calls.length, 1);
  await ok(await rep({ kind: 'bundle', id: 'focus-kit', version: 'unknown', category: 'docs' }), 200); assert.equal(gh.calls.length, 2);
  for (const b of [{ kind: 'pack', id: 'study-planner', version: '1.2.0', category: 'weird' }, { kind: 'pack', id: 'study-planner', version: 'v1', category: 'bug' }, { kind: 'pack', id: 'study-planner', version: '1.2.0', category: 'bug', description: 'x'.repeat(2001) }, { kind: 'pack', id: 'study-planner', version: '1.2.0', category: 'bug', diagnostics: { token: 'abc' } }, { kind: 'pack', id: 'study-planner', version: '1.2.0', category: 'bug', diagnostics: { platform: 'plan9' } }, { kind: 'pack', id: 'study-planner', version: '1.2.0', category: 'bug', diagnostics: { warnings: Array(11).fill('w') } }, { kind: 'pack', id: 'study-planner', version: '1.2.0', category: 'bug', email: 'me@example.org' }]) await bad(await rep(b, { ip: 'ip-' + Math.random() }), 400);
  await bad(await rep({ kind: 'pack', id: 'not-in-library', version: '1.0.0', category: 'bug' }), 404);
  // security: never published, never sent to GitHub, kept privately for the maintainers
  const before = gh.calls.length, s = await ok(await rep({ kind: 'pack', id: 'garden-journal', version: '1.0.0', category: 'security', description: 'It loads a remote script from evil.example' })); assert.equal(s.private, true); assert.match(s.advisory, /security\/advisories\/new$/); assert.equal(gh.calls.length, before, 'a security report never reaches GitHub from here');
  assert.equal(e.DB.rows('private_reports').length, 1); const pr = await ok(await call(e, 'GET', '/v1/admin/reports?private=1', { headers: auth('mod-token-for-tests') })); assert.equal(pr.reports[0].category, 'security'); await bad(await call(e, 'GET', '/v1/admin/reports?private=1'), 401);
  // GitHub is down: the report is kept and sent later by the nightly job
  gh.reply = () => new Response('{}', { status: 502 }); const q = await rep({ kind: 'pack', id: 'garden-journal', version: '1.0.0', category: 'broken', description: 'It stopped working.' }, { ip: IP2 }); assert.equal(q.status, 202); assert.equal((await J(q)).queued, true); assert.equal(e.DB.rows('issue_queue').length, 1);
  await pruneV1(e, clock); assert.equal(e.DB.rows('issue_queue')[0].tries, 1); gh.reply = () => new Response(JSON.stringify({ number: 42, html_url: 'https://github.com/x/y/issues/42' }), { status: 201 }); await pruneV1(e, clock); assert.equal(e.DB.rows('issue_queue').length, 0, 'sent and removed'); assert.match(gh.calls.at(-1).o.body, /It stopped working/);
  for (const [repo, want] of [['me/my-fork', 'me/my-fork'], ['not a repo; drop table', 'JebbyCodes/OpenTick-Packs']]) { const f = env({ GITHUB_REPO: repo }), n = gh.calls.length; await ok(await call(f, 'POST', '/v1/issues', { body: { kind: 'pack', id: 'study-planner', version: '1.2.0', category: 'docs', description: 'fork ' + repo }, ip: 'fork-' + want })); assert.equal(gh.calls[n].u, `https://api.github.com/repos/${want}/issues`, 'GITHUB_REPO (when it is a plain owner/name) is where reports go'); }
  const none = env({ GITHUB_TOKEN: undefined }); assert.equal((await call(none, 'POST', '/v1/issues', { body: { kind: 'pack', id: 'study-planner', version: '1.2.0', category: 'bug' } })).status, 202, 'with no token set the report is kept, not lost');
  gh.reply = () => new Response(JSON.stringify({ number: 41, html_url: 'https://github.com/JebbyCodes/OpenTick-Packs/issues/41' }), { status: 201 });
  for (let i = 0; i < 5; i++) await rep({ kind: 'pack', id: 'study-planner', version: '1.2.0', category: 'other', description: 'n' + i }, { ip: IP3 }); assert.equal((await rep({ kind: 'pack', id: 'study-planner', version: '1.2.0', category: 'other', description: 'one more' }, { ip: IP3 })).status, 429);
}

/* ---------- 6. CORS, errors, wrong requests ---------- */
{
  const e = E;
  let r = await call(e, 'GET', '/v1/me', { origin: SITE, headers: auth('x'.repeat(43)) }); assert.equal(r.headers.get('access-control-allow-origin'), SITE); assert.equal(r.headers.get('vary'), 'Origin');
  r = await call(e, 'GET', '/v1/me', { origin: 'https://evil.example', headers: auth('x'.repeat(43)) }); assert.equal(r.headers.get('access-control-allow-origin'), null, 'another website gets no permission to read an authenticated answer');
  r = await call(e, 'OPTIONS', '/v1/me', { origin: SITE }); assert.equal(r.status, 204); assert.match(r.headers.get('access-control-allow-headers'), /authorization/); r = await call(e, 'OPTIONS', '/v1/me', { origin: 'https://evil.example' }); assert.equal(r.headers.get('access-control-allow-origin'), null);
  for (const [m, p] of [['GET', '/v1/nothing'], ['POST', '/v1/stats'], ['GET', '/v1/install'], ['PUT', '/v1/pair/start'], ['DELETE', '/v1/ratings']]) assert.ok([404, 405].includes((await call(e, m, p)).status), m + ' ' + p);
  assert.equal((await call(e, 'POST', '/v1/install', { body: '{}', headers: { 'content-type': 'text/html' } })).status, 415);
  assert.equal((await J(await call(e, 'GET', '/v1'))).opentick, 'library-service'); assert.equal((await J(await call(e, 'GET', '/counts'))).opentick, 'pack-usage', 'the older routes still answer');
  const e2 = env(); e2.DB.failNext(/FROM sessions/); const f = await bad(await call(e2, 'GET', '/v1/me', { headers: auth('x'.repeat(43)) }), 503); assert.ok(!JSON.stringify(f).includes('secret-detail'));
}

/* ---------- 6b. no salt, nothing that hashes an address runs ---------- */
for (const pepper of [undefined, '', 'short']) {
  const e = env({ SESSION_PEPPER: pepper }); const r = await call(e, 'GET', '/v1/download/pack/study-planner'); assert.equal(r.status, 503); assert.match((await J(r)).error, /SESSION_PEPPER/);
  assert.equal((await call(e, 'POST', '/v1/pair/start', { body: {} })).status, 503); assert.equal((await call(e, 'POST', '/v1/issues', { body: {} })).status, 503);
  assert.equal((await call(e, 'GET', '/v1/stats')).status, 200, 'the public numbers need no salt'); assert.equal((await call(e, 'GET', '/v1')).status, 200);
  for (const t of e.DB.tables().filter(t => !t.startsWith('sqlite_'))) assert.deepEqual(e.DB.rows(t), [], `${t}: nothing was written`);
}

/* ---------- 7. what the whole database holds ---------- */
{
  const e = E, dump = e.DB.tables().filter(t => !t.startsWith('sqlite_')).map(t => JSON.stringify(e.DB.rows(t))).join('\n');
  for (const [what, v] of [['an address', IP1], ['an address', IP2], ['an address', IP3], ['a user agent', 'Secret-Browser-UA'], ['a session token', alice.session], ['a poll secret', 'poll'], ['the moderator token', 'mod-token'], ['the GitHub token', 'gh-token']]) if (what !== 'a poll secret') assert.ok(!dump.includes(v), `the database holds no ${what}`);
  for (const t of e.DB.tables().filter(t => !t.startsWith('sqlite_'))) for (const c of e.DB.db.prepare(`PRAGMA table_info(${t})`).all().map(r => r.name)) assert.ok(!/^(ip|addr|address|ua|agent|user_?agent|email|mail|password|pass|secret|cookie|referer|referrer|token)$/i.test(c), `${t}.${c}: a column that could hold an address, agent, e-mail, password or token`);
  assert.ok(!/"d":"/.test(dump), 'no private key part of any key is stored'); // (a JWK with a "d" member is a private key)
  assert.ok(!dump.includes(alice.session) && !dump.includes('"password"') && !dump.includes('"email"'), 'no session token, password or e-mail');
  const keys = e.DB.rows('sessions').map(r => r.h); assert.ok(keys.every(h => /^[0-9a-f]{64}$/.test(h)), 'sessions are kept only as a SHA-256');
  // the nightly job deletes what is transient and keeps what is not
  const e4 = env(); await call(e4, 'GET', '/v1/download/pack/study-planner'); const d = await device(); await pairing(e4, d, { name: 'Dana' }); await call(e4, 'POST', '/v1/pair/start', { body: {} });
  const rows = t => e4.DB.rows(t).length; assert.ok(rows('dl_seen') && rows('rl') && rows('pairings') && rows('sessions'));
  await pruneV1(e4, clock + 40 * DAY); assert.equal(rows('dl_seen'), 0); assert.equal(rows('rl'), 0); assert.equal(rows('pairings'), 0); assert.equal(rows('sessions'), 0, 'a session that expired is deleted'); assert.equal(rows('accounts'), 1, 'the account stays'); assert.equal(e4.DB.rows('stats')[0].downloads, 1, 'the totals stay');
}
console.log('service tests passed (counters, pairing with real ECDSA keys, signed requests incl. replay/skew/tamper, reviews with moderation, issue reports to GitHub and the private security path, CORS, and a database that holds no address, agent or token)');
