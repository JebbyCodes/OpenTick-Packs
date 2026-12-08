/* The OpenTick library service, version 1 (`/v1/*`): the part of the Worker that the website and OpenTick 0.10.1 talk to. See ../docs/service.md for the contract in plain words.

     counters    GET /v1/download/{kind}/{id} (counts, then 302 to the file)   POST /v1/install   GET /v1/stats
     sign-in     POST /v1/pair/start, /v1/pair/complete   GET /v1/pair/status   POST /v1/session/logout   GET|PATCH|DELETE /v1/me   DELETE /v1/devices/{id}
                 PUT|DELETE /v1/me/installed (signed by the device)   DELETE /v1/device/self (signed by the device)
     ratings     PUT|DELETE|GET /v1/reviews/{kind}/{id}   GET /v1/ratings   POST /v1/reports
     issues      POST /v1/issues   (GitHub Issues are made HERE, with a token only this Worker has; a security report is never published)
     moderation  GET /v1/admin/reports   POST /v1/admin/reviews/{rid}   (Bearer MOD_TOKEN)

   What it never does: store an IP address, a user agent or a page view; accept a password, a sync login or anything the person wrote in OpenTick. The address is used for one
   thing, a salted hash (the salt changes daily) that limits how fast one visitor may act, and that hash is deleted after two days.
   Secrets live only in the Worker's environment: GITHUB_TOKEN (create issues), MOD_TOKEN (moderation), SESSION_PEPPER (salt for the hashes). None is in the site or the app. */

const PACK = /^[a-z0-9]+(?:-[a-z0-9]+)*$/, TOKEN = /^[0-9a-f]{32}$/, VERSION = /^\d{1,4}(?:\.\d{1,4}){1,3}(?:[-+][0-9A-Za-z.-]{1,20})?$/;
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ', CODE = /^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/;
const MIN = 60e3, HOUR = 3600e3, DAY = 24 * HOUR, SESSION_TTL = 30 * DAY, PAIR_TTL = 10 * MIN, SKEW = 300e3, NONCE_TTL = 10 * MIN;
const MAX_BODY = 8192, INDEX_TTL = 10 * MIN, INDEX_STALE = DAY;
const CATEGORIES = { bug: 'Something does not work', broken: 'The pack is broken', docs: 'Wrong or unclear description', compat: 'Does not work with my version or device', security: 'Security problem', harmful: 'Harmful or unsuitable content', other: 'Something else' };
const REASONS = new Set(['spam', 'abuse', 'malicious', 'other']), PLATFORMS = new Set(['windows', 'macos', 'linux', 'android', 'ios', 'web']);
const DEFAULT_REPO = 'JebbyCodes/OpenTick-Packs', repoOf = env => (/^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/.test(String(env.GITHUB_REPO || '')) ? String(env.GITHUB_REPO) : DEFAULT_REPO); // the repository that gets issue reports (a fork sets GITHUB_REPO)

const enc = new TextEncoder();
const b64u = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => { s = String(s).replace(/-/g, '+').replace(/_/g, '/'); return Uint8Array.from(atob(s + '='.repeat((4 - s.length % 4) % 4)), c => c.charCodeAt(0)); };
const sha = async d => new Uint8Array(await crypto.subtle.digest('SHA-256', typeof d === 'string' ? enc.encode(d) : d));
const hex = b => [...b].map(x => x.toString(16).padStart(2, '0')).join('');
const rand = n => crypto.getRandomValues(new Uint8Array(n));
const randWord = n => [...rand(n)].map(b => ALPHABET[b % 32]).join('');
const same = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };

/* ---------- answers ---------- */
const PUBLIC = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, HEAD, OPTIONS', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400' };
function corsFor(request, env, pub) {
  if (pub) return PUBLIC;
  const origin = request.headers.get('origin'); if (!origin) return {};
  const ok = String(env.SITE_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
  return ok.includes(origin) ? { 'access-control-allow-origin': origin, vary: 'Origin', 'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS', 'access-control-allow-headers': 'content-type, authorization', 'access-control-max-age': '86400' } : { vary: 'Origin' };
}
const reply = (status, body, h = {}) => new Response(body == null ? null : JSON.stringify(body), { status, headers: { ...(body == null ? {} : { 'content-type': 'application/json; charset=utf-8' }), 'cache-control': 'no-store', ...h } });
class Stop extends Error { constructor(status, msg, extra) { super(msg); this.status = status; this.extra = extra; } }
const stop = (status, msg, extra) => { throw new Stop(status, msg, extra); };

/* ---------- reading a request ---------- */
async function readBytes(request, max = MAX_BODY) {
  const len = Number(request.headers.get('content-length')); if (Number.isFinite(len) && len > max) stop(413, 'too large');
  if (!request.body) return new Uint8Array(0);
  const rd = request.body.getReader(), parts = []; let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; n += value.length; if (n > max) { try { await rd.cancel(); } catch (e) { /* gone */ } stop(413, 'too large'); } parts.push(value); }
  const all = new Uint8Array(n); let o = 0; for (const p of parts) { all.set(p, o); o += p.length; } return all;
}
function parseJson(bytes, allowed) { // an object whose keys are all in `allowed`
  let j; try { j = JSON.parse(new TextDecoder().decode(bytes) || 'null'); } catch (e) { stop(400, 'not json'); }
  if (!j || typeof j !== 'object' || Array.isArray(j)) stop(400, 'send a JSON object');
  for (const k of Object.keys(j)) if (!allowed.includes(k)) stop(400, 'unknown field: ' + String(k).slice(0, 30));
  return j;
}
const needJson = request => { const ct = (request.headers.get('content-type') || '').split(';')[0].trim().toLowerCase(); if (ct !== 'application/json' && ct !== 'text/plain') stop(415, 'send application/json'); };
const text = (v, max, { min = 0, what = 'text' } = {}) => {
  if (v == null) v = ''; if (typeof v !== 'string') stop(400, what + ' must be text');
  v = v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f​-‏‪-‮⁦-⁩﻿]/g, '').replace(/\r\n?/g, '\n').trim();
  if (v.length > max) stop(400, `${what} is too long (at most ${max})`); if (v.length < min) stop(400, `${what} is too short`); return v;
};

