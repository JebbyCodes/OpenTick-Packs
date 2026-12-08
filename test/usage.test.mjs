// The usage service (usage/worker.mjs), run against a real SQLite database through a small D1-shaped adapter (node:sqlite), plus the index address it is published by.
// Covers: only { pack, token } is accepted (extra fields, bad ids, bad tokens, big bodies, wrong kinds of request are refused); only packs in the published index count;
// a repeat is not counted twice, a different device is; the hourly cap; the rate limiter; the index being unreachable (stale copy, then 503); half-failed writes can only lose
// a count, never double it; /counts (shape, only real numbers, cache headers, CORS); nothing identifying is stored; nightly pruning keeps the totals; the published address.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handle, parseUse, hashUse, prune, resetState } from '../usage/worker.mjs';
import { usageUrl, usageFromEnv } from '../scripts/lib/usage.mjs';

const SCHEMA = readFileSync(new URL('../usage/schema.sql', import.meta.url), 'utf8');
const IDS = ['study-planner', 'garden-journal', 'calm-themes'];
const INDEX = { opentick: 'pack-index', format: 1, packs: IDS.map(id => ({ id })) };
const NOW = Date.UTC(2026, 10, 25, 10, 0, 0);

// a D1-shaped database over SQLite (prepare / bind / run / first / all), with a way to make the next statement that matches fail
function d1() {
  const db = new DatabaseSync(':memory:'); db.exec(SCHEMA); const log = []; let fail = null;
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    run: async () => { log.push(sql); if (fail && fail.test(sql)) { fail = null; throw new Error('D1 is having a bad day'); } const r = db.prepare(sql).run(...args); return { success: true, meta: { changes: Number(r.changes) } }; },
    first: async () => { log.push(sql); if (fail && fail.test(sql)) { fail = null; throw new Error('D1 is having a bad day'); } const r = db.prepare(sql).get(...args); return r ? { ...r } : null; },
    all: async () => { log.push(sql); if (fail && fail.test(sql)) { fail = null; throw new Error('D1 is having a bad day'); } return { success: true, results: db.prepare(sql).all(...args).map(r => ({ ...r })) }; },
  });
  return { prepare: sql => stmt(sql), db, log, failNext: re => { fail = re; }, rows: t => db.prepare(`SELECT * FROM ${t} ORDER BY 1, 2`).all().map(r => ({ ...r })) };
}
let fetchCalls = 0, indexReply = () => new Response(JSON.stringify(INDEX), { status: 200 });
globalThis.fetch = async () => { fetchCalls++; return indexReply(); };
const env = (o = {}) => ({ DB: d1(), INDEX_URL: 'https://example.test/index.json', MAX_PER_PACK_HOUR: '5', PRUNE_DAYS: '60', ...o });
const tok = n => n.toString(16).padStart(32, '0');
const post = (e, body, o = {}) => handle(new Request('https://usage.test/use', { method: 'POST', headers: { 'content-type': 'application/json', ...(o.headers || {}) }, body: typeof body === 'string' ? body : JSON.stringify(body) }), e, { waitUntil() {} }, o.now || NOW);
const get = (e, path = '/counts', o = {}) => handle(new Request('https://usage.test' + path, { method: o.method || 'GET' }), e, { waitUntil: p => (o.waits || []).push(p) }, o.now || NOW);
const count = (e, id) => (e.DB.rows('counts').find(r => r.pack === id) || { n: 0 }).n;
resetState();

