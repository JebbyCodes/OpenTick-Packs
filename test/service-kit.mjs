// What the tests of the library service, of the website and of the app against it share: a D1-shaped database on node:sqlite loaded with usage/schema.sql
// (failNext(/regex/): the next statement that matches throws, with a message that must never reach a person), and a stand-in for OpenTick's side of signing in:
// a device with a REAL ECDSA P-256 key that proves possession and signs its requests the way the app does.
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
const SCHEMA = readFileSync(new URL('../usage/schema.sql', import.meta.url), 'utf8');
export function d1() {
  const db = new DatabaseSync(':memory:'); db.exec(SCHEMA); let fail = null;
  const chk = sql => { if (fail && fail.test(sql)) { fail = null; throw new Error('D1 is having a bad day: secret-detail-123'); } };
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    run: async () => { chk(sql); const r = db.prepare(sql).run(...args); return { success: true, meta: { changes: Number(r.changes) } }; },
    first: async () => { chk(sql); const r = db.prepare(sql).get(...args); return r ? { ...r } : null; },
    all: async () => { chk(sql); return { success: true, results: db.prepare(sql).all(...args).map(r => ({ ...r })) }; },
  });
  return { prepare: sql => stmt(sql), db, failNext: re => { fail = re; }, rows: t => db.prepare(`SELECT * FROM ${t} ORDER BY 1, 2`).all().map(r => ({ ...r })), tables: () => db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map(r => r.name) };
}

export const enc = new TextEncoder();
export const b64u = b => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const sha = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', typeof s === 'string' ? enc.encode(s) : s))].map(b => b.toString(16).padStart(2, '0')).join('');
export async function device() { const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']); const j = await crypto.subtle.exportKey('jwk', kp.publicKey); return { kp, jwk: { kty: j.kty, crv: j.crv, x: j.x, y: j.y }, id: null }; }
export const sign = async (d, s) => b64u(new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, d.kp.privateKey, enc.encode(s))));
export async function signed(d, method, path, body, { ts = Math.floor(Date.now() / 1000), nonce = b64u(crypto.getRandomValues(new Uint8Array(12))), tamper } = {}) {
  const raw = body === undefined ? '' : JSON.stringify(body), sig = await sign(d, `${method}\n${path}\n${ts}\n${nonce}\n${await sha(tamper === undefined ? raw : tamper)}`);
  return { headers: { authorization: `OTDevice ${d.id}.${ts}.${nonce}.${sig}` }, body: body === undefined ? undefined : raw };
}