/* ---------- the library (what exists), from the published index ---------- */
let LIB = { at: 0, v: null };
export function resetV1() { LIB = { at: 0, v: null }; }
async function library(env, now) {
  if (LIB.v && now - LIB.at < INDEX_TTL) return LIB.v;
  try {
    const r = await fetch(env.INDEX_URL, { headers: { accept: 'application/json' } }); if (!r.ok) throw new Error('index ' + r.status);
    const j = await r.json(); if (!j || j.opentick !== 'pack-index' || !Array.isArray(j.packs)) throw new Error('not an index');
    const v = { pack: new Map(), bundle: new Map() };
    for (const [kind, list] of [['pack', j.packs], ['bundle', j.bundles]]) for (const p of Array.isArray(list) ? list : []) {
      if (!p || typeof p.id !== 'string' || p.id.length > 40 || !PACK.test(p.id)) continue;
      const file = typeof p.file === 'string' && new RegExp(`^${kind}s/${p.id}\\.json$`).test(p.file) ? p.file : `${kind}s/${p.id}.json`;
      v[kind].set(p.id, { version: typeof p.version === 'string' ? p.version : '', file, name: typeof p.name === 'string' ? p.name.slice(0, 80) : p.id });
    }
    LIB = { at: now, v }; return v;
  } catch (e) { if (LIB.v && now - LIB.at < INDEX_STALE) return LIB.v; stop(503, 'the library index cannot be reached; try again later', { 'retry-after': '300' }); }
}
const kindOf = k => (k === 'pack' || k === 'bundle' ? k : stop(404, 'kind must be pack or bundle'));
async function target(env, now, kind, id) { kindOf(kind); if (typeof id !== 'string' || !PACK.test(id)) stop(404, 'not in the library'); const lib = await library(env, now), row = lib[kind].get(id); if (!row) stop(404, 'not in the library'); return row; }

/* ---------- limits: a salted hash of the address, never the address ---------- */
async function visitor(env, request, now, scope) {
  const ip = request.headers.get('cf-connecting-ip') || 'unknown', day = Math.floor(now / DAY);
  return hex(await sha(`${env.SESSION_PEPPER}|${day}|${scope}|${ip}`));
}
async function limit(env, request, now, scope, max, windowMs) {
  const k = await visitor(env, request, now, scope), b = Math.floor(now / windowMs);
  const r = await env.DB.prepare('INSERT INTO rl (k, b, n, at) VALUES (?1, ?2, 1, ?3) ON CONFLICT(k, b) DO UPDATE SET n = n + 1, at = ?3 RETURNING n').bind(k, b, now).first();
  if (r && Number(r.n) > max) stop(429, 'too many requests; try again later', { 'retry-after': String(Math.ceil(windowMs / 1000)) });
}
async function globalCap(env, now, scope, max, windowMs) { // for things anyone may do without signing in: a ceiling for everybody together
  const b = Math.floor(now / windowMs), r = await env.DB.prepare('INSERT INTO rl (k, b, n, at) VALUES (?1, ?2, 1, ?3) ON CONFLICT(k, b) DO UPDATE SET n = n + 1, at = ?3 RETURNING n').bind('all:' + scope, b, now).first();
  if (r && Number(r.n) > max) stop(429, 'the service is busy; try again later', { 'retry-after': '3600' });
}

