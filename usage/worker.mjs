/* The OpenTick pack usage service: a Cloudflare Worker with a D1 database. It does two things.
     POST /use     { "pack": "<pack id>", "token": "<32 hex characters>" }   OpenTick says "this pack was really used", once per pack per device, and only when its
                   person has turned usage counts on. Nothing else is accepted: another field, a bigger body or a pack that is not in the published index is refused.
     GET  /counts  { "opentick": "pack-usage", "format": 1, "updated": "...", "counts": { "<pack id>": <times used>, ... } }   what the website shows.
   What it keeps is in schema.sql, and is exactly: a total per pack, and a hash of "<pack>:<token>" for each counted device so a repeat is not counted twice (deleted
   after PRUNE_DAYS). It does not read, log or store the visitor's IP address (Cloudflare's own rate limiter uses it to say "too many", and keeps nothing of ours), a cookie, a
   user agent or anything from the request except the two fields above. No secret or database credential is in OpenTick or in the website: the database is only reachable from here.
   Answers: 204 counted (or already counted: the two look the same), 400 not a count, 404 not a pack in the library, 405/413/415 wrong kind of request,
   429 too many (try later: OpenTick does), 503 trouble here or reaching the index (try later). Only 400/404/413/422 make OpenTick give up on a count.
   A count can only ever be LOST, never doubled, when something fails half way (the row that says "counted" is written before the total goes up). */

import { handleV1, pruneV1, resetV1 } from './v1.mjs';

const PACK = /^[a-z0-9]+(?:-[a-z0-9]+)*$/, TOKEN = /^[0-9a-f]{32}$/;
const MAX_BODY = 512, INDEX_TTL = 10 * 60 * 1000, INDEX_STALE = 24 * 3600 * 1000, HOUR = 3600 * 1000;
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400' };
const json = (status, body, extra = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', ...CORS, ...extra } });
const none = (status, extra = {}) => new Response(null, { status, headers: { ...CORS, ...extra } });

// the packs the library publishes (their ids), kept for a few minutes; a copy up to a day old is used if the library cannot be reached
let KNOWN = { at: 0, ids: null };
export function resetState() { KNOWN = { at: 0, ids: null }; resetV1(); }
async function knownPacks(env, now) {
  if (KNOWN.ids && now - KNOWN.at < INDEX_TTL) return KNOWN.ids;
  try {
    const r = await fetch(env.INDEX_URL, { headers: { accept: 'application/json' } });
    if (!r.ok) throw new Error('index ' + r.status);
    const j = await r.json();
    if (!j || j.opentick !== 'pack-index' || !Array.isArray(j.packs)) throw new Error('not an index');
    const ids = new Set(j.packs.map(p => p && p.id).filter(id => typeof id === 'string' && id.length <= 40 && PACK.test(id)));
    KNOWN = { at: now, ids }; return ids;
  } catch (e) {
    return KNOWN.ids && now - KNOWN.at < INDEX_STALE ? KNOWN.ids : null;
  }
}

// the body, read at most MAX_BODY bytes (a bigger one is refused without reading the rest)
async function readBody(request) {
  const len = Number(request.headers.get('content-length'));
  if (Number.isFinite(len) && len > MAX_BODY) return null;
  if (!request.body) return '';
  const rd = request.body.getReader(), parts = []; let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; n += value.length; if (n > MAX_BODY) { try { await rd.cancel(); } catch (e) { /* gone */ } return null; } parts.push(value); }
  const all = new Uint8Array(n); let o = 0; for (const p of parts) { all.set(p, o); o += p.length; }
  return new TextDecoder().decode(all);
}
// { pack, token } and nothing more; returns the two values or an error word
export function parseUse(text) {
  let j; try { j = JSON.parse(text); } catch (e) { return { error: 'not json' }; }
  if (!j || typeof j !== 'object' || Array.isArray(j)) return { error: 'not an object' };
  const keys = Object.keys(j).sort(); if (keys.length !== 2 || keys[0] !== 'pack' || keys[1] !== 'token') return { error: 'only pack and token are accepted' };
  if (typeof j.pack !== 'string' || j.pack.length > 40 || !PACK.test(j.pack)) return { error: 'bad pack' };
  if (typeof j.token !== 'string' || !TOKEN.test(j.token)) return { error: 'bad token' };
  return { pack: j.pack, token: j.token };
}
export async function hashUse(pack, token) {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(pack + ':' + token)))].map(b => b.toString(16).padStart(2, '0')).join('');
}