/* ---------- 1. what a request may contain ---------- */
{
  assert.deepEqual(parseUse('{"pack":"study-planner","token":"' + tok(1) + '"}'), { pack: 'study-planner', token: tok(1) });
  for (const [body, why] of [
    ['', 'empty'], ['nope', 'not json'], ['[]', 'array'], ['null', 'null'], ['7', 'number'], ['"x"', 'string'],
    [{ pack: 'study-planner' }, 'no token'], [{ token: tok(1) }, 'no pack'], [{ pack: 'study-planner', token: tok(1), v: '0.9.1' }, 'a version'], [{ pack: 'study-planner', token: tok(1), user: 'ann' }, 'a user'],
    [{ pack: 'study-planner', token: tok(1), pack2: 1 }, 'another field'], [{ pack: 'Study-Planner', token: tok(1) }, 'upper case pack'], [{ pack: 'study planner', token: tok(1) }, 'space in pack'],
    [{ pack: '../x', token: tok(1) }, 'path'], [{ pack: 'a'.repeat(41), token: tok(1) }, 'long pack'], [{ pack: '', token: tok(1) }, 'empty pack'], [{ pack: 7, token: tok(1) }, 'numeric pack'],
    [{ pack: 'study-planner', token: 'abc' }, 'short token'], [{ pack: 'study-planner', token: 'g'.repeat(32) }, 'not hex'], [{ pack: 'study-planner', token: tok(255).toUpperCase() }, 'upper case token'],
    [{ pack: 'study-planner', token: tok(1) + '0' }, 'long token'], [{ pack: 'study-planner', token: 5 }, 'numeric token'], [{ pack: ['study-planner'], token: tok(1) }, 'array pack'],
  ]) { const r = parseUse(typeof body === 'string' ? body : JSON.stringify(body)); assert.ok(r.error, 'refused: ' + why); }
  const e = env();
  for (const body of ['', 'nope', { pack: 'study-planner', token: tok(1), v: 1 }, { pack: 'study-planner', token: 'zz' }]) { const r = await post(e, body); assert.equal(r.status, 400, 'a request that is not a count is a 400'); }
  assert.deepEqual(e.DB.rows('seen'), []); assert.deepEqual(e.DB.rows('counts'), []); assert.equal(fetchCalls, 0, 'a bad request does not even reach the index');
  assert.equal((await post(e, '{"pack":"study-planner","token":"' + tok(1) + '","pad":"' + 'x'.repeat(600) + '"}')).status, 413, 'a big body, whatever it says');
  const big = new Request('https://usage.test/use', { method: 'POST', headers: { 'content-type': 'application/json', 'content-length': '9999' }, body: '{}' }); assert.equal((await handle(big, e, {}, NOW)).status, 413, 'a declared size that is too big is refused unread');
  const chunk = new Request('https://usage.test/use', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode('{"pack":"study-planner","token":"')); c.enqueue(new TextEncoder().encode('x'.repeat(600))); c.close(); } }), duplex: 'half' });
  assert.equal((await handle(chunk, e, {}, NOW)).status, 413, 'a body that is big but does not say so is cut off');
  assert.equal((await post(e, { pack: 'study-planner', token: tok(1) }, { headers: { 'content-type': 'text/html' } })).status, 415);
  assert.equal((await post(e, { pack: 'study-planner', token: tok(1) }, { headers: { 'content-type': 'text/plain;charset=UTF-8' } })).status, 204, 'text/plain is accepted (no pre-flight needed)');
  for (const m of ['GET', 'PUT', 'DELETE', 'PATCH']) { const r = await handle(new Request('https://usage.test/use', { method: m }), e, {}, NOW); assert.equal(r.status, 405, m); }
  assert.equal((await handle(new Request('https://usage.test/counts', { method: 'POST', body: '{}' }), e, {}, NOW)).status, 405);
  assert.equal((await handle(new Request('https://usage.test/nope'), e, {}, NOW)).status, 404);
  assert.equal((await handle(new Request('https://usage.test/use/', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pack: 'calm-themes', token: tok(9) }) }), e, {}, NOW)).status, 204, 'a trailing slash is the same address');
}