/* ---------- counters ---------- */
async function download(request, env, now, kind, id) {
  const row = await target(env, now, kind, id), h = await visitor(env, request, now, 'dl:' + kind + ':' + id), day = Math.floor(now / DAY);
  try {
    const ins = await env.DB.prepare('INSERT OR IGNORE INTO dl_seen (kind, id, h, day) VALUES (?1, ?2, ?3, ?4)').bind(kind, id, h, day).run();
    if (ins && ins.meta && Number(ins.meta.changes) === 1) await env.DB.prepare('INSERT INTO stats (kind, id, downloads, installs) VALUES (?1, ?2, 1, 0) ON CONFLICT(kind, id) DO UPDATE SET downloads = downloads + 1').bind(kind, id).run();
  } catch (e) { /* a count may be lost; the file must still be handed over */ }
  const to = new URL(row.file, env.INDEX_URL).href;
  return new Response(null, { status: 302, headers: { location: to, 'cache-control': 'no-store' } });
}
async function install(request, env, now) {
  needJson(request); await limit(env, request, now, 'install', 30, MIN);
  const j = parseJson(await readBytes(request, 512), ['pack', 'version', 'token']);
  if (typeof j.pack !== 'string' || !PACK.test(j.pack) || j.pack.length > 40) stop(400, 'bad pack');
  if (typeof j.version !== 'string' || !VERSION.test(j.version)) stop(400, 'bad version'); if (typeof j.token !== 'string' || !TOKEN.test(j.token)) stop(400, 'bad token');
  await target(env, now, 'pack', j.pack);
  const hr = Math.floor(now / HOUR), cap = Math.max(1, Math.floor(Number(env.MAX_PER_PACK_HOUR)) || 200), h = hex(await sha(`${j.pack}:${j.token}`));
  try {
    const recent = await env.DB.prepare('SELECT COUNT(*) AS n FROM (SELECT 1 FROM inst_seen WHERE pack = ?1 AND hr = ?2 LIMIT ?3)').bind(j.pack, hr, cap).first();
    if (recent && Number(recent.n) >= cap) stop(429, 'this pack has reached its hourly limit; try again later', { 'retry-after': '3600' });
    const ins = await env.DB.prepare('INSERT OR IGNORE INTO inst_seen (pack, h, hr) VALUES (?1, ?2, ?3)').bind(j.pack, h, hr).run();
    if (ins && ins.meta && Number(ins.meta.changes) === 1) await env.DB.prepare('INSERT INTO stats (kind, id, downloads, installs) VALUES (\'pack\', ?1, 0, 1) ON CONFLICT(kind, id) DO UPDATE SET installs = installs + 1').bind(j.pack).run();
  } catch (e) { if (e instanceof Stop) throw e; stop(503, 'try again later', { 'retry-after': '300' }); }
  return reply(204, null);
}
async function stats(env, now) {
  let a, b;
  try { a = (await env.DB.prepare('SELECT kind, id, downloads, installs FROM stats WHERE downloads > 0 OR installs > 0 ORDER BY kind, id LIMIT 5000').all()).results || []; b = (await env.DB.prepare('SELECT pack, n FROM counts WHERE n > 0 ORDER BY pack LIMIT 5000').all()).results || []; }
  catch (e) { stop(503, 'try again later', { 'retry-after': '300' }); }
  const packs = {}, bundles = {};
  for (const r of a) { if (!PACK.test(r.id)) continue; const o = (r.kind === 'bundle' ? bundles : packs); (o[r.id] ||= { downloads: 0, installs: 0, uses: 0 }); o[r.id].downloads = Number(r.downloads); o[r.id].installs = Number(r.installs); }
  for (const r of b) { if (!PACK.test(r.pack)) continue; (packs[r.pack] ||= { downloads: 0, installs: 0, uses: 0 }).uses = Number(r.n); }
  return reply(200, { opentick: 'pack-stats', format: 1, updated: new Date(now).toISOString(), packs, bundles }, { 'cache-control': 'public, max-age=60, s-maxage=300' });
}

/* ---------- accounts: sessions (browser) and devices (OpenTick) ---------- */
async function sessionOf(request, env, now, required = true) {
  const m = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(request.headers.get('authorization') || '');
  if (!m) { if (required) stop(401, 'sign in first'); return null; }
  const h = hex(await sha(m[1])), s = await env.DB.prepare('SELECT account, expires FROM sessions WHERE h = ?1').bind(h).first();
  if (!s || Number(s.expires) < now) { if (required) stop(401, 'sign in again'); return null; }
  if (Number(s.expires) - now < SESSION_TTL - HOUR) await env.DB.prepare('UPDATE sessions SET expires = ?2 WHERE h = ?1').bind(h, now + SESSION_TTL).run(); // sliding: renewed at most once an hour
  return { account: s.account, h };
}
async function newSession(env, now, account) {
  const token = b64u(rand(32)); await env.DB.prepare('INSERT INTO sessions (h, account, created, expires) VALUES (?1, ?2, ?3, ?4)').bind(hex(await sha(token)), account, now, now + SESSION_TTL).run(); return token;
}
async function deviceId(jwk) { const d = await sha(`{"crv":"P-256","kty":"EC","x":"${jwk.x}","y":"${jwk.y}"}`); let bits = '', out = ''; for (const b of d) bits += b.toString(2).padStart(8, '0'); for (let i = 0; out.length < 20; i += 5) out += ALPHABET[parseInt(bits.slice(i, i + 5), 2)]; return 'dev_' + out; }
const cleanJwk = j => (j && typeof j === 'object' && j.kty === 'EC' && j.crv === 'P-256' && typeof j.x === 'string' && typeof j.y === 'string' && /^[A-Za-z0-9_-]{43}$/.test(j.x) && /^[A-Za-z0-9_-]{43}$/.test(j.y) ? { kty: 'EC', crv: 'P-256', x: j.x, y: j.y } : null);
const importKey = jwk => crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
const verify = async (jwk, sig, data) => { try { return await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, await importKey(jwk), sig, enc.encode(data)); } catch (e) { return false; } };
const displayName = (v, fallback) => { const s = text(v, 30, { what: 'the name' }).replace(/\s+/g, ' '); if (!s) return fallback; if (/https?:|www\.|@|<|>/i.test(s)) stop(400, 'a name cannot contain a link, an address or markup'); return s; };