async function use(request, env, now) {
  const ct = (request.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (ct !== 'application/json' && ct !== 'text/plain') return json(415, { error: 'send application/json' });
  // too many from one address: asked first, before anything is read or written. (Cloudflare's limiter; if it is not set up there is only the hourly cap below.)
  if (env.USE_LIMITER && typeof env.USE_LIMITER.limit === 'function') {
    let ok = true; try { ok = (await env.USE_LIMITER.limit({ key: request.headers.get('cf-connecting-ip') || 'unknown' })).success !== false; } catch (e) { ok = true; }
    if (!ok) return json(429, { error: 'too many requests' }, { 'retry-after': '60' });
  }
  const text = await readBody(request); if (text == null) return json(413, { error: 'too large' });
  const u = parseUse(text); if (u.error) return json(400, { error: u.error });
  const known = await knownPacks(env, now); if (!known) return json(503, { error: 'the library index cannot be reached; try again later' }, { 'retry-after': '300' });
  if (!known.has(u.pack)) return json(404, { error: 'not a pack in the library' });
  const hr = Math.floor(now / HOUR), cap = Math.max(1, Math.floor(Number(env.MAX_PER_PACK_HOUR)) || 200), h = await hashUse(u.pack, u.token);
  try {
    const recent = await env.DB.prepare('SELECT COUNT(*) AS n FROM (SELECT 1 FROM seen WHERE pack = ?1 AND hr = ?2 LIMIT ?3)').bind(u.pack, hr, cap).first();
    if (recent && Number(recent.n) >= cap) return json(429, { error: 'this pack has reached its hourly limit; try again later' }, { 'retry-after': '3600' });
    const ins = await env.DB.prepare('INSERT OR IGNORE INTO seen (pack, h, hr) VALUES (?1, ?2, ?3)').bind(u.pack, h, hr).run();
    if (ins && ins.meta && Number(ins.meta.changes) === 1) await env.DB.prepare('INSERT INTO counts (pack, n) VALUES (?1, 1) ON CONFLICT(pack) DO UPDATE SET n = n + 1').bind(u.pack).run();
  } catch (e) { return json(503, { error: 'try again later' }, { 'retry-after': '300' }); }
  return none(204);
}

async function counts(request, env, ctx, now) {
  const cache = typeof caches !== 'undefined' && caches.default ? caches.default : null, key = cache ? new Request(new URL('/counts', request.url).href) : null;
  if (cache) { try { const hit = await cache.match(key); if (hit) return new Response(hit.body, { status: hit.status, headers: { ...Object.fromEntries(hit.headers), ...CORS } }); } catch (e) { /* no cache */ } }
  let rows;
  try { rows = (await env.DB.prepare('SELECT pack, n FROM counts WHERE n > 0 ORDER BY pack LIMIT 5000').all()).results || []; } catch (e) { return json(503, { error: 'try again later' }, { 'retry-after': '60' }); }
  const out = {}; for (const r of rows) if (PACK.test(r.pack)) out[r.pack] = Number(r.n);
  const res = json(200, { opentick: 'pack-usage', format: 1, updated: new Date(now).toISOString(), counts: out }, { 'cache-control': 'public, max-age=60, s-maxage=300' });
  if (cache && ctx && ctx.waitUntil) ctx.waitUntil(cache.put(key, res.clone()).catch(() => {}));
  return res;
}

export async function prune(env, now = Date.now()) {
  const days = Math.max(7, Math.floor(Number(env.PRUNE_DAYS)) || 60);
  await env.DB.prepare('DELETE FROM seen WHERE hr < ?1').bind(Math.floor(now / HOUR) - days * 24).run();
}

export async function handle(request, env, ctx, now = Date.now()) {
  const v1 = await handleV1(request, env, ctx, now); if (v1) return v1; // /v1/*: counters, sign-in, ratings, issue reports (v1.mjs)
  const url = new URL(request.url), path = url.pathname.replace(/\/+$/, '') || '/';
  if (request.method === 'OPTIONS') return none(204);
  if (path === '/use') return request.method === 'POST' ? use(request, env, now) : json(405, { error: 'POST only' }, { allow: 'POST, OPTIONS' });
  if (path === '/counts') return request.method === 'GET' || request.method === 'HEAD' ? counts(request, env, ctx, now) : json(405, { error: 'GET only' }, { allow: 'GET, HEAD, OPTIONS' });
  if (path === '/') return json(200, { opentick: 'pack-usage', format: 1, about: 'The OpenTick pack library usage service. GET /counts shows the totals.' });
  return json(404, { error: 'not found' });
}

export default {
  fetch: (request, env, ctx) => handle(request, env, ctx),
  scheduled: (event, env, ctx) => { ctx.waitUntil(Promise.all([prune(env), pruneV1(env)])); },
};