/* ---------- 2. counting: once per device, a pack must be in the library ---------- */
{
  resetState(); const e = env(); fetchCalls = 0;
  assert.equal((await post(e, { pack: 'study-planner', token: tok(1) })).status, 204); assert.equal(count(e, 'study-planner'), 1);
  assert.equal((await post(e, { pack: 'study-planner', token: tok(1) })).status, 204, 'a repeat looks exactly like a count'); assert.equal(count(e, 'study-planner'), 1, 'but is not counted twice');
  assert.equal((await post(e, { pack: 'study-planner', token: tok(2) })).status, 204); assert.equal(count(e, 'study-planner'), 2, 'another device is another count');
  assert.equal((await post(e, { pack: 'garden-journal', token: tok(1) })).status, 204); assert.equal(count(e, 'garden-journal'), 1, 'the same token on another pack is another pack\'s count (every pack has its own token)');
  assert.equal(count(e, 'study-planner'), 2);
  const r = await post(e, { pack: 'not-in-the-library', token: tok(1) }); assert.equal(r.status, 404, 'a pack that is not published is not counted'); assert.equal(count(e, 'not-in-the-library'), 0);
  assert.equal(fetchCalls, 1, 'the index is read once and kept for a while');
  assert.equal((await post(e, { pack: 'study-planner', token: tok(1) }, { now: NOW + 3600e3 })).status, 204); assert.equal(count(e, 'study-planner'), 2, 'a repeat an hour later is still not counted');
  // what is stored: a hash, never the token; no address, no header
  const seen = e.DB.rows('seen'); assert.equal(seen.length, 3); for (const s of seen) { assert.deepEqual(Object.keys(s).sort(), ['h', 'hr', 'pack']); assert.match(s.h, /^[0-9a-f]{64}$/); assert.ok(!s.h.includes(tok(1))); }
  const h1 = await hashUse('study-planner', tok(1)); assert.equal(seen.find(s => s.pack === 'study-planner' && s.h === h1).hr, Math.floor(NOW / 3600e3));
  assert.notEqual(await hashUse('study-planner', tok(1)), await hashUse('garden-journal', tok(1)));
  const dump = JSON.stringify([e.DB.rows('seen'), e.DB.rows('counts')]); for (const secret of [tok(1), tok(2), '203.0.113.7', 'Mozilla']) assert.ok(!dump.includes(secret), 'not stored: ' + secret);
}

/* ---------- 3. the visitor's address and headers are never kept ---------- */
{
  resetState(); const e = env(); const seenKeys = [];
  e.USE_LIMITER = { limit: async o => { seenKeys.push(o.key); return { success: true }; } };
  await post(e, { pack: 'study-planner', token: tok(1) }, { headers: { 'cf-connecting-ip': '203.0.113.7', 'user-agent': 'Mozilla/5.0 (X11)', cookie: 'a=b', referer: 'https://x.example/' } });
  assert.deepEqual(seenKeys, ['203.0.113.7'], 'the address goes to Cloudflare\'s limiter only');
  const everything = JSON.stringify([e.DB.rows('seen'), e.DB.rows('counts'), e.DB.log]); for (const secret of ['203.0.113.7', 'Mozilla', 'a=b', 'x.example']) assert.ok(!everything.includes(secret), 'no statement or row carries ' + secret);
  const tables = e.DB.db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all().map(r => r.name).sort();
  assert.deepEqual(tables, ['accounts', 'counts', 'devices', 'dl_seen', 'inst_seen', 'installed', 'issue_queue', 'issue_seen', 'nonces', 'pairings', 'private_reports', 'reports', 'reviews', 'rl', 'seen', 'sessions', 'stats'], 'the schema holds exactly the reviewed tables (the library service ones are checked in service.test.mjs); a new table has to be added here on purpose');
  for (const t of tables.filter(t => !['counts', 'seen'].includes(t))) assert.deepEqual(e.DB.rows(t), [], `the older counting route wrote nothing to ${t}`);
  const cols = t => e.DB.db.prepare(`PRAGMA table_info(${t})`).all().map(r => r.name); assert.deepEqual(cols('counts'), ['pack', 'n']); assert.deepEqual(cols('seen'), ['pack', 'h', 'hr']);
}