async function pairStart(request, env, now) {
  needJson(request); await limit(env, request, now, 'pair-start', 10, 10 * MIN);
  const j = parseJson(await readBytes(request, 512), ['name']), ses = await sessionOf(request, env, now, false);
  const name = j.name == null ? '' : displayName(j.name, '');
  let code = '', poll = b64u(rand(32));
  for (let i = 0; i < 5; i++) { // a free code
    const raw = randWord(8); code = raw.slice(0, 4) + '-' + raw.slice(4);
    const r = await env.DB.prepare('INSERT OR IGNORE INTO pairings (code, poll_h, account, name, expires) VALUES (?1, ?2, ?3, ?4, ?5)').bind(code, hex(await sha(poll)), ses ? ses.account : null, name, now + PAIR_TTL).run();
    if (r && r.meta && Number(r.meta.changes) === 1) { const site = new URL(request.url).origin; return reply(200, { code, poll, expires: PAIR_TTL / 1000, link: `opentick://library/pair?code=${code}&site=${encodeURIComponent(site)}` }); }
  }
  stop(503, 'try again');
}
async function pairComplete(request, env, now) {
  needJson(request); await limit(env, request, now, 'pair-complete', 10, 10 * MIN);
  const j = parseJson(await readBytes(request, 2048), ['code', 'publicKey', 'label', 'proof']);
  const code = typeof j.code === 'string' ? j.code.toUpperCase() : ''; if (!CODE.test(code)) stop(400, 'bad code');
  const jwk = cleanJwk(j.publicKey); if (!jwk) stop(400, 'bad public key'); if (typeof j.proof !== 'string' || j.proof.length > 200) stop(400, 'bad proof');
  const label = text(j.label, 60, { what: 'the label' }).replace(/\s+/g, ' ');
  const p = await env.DB.prepare('SELECT code, account, name, expires, fails, done FROM pairings WHERE code = ?1').bind(code).first();
  if (!p || Number(p.expires) < now || p.done) stop(404, 'that code is unknown or has expired');
  let sigOk = false; try { sigOk = await verify(jwk, unb64u(j.proof), 'pair:' + code); } catch (e) { sigOk = false; }
  if (!sigOk) { await env.DB.prepare('UPDATE pairings SET fails = fails + 1 WHERE code = ?1').bind(code).run(); if (Number(p.fails) + 1 >= 5) await env.DB.prepare('DELETE FROM pairings WHERE code = ?1').bind(code).run(); stop(400, 'the proof does not match the key'); }
  const dev = await deviceId(jwk); let account = p.account, existing = await env.DB.prepare('SELECT account FROM devices WHERE id = ?1').bind(dev).first();
  if (existing) { if (account && account !== existing.account) stop(409, 'this device is already linked to another library account; unlink it there first'); account = existing.account; }
  else {
    if (!account) { account = 'acct_' + randWord(16); await env.DB.prepare('INSERT INTO accounts (id, name, created) VALUES (?1, ?2, ?3)').bind(account, p.name || 'Reader-' + randWord(4), now).run(); }
    else { const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM devices WHERE account = ?1').bind(account).first(); if (Number(n.n) >= 10) stop(409, 'at most 10 devices can be linked to one account'); }
    await env.DB.prepare('INSERT INTO devices (id, account, jwk, label, created, last) VALUES (?1, ?2, ?3, ?4, ?5, ?5)').bind(dev, account, JSON.stringify(jwk), label, now).run();
  }
  await env.DB.prepare('UPDATE pairings SET done = ?2 WHERE code = ?1').bind(code, account).run();
  return reply(200, { device: dev, account });
}
async function pairStatus(request, env, now) {
  await limit(env, request, now, 'pair-status', 400, 10 * MIN);
  const u = new URL(request.url), code = String(u.searchParams.get('code') || '').toUpperCase(), poll = String(u.searchParams.get('poll') || '');
  if (!CODE.test(code) || !/^[A-Za-z0-9_-]{43}$/.test(poll)) stop(400, 'bad request');
  const p = await env.DB.prepare('SELECT poll_h, expires, done FROM pairings WHERE code = ?1').bind(code).first();
  if (!p || !same(p.poll_h, hex(await sha(poll)))) return reply(200, { status: 'expired' });
  if (Number(p.expires) < now) { await env.DB.prepare('DELETE FROM pairings WHERE code = ?1').bind(code).run(); return reply(200, { status: 'expired' }); }
  if (!p.done) return reply(200, { status: 'pending' });
  const a = await env.DB.prepare('SELECT id, name FROM accounts WHERE id = ?1').bind(p.done).first(); if (!a) return reply(200, { status: 'expired' });
  await env.DB.prepare('DELETE FROM pairings WHERE code = ?1').bind(code).run(); // the session is handed over once
  const token = await newSession(env, now, a.id);
  return reply(200, { status: 'done', session: token, account: a.id, name: a.name, expires: Math.floor((now + SESSION_TTL) / 1000) });
}
async function me(request, env, now) {
  const s = await sessionOf(request, env, now); const a = await env.DB.prepare('SELECT id, name FROM accounts WHERE id = ?1').bind(s.account).first(); if (!a) stop(401, 'sign in again');
  if (request.method === 'DELETE') { await deleteAccount(env, s.account); return reply(204, null); }
  if (request.method === 'PATCH') { needJson(request); const j = parseJson(await readBytes(request, 512), ['name']); const name = displayName(j.name, ''); if (!name) stop(400, 'give a name'); await env.DB.prepare('UPDATE accounts SET name = ?2 WHERE id = ?1').bind(a.id, name).run(); return reply(200, { ok: true, name }); }
  const devices = (await env.DB.prepare('SELECT id, label, created, last FROM devices WHERE account = ?1 ORDER BY created').bind(a.id).all()).results || [];
  const inst = (await env.DB.prepare('SELECT kind, id, version FROM installed WHERE account = ?1 ORDER BY at DESC').bind(a.id).all()).results || [], seen = new Set(), installed = { packs: [], bundles: [] };
  for (const r of inst) { const k = r.kind + ':' + r.id; if (seen.has(k)) continue; seen.add(k); installed[r.kind === 'bundle' ? 'bundles' : 'packs'].push({ id: r.id, version: r.version }); }
  const reviews = (await env.DB.prepare('SELECT kind, pid, stars, comment, edited, status FROM reviews WHERE account = ?1 ORDER BY rid DESC LIMIT 200').bind(a.id).all()).results || [];
  return reply(200, { account: a.id, name: a.name, devices: devices.map(d => ({ id: d.id, label: d.label, created: Number(d.created), last: Number(d.last) })), installed, reviews: reviews.map(r => ({ kind: r.kind, id: r.pid, stars: Number(r.stars), comment: r.comment, at: Number(r.edited), status: r.status })) });
}
async function deleteAccount(env, account) { for (const t of ['installed', 'devices', 'sessions', 'reviews', 'pairings']) await env.DB.prepare(`DELETE FROM ${t} WHERE account = ?1`).bind(account).run(); await env.DB.prepare('DELETE FROM accounts WHERE id = ?1').bind(account).run(); }
async function deviceDelete(request, env, now, id) {
  const s = await sessionOf(request, env, now); const d = await env.DB.prepare('SELECT id FROM devices WHERE id = ?1 AND account = ?2').bind(id, s.account).first(); if (!d) stop(404, 'no such device');
  await env.DB.prepare('DELETE FROM installed WHERE device = ?1').bind(id).run(); await env.DB.prepare('DELETE FROM devices WHERE id = ?1').bind(id).run(); return reply(204, null);
}
async function logout(request, env, now) { const s = await sessionOf(request, env, now); await env.DB.prepare('DELETE FROM sessions WHERE h = ?1').bind(s.h).run(); return reply(204, null); }

/* a request signed by a device: `Authorization: OTDevice <dev>.<unix seconds>.<nonce>.<signature>` */
async function deviceOf(request, env, now, bytes) {
  const m = /^OTDevice (dev_[0-9A-HJKMNP-TV-Z]{20})\.(\d{9,11})\.([A-Za-z0-9_-]{16,64})\.([A-Za-z0-9_-]{80,100})$/.exec(request.headers.get('authorization') || ''); if (!m) stop(401, 'sign the request with the device key');
  const [, dev, ts, nonce, sig] = m; if (Math.abs(now - Number(ts) * 1000) > SKEW) stop(401, 'the clock of this device is too far off');
  const d = await env.DB.prepare('SELECT id, account, jwk FROM devices WHERE id = ?1').bind(dev).first(); if (!d) stop(401, 'this device is not linked');
  const u = new URL(request.url), body = hex(await sha(bytes));
  if (!(await verify(JSON.parse(d.jwk), unb64u(sig), `${request.method}\n${u.pathname}${u.search}\n${ts}\n${nonce}\n${body}`))) stop(401, 'bad signature');
  const nh = hex(await sha(dev + nonce)), ins = await env.DB.prepare('INSERT OR IGNORE INTO nonces (h, at) VALUES (?1, ?2)').bind(nh, now).run();
  if (!(ins && ins.meta && Number(ins.meta.changes) === 1)) stop(401, 'that request was already used');
  await env.DB.prepare('UPDATE devices SET last = ?2 WHERE id = ?1').bind(dev, now).run();
  return { id: dev, account: d.account };
}
async function installedPut(request, env, now) {
  const bytes = await readBytes(request, 40000), d = await deviceOf(request, env, now, bytes);
  if (request.method === 'DELETE') { await env.DB.prepare('DELETE FROM installed WHERE device = ?1').bind(d.id).run(); return reply(204, null); }
  const j = parseJson(bytes, ['packs', 'bundles']), lib = await library(env, now), rows = []; let dropped = 0;
  for (const [kind, key] of [['pack', 'packs'], ['bundle', 'bundles']]) {
    const list = j[key] == null ? [] : j[key]; if (!Array.isArray(list) || list.length > 200) stop(400, key + ' must be a list of at most 200');
    for (const x of list) {
      if (!x || typeof x !== 'object' || Array.isArray(x) || Object.keys(x).some(k => k !== 'id' && k !== 'version')) stop(400, 'each item is { id, version } and nothing else');
      if (typeof x.id !== 'string' || !PACK.test(x.id) || typeof x.version !== 'string' || !VERSION.test(x.version)) stop(400, 'bad id or version');
      if (!lib[kind].has(x.id)) { dropped++; continue; } rows.push([kind, x.id, x.version]);
    }
  }
  await env.DB.prepare('DELETE FROM installed WHERE device = ?1').bind(d.id).run();
  for (const [kind, id, version] of rows) await env.DB.prepare('INSERT OR REPLACE INTO installed (account, device, kind, id, version, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)').bind(d.account, d.id, kind, id, version, now).run();
  return reply(200, { ok: true, kept: rows.length, dropped });
}
async function deviceSelf(request, env, now) { const bytes = await readBytes(request, 64), d = await deviceOf(request, env, now, bytes); await env.DB.prepare('DELETE FROM installed WHERE device = ?1').bind(d.id).run(); await env.DB.prepare('DELETE FROM devices WHERE id = ?1').bind(d.id).run(); return reply(204, null); }

/* ---------- ratings and reviews ---------- */
const URLISH = /(?:https?:\/\/|www\.|\b[a-z0-9-]+\.(?:com|net|org|io|ru|cn|xyz|top|info|biz|co|me|ly|gg)\b)/i;
function judge(comment) { // plain text only: markup is removed; what is suspicious is held back for a person to look at, never silently changed
  const clean = comment.replace(/<[^>]*>/g, ' ').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  const held = URLISH.test(clean) || /(.)\1{14,}/.test(clean) || /\b(\w+)\b(?:\W+\1\b){5,}/i.test(clean);
  return { clean, held };
}
async function reviewPut(request, env, now, kind, id) {
  const s = await sessionOf(request, env, now); await target(env, now, kind, id); needJson(request); await limit(env, request, now, 'review', 30, HOUR);
  const j = parseJson(await readBytes(request, 4096), ['stars', 'comment']); if (!Number.isInteger(j.stars) || j.stars < 1 || j.stars > 5) stop(400, 'stars must be a whole number from 1 to 5');
  const raw = text(j.comment, 1000, { what: 'the comment' }), { clean, held } = judge(raw);
  const recent = await env.DB.prepare('SELECT COUNT(*) AS n FROM reviews WHERE account = ?1 AND edited > ?2').bind(s.account, now - HOUR).first(); if (Number(recent.n) >= 8) stop(429, 'slow down: at most 8 reviews an hour', { 'retry-after': '3600' });
  const old = await env.DB.prepare('SELECT status FROM reviews WHERE kind = ?1 AND pid = ?2 AND account = ?3').bind(kind, id, s.account).first();
  if (old && old.status === 'removed') stop(403, 'a moderator removed your review of this; it cannot be posted again');
  const status = held ? 'held' : 'ok';
  await env.DB.prepare('INSERT INTO reviews (kind, pid, account, stars, comment, status, created, edited) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?7) ON CONFLICT(kind, pid, account) DO UPDATE SET stars = ?4, comment = ?5, status = ?6, edited = ?7').bind(kind, id, s.account, j.stars, clean, status, now).run();
  return reply(200, { ok: true, status, ...(held ? { note: 'Your review looks like it contains a link or repeated text, so it is waiting for a person to look at it. You can edit it.' } : {}) });
}
async function reviewDelete(request, env, now, kind, id) { const s = await sessionOf(request, env, now); kindOf(kind); await env.DB.prepare('DELETE FROM reviews WHERE kind = ?1 AND pid = ?2 AND account = ?3 AND status != \'removed\'').bind(kind, id, s.account).run(); return reply(204, null); }
async function reviewList(request, env, now, kind, id) {
  await target(env, now, kind, id); const ses = await sessionOf(request, env, now, false), cursor = Number(new URL(request.url).searchParams.get('cursor')) || 2 ** 52;
  const sum = await env.DB.prepare('SELECT COUNT(*) AS n, AVG(stars) AS a FROM reviews WHERE kind = ?1 AND pid = ?2 AND status = \'ok\'').bind(kind, id).first();
  const rows = (await env.DB.prepare('SELECT r.rid, r.stars, r.comment, r.edited, r.account, a.name FROM reviews r JOIN accounts a ON a.id = r.account WHERE r.kind = ?1 AND r.pid = ?2 AND r.status = \'ok\' AND r.rid < ?3 ORDER BY r.rid DESC LIMIT 21').bind(kind, id, cursor).all()).results || [];
  const page = rows.slice(0, 20);
  return reply(200, { average: Number(sum.n) ? Math.round(Number(sum.a) * 10) / 10 : null, count: Number(sum.n), reviews: page.map(r => ({ rid: Number(r.rid), stars: Number(r.stars), comment: r.comment, name: r.name, at: Number(r.edited), ...(ses && ses.account === r.account ? { mine: true } : {}) })), next: rows.length > 20 ? Number(page[page.length - 1].rid) : null }, { 'cache-control': ses ? 'private, no-store' : 'public, max-age=30' });
}
async function ratings(env, now) {
  let rows; try { rows = (await env.DB.prepare('SELECT kind, pid, COUNT(*) AS n, AVG(stars) AS a FROM reviews WHERE status = \'ok\' GROUP BY kind, pid ORDER BY pid LIMIT 5000').all()).results || []; } catch (e) { stop(503, 'try again later', { 'retry-after': '300' }); }
  const packs = {}, bundles = {}; for (const r of rows) if (PACK.test(r.pid)) (r.kind === 'bundle' ? bundles : packs)[r.pid] = { average: Math.round(Number(r.a) * 10) / 10, count: Number(r.n) }; // a pack and a bundle may share an id, so they are reported apart
  return reply(200, { opentick: 'pack-ratings', format: 1, updated: new Date(now).toISOString(), packs, bundles }, { 'cache-control': 'public, max-age=60, s-maxage=300' });
}
async function reportReview(request, env, now) {
  needJson(request); await limit(env, request, now, 'report', 10, HOUR); await globalCap(env, now, 'report', 2000, DAY);
  const j = parseJson(await readBytes(request, 2048), ['target', 'kind', 'id', 'reviewId', 'reason', 'note']); if (j.target !== 'review') stop(400, 'only reviews can be reported here');
  await target(env, now, j.kind, j.id); if (!Number.isInteger(j.reviewId) || j.reviewId < 1) stop(400, 'bad review'); if (!REASONS.has(j.reason)) stop(400, 'bad reason');
  const r = await env.DB.prepare('SELECT rid, status FROM reviews WHERE rid = ?1 AND kind = ?2 AND pid = ?3').bind(j.reviewId, j.kind, j.id).first(); if (!r) stop(404, 'no such review');
  const note = text(j.note, 300, { what: 'the note' }), h = await visitor(env, request, now, 'rep:' + j.reviewId);
  await env.DB.prepare('INSERT OR IGNORE INTO reports (rid, h, reason, note, at) VALUES (?1, ?2, ?3, ?4, ?5)').bind(j.reviewId, h, j.reason, note, now).run();
  const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM reports WHERE rid = ?1').bind(j.reviewId).first();
  if (Number(n.n) >= 3 && r.status === 'ok') await env.DB.prepare('UPDATE reviews SET status = \'held\' WHERE rid = ?1').bind(j.reviewId).run(); // three different readers: hidden until a person has looked
  return reply(200, { ok: true });
}

/* ---------- issue reports ---------- */
const fence = s => { const longest = Math.max(2, ...(s.match(/`+/g) || []).map(x => x.length)); const f = '`'.repeat(longest + 1); return `${f}\n${s}\n${f}`; };
async function issue(request, env, now) {
  needJson(request); await limit(env, request, now, 'issue', 5, HOUR); await globalCap(env, now, 'issue', 300, DAY);
  const j = parseJson(await readBytes(request, 6000), ['kind', 'id', 'version', 'category', 'description', 'diagnostics']);
  const row = await target(env, now, j.kind, j.id); if (!Object.hasOwn(CATEGORIES, j.category)) stop(400, 'bad category');
  const published = row.version, version = j.version === 'unknown' ? 'unknown' : (typeof j.version === 'string' && VERSION.test(j.version) ? j.version : stop(400, 'bad version'));
  const description = text(j.description, 2000, { what: 'the description' }); let diag = {};
  if (j.diagnostics != null) {
    const d = j.diagnostics; if (typeof d !== 'object' || Array.isArray(d) || Object.keys(d).some(k => !['app', 'platform', 'format', 'warnings'].includes(k))) stop(400, 'diagnostics holds app, platform, format and warnings');
    if (d.app != null) diag.app = VERSION.test(String(d.app)) ? String(d.app) : stop(400, 'bad app version'); if (d.platform != null) diag.platform = PLATFORMS.has(d.platform) ? d.platform : stop(400, 'bad platform');
    if (d.format != null) diag.format = Number.isInteger(d.format) && d.format >= 1 && d.format <= 9 ? d.format : stop(400, 'bad format');
    if (d.warnings != null) { if (!Array.isArray(d.warnings) || d.warnings.length > 10) stop(400, 'at most 10 warnings'); diag.warnings = d.warnings.map(w => text(w, 120, { what: 'a warning' })); }
  }
  const dup = hex(await sha([j.kind, j.id, j.category, description].join('\u0001')));
  const seen = await env.DB.prepare('SELECT 1 AS x FROM issue_seen WHERE h = ?1 AND at > ?2').bind(dup, now - DAY).first(); if (seen) return reply(200, { ok: true, duplicate: true });
  await env.DB.prepare('INSERT OR REPLACE INTO issue_seen (h, at) VALUES (?1, ?2)').bind(dup, now).run();
  if (j.category === 'security') { // never published
    await env.DB.prepare('INSERT INTO private_reports (kind, pid, version, category, description, diag, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)').bind(j.kind, j.id, version, j.category, description, JSON.stringify(diag), now).run();
    return reply(200, { ok: true, private: true, note: 'This was kept private and will not be shown on GitHub. Please also use GitHub private vulnerability reporting so the maintainers can answer you.', advisory: `https://github.com/${repoOf(env)}/security/advisories/new` });
  }
  const payload = { kind: j.kind, id: j.id, name: row.name, version, published, category: j.category, description, diag };
  const made = await createIssue(env, payload);
  if (made) return reply(200, { ok: true, issue: made.number, url: made.url });
  await env.DB.prepare('INSERT INTO issue_queue (payload, at) VALUES (?1, ?2)').bind(JSON.stringify(payload), now).run();
  return reply(202, { ok: true, queued: true, note: 'GitHub could not be reached; the report is saved and will be sent later.' });
}
function issueBody(p) {
  const d = p.diag || {}, lines = [`**${p.kind === 'bundle' ? 'Bundle' : 'Pack'}:** \`${p.id}\` (${p.name.replace(/[`\r\n]/g, ' ')})`, `**Version reported:** ${p.version}${p.published && p.published !== p.version ? ` (published: ${p.published})` : ''}`, `**Category:** ${CATEGORIES[p.category]}`];
  if (d.app || d.platform || d.format) lines.push(`**OpenTick:** ${[d.app, d.platform, d.format ? 'pack format ' + d.format : ''].filter(Boolean).join(', ')}`);
  lines.push('', p.description ? fence(p.description) : '_No description._');
  if (d.warnings && d.warnings.length) lines.push('', '**OpenTick said:**', fence(d.warnings.join('\n')));
  lines.push('', '_Sent from the library website or OpenTick. The text above is exactly what the reporter wrote; it contains no account or device information._');
  return lines.join('\n');
}
async function createIssue(env, p) {
  if (!env.GITHUB_TOKEN) return null;
  try {
    const r = await fetch(`https://api.github.com/repos/${repoOf(env)}/issues`, { method: 'POST', headers: { authorization: `Bearer ${env.GITHUB_TOKEN}`, accept: 'application/vnd.github+json', 'content-type': 'application/json', 'user-agent': 'opentick-library-service', 'x-github-api-version': '2022-11-28' },
      body: JSON.stringify({ title: `[${p.id} ${p.version}] ${CATEGORIES[p.category]}`, body: issueBody(p), labels: ['pack-report', 'cat:' + p.category, 'pack:' + p.id] }) });
    if (!r.ok) return null; const j = await r.json(); return j && Number.isInteger(j.number) ? { number: j.number, url: String(j.html_url || '') } : null;
  } catch (e) { return null; }
}

/* ---------- moderation (a person with MOD_TOKEN) ---------- */
async function admin(request, env, now, path) {
  const got = (request.headers.get('authorization') || '').replace(/^Bearer /, ''); if (!env.MOD_TOKEN || !got || !same(hex(await sha(got)), hex(await sha(env.MOD_TOKEN)))) stop(401, 'moderators only');
  if (path === '/v1/admin/reports' && request.method === 'GET') {
    const priv = new URL(request.url).searchParams.get('private') === '1';
    if (priv) return reply(200, { reports: ((await env.DB.prepare('SELECT n, kind, pid, version, category, description, diag, at FROM private_reports ORDER BY n DESC LIMIT 200').all()).results || []).map(r => ({ ...r, diag: JSON.parse(r.diag || '{}') })) });
    const held = (await env.DB.prepare('SELECT r.rid, r.kind, r.pid, r.stars, r.comment, r.status, (SELECT COUNT(*) FROM reports x WHERE x.rid = r.rid) AS reports FROM reviews r WHERE r.status = \'held\' OR r.rid IN (SELECT rid FROM reports) ORDER BY r.rid DESC LIMIT 200').all()).results || [];
    return reply(200, { reviews: held });
  }
  const m = /^\/v1\/admin\/reviews\/(\d+)$/.exec(path);
  if (m && request.method === 'POST') { needJson(request); const j = parseJson(await readBytes(request, 256), ['status']); if (!['ok', 'held', 'removed'].includes(j.status)) stop(400, 'status is ok, held or removed'); const r = await env.DB.prepare('UPDATE reviews SET status = ?2 WHERE rid = ?1').bind(Number(m[1]), j.status).run(); if (!(r.meta && Number(r.meta.changes))) stop(404, 'no such review'); return reply(200, { ok: true }); }
  stop(404, 'not found');
}