/* ---------- 4. limits: the address limiter and the hourly cap per pack ---------- */
{
  resetState(); const e = env({ USE_LIMITER: { limit: async () => ({ success: false }) } });
  const r = await post(e, { pack: 'study-planner', token: tok(1) }); assert.equal(r.status, 429); assert.equal(r.headers.get('retry-after'), '60'); assert.deepEqual(e.DB.rows('seen'), [], 'refused before anything was read or written');
  const e2 = env({ USE_LIMITER: { limit: async () => { throw new Error('limiter down'); } } }); assert.equal((await post(e2, { pack: 'study-planner', token: tok(1) })).status, 204, 'a broken limiter does not stop counting (the cap below still holds)');
  const e3 = env(); for (let i = 1; i <= 5; i++) assert.equal((await post(e3, { pack: 'study-planner', token: tok(i) })).status, 204);
  const over = await post(e3, { pack: 'study-planner', token: tok(6) }); assert.equal(over.status, 429, 'the sixth in the hour is refused (cap 5)'); assert.equal(over.headers.get('retry-after'), '3600'); assert.equal(count(e3, 'study-planner'), 5);
  assert.equal((await post(e3, { pack: 'garden-journal', token: tok(6) })).status, 204, 'the cap is per pack: another pack still counts');
  assert.equal((await post(e3, { pack: 'study-planner', token: tok(1) })).status, 429, 'at the cap even a repeat is told to wait (nothing is lost: it is repeated later and is then recognised)');
  assert.equal((await post(e3, { pack: 'study-planner', token: tok(6) }, { now: NOW + 3600e3 })).status, 204, 'an hour later the refused count goes through'); assert.equal(count(e3, 'study-planner'), 6);
  assert.equal((await post(e3, { pack: 'study-planner', token: tok(6) }, { now: NOW + 7200e3 })).status, 204); assert.equal(count(e3, 'study-planner'), 6, 'and is counted only once');
  const e4 = env({ MAX_PER_PACK_HOUR: 'junk' }); for (let i = 1; i <= 30; i++) assert.equal((await post(e4, { pack: 'study-planner', token: tok(i) })).status, 204); assert.equal(count(e4, 'study-planner'), 30, 'a setting that is not a number falls back to the default of 200');
}

/* ---------- 5. the library's index: unreachable, stale, hostile ---------- */
{
  resetState(); indexReply = () => new Response('', { status: 500 }); const e = env(); fetchCalls = 0;
  let r = await post(e, { pack: 'study-planner', token: tok(1) }); assert.equal(r.status, 503, 'the index cannot be read and nothing is known: try later'); assert.equal(r.headers.get('retry-after'), '300'); assert.deepEqual(e.DB.rows('seen'), []);
  indexReply = () => { throw new Error('network'); }; assert.equal((await post(e, { pack: 'study-planner', token: tok(1) })).status, 503);
  for (const bad of ['not json', '{"opentick":"marketplace","packs":[]}', '{"opentick":"pack-index"}', '[]', 'null']) { indexReply = () => new Response(bad, { status: 200 }); assert.equal((await post(e, { pack: 'study-planner', token: tok(1) })).status, 503, 'not an index: ' + bad); }
  indexReply = () => new Response(JSON.stringify(INDEX), { status: 200 }); assert.equal((await post(e, { pack: 'study-planner', token: tok(1) })).status, 204);
  indexReply = () => new Response('', { status: 500 }); assert.equal((await post(e, { pack: 'garden-journal', token: tok(1) }, { now: NOW + 3 * 3600e3 })).status, 204, 'an hour-old copy of the index is used when the library is down');
  assert.equal((await post(e, { pack: 'garden-journal', token: tok(2) }, { now: NOW + 30 * 3600e3 })).status, 503, 'but not a copy more than a day old');
  // an index with junk rows: only well-formed ids are known
  resetState(); indexReply = () => new Response(JSON.stringify({ opentick: 'pack-index', packs: [{ id: 'study-planner' }, { id: 'Bad_Id' }, { id: 7 }, null, 'x', { id: '../x' }, { id: 'a'.repeat(60) }] }), { status: 200 });
  const e2 = env(); assert.equal((await post(e2, { pack: 'study-planner', token: tok(1) })).status, 204); assert.equal((await post(e2, { pack: 'Bad_Id', token: tok(1) })).status, 400); assert.equal((await post(e2, { pack: 'a'.repeat(60), token: tok(1) })).status, 400);
  indexReply = () => new Response(JSON.stringify(INDEX), { status: 200 }); resetState();
}