/* ---------- housekeeping (nightly) ---------- */
export async function pruneV1(env, now = Date.now()) {
  const days = Math.max(7, Math.floor(Number(env.PRUNE_DAYS)) || 60), run = (sql, ...a) => env.DB.prepare(sql).bind(...a).run();
  await run('DELETE FROM dl_seen WHERE day < ?1', Math.floor(now / DAY) - 2);
  await run('DELETE FROM inst_seen WHERE hr < ?1', Math.floor(now / HOUR) - days * 24); await run('DELETE FROM nonces WHERE at < ?1', now - NONCE_TTL * 2);
  await run('DELETE FROM sessions WHERE expires < ?1', now); await run('DELETE FROM pairings WHERE expires < ?1', now - HOUR); await run('DELETE FROM issue_seen WHERE at < ?1', now - 2 * DAY);
  await run('DELETE FROM reports WHERE at < ?1', now - 180 * DAY);
  await run('DELETE FROM rl WHERE at < ?1', now - 2 * DAY);
  const q = (await env.DB.prepare('SELECT n, payload, tries FROM issue_queue ORDER BY n LIMIT 5').all()).results || [];
  for (const row of q) { const made = await createIssue(env, JSON.parse(row.payload)); if (made || Number(row.tries) >= 9) await run('DELETE FROM issue_queue WHERE n = ?1', row.n); else await run('UPDATE issue_queue SET tries = tries + 1 WHERE n = ?1', row.n); }
}

/* ---------- routing ---------- */
export async function handleV1(request, env, ctx, now = Date.now()) {
  const url = new URL(request.url), path = url.pathname.replace(/\/+$/, '') || '/'; if (path !== '/v1' && !path.startsWith('/v1/')) return null;
  const method = request.method, pub = method === 'GET' && (path === '/v1/stats' || path === '/v1/ratings' || path === '/v1' || path.startsWith('/v1/download/'));
  const cors = corsFor(request, env, pub);
  const wrap = r => { for (const [k, v] of Object.entries(cors)) r.headers.set(k, v); return r; };
  if (method === 'OPTIONS') return wrap(new Response(null, { status: 204 }));
  try {
    let m;
    if (path === '/v1') return wrap(reply(200, { opentick: 'library-service', format: 1, about: 'The OpenTick pack library service.' }, { 'cache-control': 'public, max-age=300' }));
    if (path !== '/v1/stats' && path !== '/v1/ratings' && String(env.SESSION_PEPPER || '').length < 16) return wrap(reply(503, { error: 'the service is not set up yet: its SESSION_PEPPER secret is missing or too short' })); // without a salt the hashes that stand in for addresses could be reversed, so nothing that makes one is run
    if ((m = /^\/v1\/download\/(pack|bundle)\/([a-z0-9-]{1,40})$/.exec(path)) && method === 'GET') return wrap(await download(request, env, now, m[1], m[2]));
    if (path === '/v1/install' && method === 'POST') return wrap(await install(request, env, now));
    if (path === '/v1/stats' && method === 'GET') return wrap(await stats(env, now));
    if (path === '/v1/ratings' && method === 'GET') return wrap(await ratings(env, now));
    if (path === '/v1/pair/start' && method === 'POST') return wrap(await pairStart(request, env, now));
    if (path === '/v1/pair/complete' && method === 'POST') return wrap(await pairComplete(request, env, now));
    if (path === '/v1/pair/status' && method === 'GET') return wrap(await pairStatus(request, env, now));
    if (path === '/v1/session/logout' && method === 'POST') return wrap(await logout(request, env, now));
    if (path === '/v1/me' && ['GET', 'PATCH', 'DELETE'].includes(method)) return wrap(await me(request, env, now));
    if (path === '/v1/me/installed' && ['PUT', 'DELETE'].includes(method)) return wrap(await installedPut(request, env, now));
    if (path === '/v1/device/self' && method === 'DELETE') return wrap(await deviceSelf(request, env, now));
    if ((m = /^\/v1\/devices\/(dev_[0-9A-HJKMNP-TV-Z]{20})$/.exec(path)) && method === 'DELETE') return wrap(await deviceDelete(request, env, now, m[1]));
    if ((m = /^\/v1\/reviews\/(pack|bundle)\/([a-z0-9-]{1,40})$/.exec(path))) {
      if (method === 'PUT') return wrap(await reviewPut(request, env, now, m[1], m[2])); if (method === 'DELETE') return wrap(await reviewDelete(request, env, now, m[1], m[2])); if (method === 'GET') return wrap(await reviewList(request, env, now, m[1], m[2]));
    }
    if (path === '/v1/reports' && method === 'POST') return wrap(await reportReview(request, env, now));
    if (path === '/v1/issues' && method === 'POST') return wrap(await issue(request, env, now));
    if (path.startsWith('/v1/admin/')) return wrap(await admin(request, env, now, path));
    return wrap(reply(404, { error: 'not found' }));
  } catch (e) {
    if (e instanceof Stop) return wrap(reply(e.status, { error: e.message }, e.extra || {}));
    return wrap(reply(503, { error: 'try again later' }, { 'retry-after': '300' })); // nothing of the error (it could hold a secret) is sent
  }
}