/* ---------- 6. a failure half way can lose a count, never double it ---------- */
{
  resetState(); const e = env();
  e.DB.failNext(/INSERT INTO counts/); let r = await post(e, { pack: 'study-planner', token: tok(1) }); assert.equal(r.status, 503, 'the total could not be raised: try later'); assert.equal(count(e, 'study-planner'), 0);
  assert.equal(e.DB.rows('seen').length, 1, '(the row that says "counted" was written first)');
  r = await post(e, { pack: 'study-planner', token: tok(1) }); assert.equal(r.status, 204); assert.equal(count(e, 'study-planner'), 0, 'the retry is recognised, so the count is lost rather than doubled');
  e.DB.failNext(/INSERT OR IGNORE INTO seen/); r = await post(e, { pack: 'study-planner', token: tok(2) }); assert.equal(r.status, 503); assert.equal(count(e, 'study-planner'), 0); assert.equal(e.DB.rows('seen').length, 1);
  r = await post(e, { pack: 'study-planner', token: tok(2) }); assert.equal(r.status, 204); assert.equal(count(e, 'study-planner'), 1, 'a failure before anything was written is simply tried again');
  e.DB.failNext(/SELECT COUNT/); assert.equal((await post(e, { pack: 'study-planner', token: tok(3) })).status, 503); assert.equal(count(e, 'study-planner'), 1);
}

/* ---------- 7. what the website reads ---------- */
{
  resetState(); const e = env(); await post(e, { pack: 'study-planner', token: tok(1) }); await post(e, { pack: 'study-planner', token: tok(2) }); await post(e, { pack: 'garden-journal', token: tok(1) });
  e.DB.db.exec("INSERT INTO counts VALUES ('zero-pack', 0)"); e.DB.db.exec("INSERT INTO counts VALUES ('Bad_Id', 5)");
  const r = await get(e); assert.equal(r.status, 200); assert.match(r.headers.get('content-type'), /application\/json/); assert.equal(r.headers.get('access-control-allow-origin'), '*'); assert.match(r.headers.get('cache-control'), /s-maxage=300/);
  const j = await r.json(); assert.deepEqual(j, { opentick: 'pack-usage', format: 1, updated: new Date(NOW).toISOString(), counts: { 'garden-journal': 1, 'study-planner': 2 } }, 'only packs with a real count, no zeros and nothing malformed');
  assert.ok(!('calm-themes' in j.counts), 'a pack nobody has used is absent, not zero');
  assert.equal((await get(e, '/counts', { method: 'HEAD' })).status, 200);
  const empty = env(); assert.deepEqual((await (await get(empty)).json()).counts, {}, 'nothing used yet: an empty list, not made-up zeros');
  const broken = env(); broken.DB.failNext(/SELECT pack, n/); const b = await get(broken); assert.equal(b.status, 503, 'a database failure is an error, never an empty list that would look like zeros'); assert.equal(b.headers.get('retry-after'), '60');
  const home = await get(e, '/'); assert.equal(home.status, 200); assert.equal((await home.json()).opentick, 'pack-usage');
  const pre = await handle(new Request('https://usage.test/use', { method: 'OPTIONS', headers: { origin: 'https://opentick.example', 'access-control-request-method': 'POST', 'access-control-request-headers': 'content-type' } }), e, {}, NOW);
  assert.equal(pre.status, 204); assert.equal(pre.headers.get('access-control-allow-origin'), '*'); assert.match(pre.headers.get('access-control-allow-headers'), /content-type/); assert.match(pre.headers.get('access-control-allow-methods'), /POST/);
  const res = await post(e, { pack: 'study-planner', token: tok(77) }); assert.equal(res.headers.get('access-control-allow-origin'), '*', 'the answer to a count carries the CORS header too');
  // the edge cache: the second read does not touch the database
  const store = new Map(); globalThis.caches = { default: { match: async k => { const v = store.get(k.url); return v ? v.clone() : undefined; }, put: async (k, v) => { store.set(k.url, v); } } };
  try {
    const c = env(); await post(c, { pack: 'study-planner', token: tok(1) }); const waits = []; const first = await get(c, '/counts', { waits }); await Promise.all(waits); assert.equal((await first.json()).counts['study-planner'], 1);
    const before = c.DB.log.length; const second = await get(c); assert.equal(c.DB.log.length, before, 'cached: no database read'); assert.equal((await second.json()).counts['study-planner'], 1); assert.equal(second.headers.get('access-control-allow-origin'), '*');
  } finally { delete globalThis.caches; }
}

/* ---------- 8. nightly clean-up: old rows go, the totals stay ---------- */
{
  resetState(); const e = env(); const day = n => NOW - n * 86400e3;
  await post(e, { pack: 'study-planner', token: tok(1) }, { now: day(70) }); await post(e, { pack: 'study-planner', token: tok(2) }, { now: day(50) }); await post(e, { pack: 'study-planner', token: tok(3) }, { now: NOW });
  assert.equal(e.DB.rows('seen').length, 3); await prune(e, NOW); assert.equal(e.DB.rows('seen').length, 2, 'the row older than 60 days is deleted'); assert.equal(count(e, 'study-planner'), 3, 'and the total is untouched');
  await prune(env({ PRUNE_DAYS: '1' }), NOW); // (another database: nothing happens to this one)
  const f = env({ PRUNE_DAYS: '3' }); await post(f, { pack: 'study-planner', token: tok(1) }, { now: day(4) }); await prune(f, NOW); assert.equal(f.DB.rows('seen').length, 1, 'a setting under a week is raised to a week, so a retry can never find its row gone');
  await prune(env({ PRUNE_DAYS: '7' }), NOW); await post(f, { pack: 'study-planner', token: tok(2) }, { now: day(9) }); f.DB.db.exec('SELECT 1'); await prune(f, NOW); assert.equal(f.DB.rows('seen').length, 1, 'and a row older than that week goes (the 4-day-old one stays, the 9-day-old one is deleted)');
  const waits = []; const mod = (await import('../usage/worker.mjs')).default; await mod.scheduled({}, e, { waitUntil: p => waits.push(p) }); await Promise.all(waits); assert.equal(waits.length, 1, 'the scheduled run prunes');
}

/* ---------- 9. the address that is published ---------- */
{
  assert.equal(usageUrl('https://opentick-usage.example.workers.dev'), 'https://opentick-usage.example.workers.dev'); assert.equal(usageUrl('https://a.example/x/'), 'https://a.example/x');
  for (const bad of ['http://a.example', 'https://u:p@a.example', 'https://a.example/?k=v', 'https://a.example/#x', 'ftp://a.example', 'javascript:alert(1)', 'https://localhost', '', '//a.example', null, undefined, 7, {}, 'https://' + 'a'.repeat(250) + '.example'])
    assert.equal(usageUrl(bad), '', 'not an address: ' + String(bad).slice(0, 30));
  assert.equal(usageFromEnv({}), '', 'no variable: no usage service'); assert.equal(usageFromEnv({ USAGE_URL: '  ' }), ''); assert.equal(usageFromEnv({ USAGE_URL: ' https://a.example/ ' }), 'https://a.example');
  for (const bad of ['http://a.example', 'a.example', 'https://a.example?x=1']) assert.throws(() => usageFromEnv({ USAGE_URL: bad }), /USAGE_URL must be an https address/, 'a variable that is set but wrong stops the build: ' + bad);
}
console.log('usage service: every check passed');
