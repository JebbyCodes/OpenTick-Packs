/* The library service, from the website's side (see docs/service.md). One small client that talks to the service named in index.json ("service", or "usage" from before 1.3)
   and trusts nothing it says: every answer is checked for its shape, numbers must be whole numbers in a sane range, text is cut to a length and is only ever shown as text.
   A request carries no cookie and no referrer; a person's session (after signing in by pairing a device) is a header, kept for this visit, or on this browser only if they ask.
   When the service is missing or unwell every call returns { ok: false } and the page simply shows nothing for it: never a made-up zero. */
(() => {
  'use strict';
  const SESSION_KEY = 'opentick-packs-session';
  const CODE = /^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/, ID = /^[a-z0-9]+(-[a-z0-9]+)*$/, SEMVER = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;
  const int = (v, max) => Number.isInteger(v) && v >= 0 && v <= (max || 1e9);
  const text = (v, n) => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ' ').slice(0, n) : '');

  // https, no login, no query, no fragment: the same rule as OpenTick's and the build's
  function address(v) {
    if (typeof v !== 'string' || v.length > 200) return ''; let x; try { x = new URL(v); } catch (e) { return ''; }
    return x.protocol !== 'https:' || x.username || x.password || x.search || x.hash || !x.hostname.includes('.') ? '' : (x.origin + x.pathname).replace(/\/+$/, '');
  }

  /* where a signed-in session is kept: this visit (sessionStorage), or this browser (localStorage) only when the person asked for that */
  const store = {
    load() { for (const area of ['sessionStorage', 'localStorage']) { try { const raw = window[area].getItem(SESSION_KEY); if (!raw) continue; const j = JSON.parse(raw); if (j && /^[A-Za-z0-9_-]{43}$/.test(j.token)) return { token: j.token, keep: area === 'localStorage' }; } catch (e) { /* unavailable or damaged: signed out */ } } return null; },
    save(token, keep) { this.clear(); try { window[keep ? 'localStorage' : 'sessionStorage'].setItem(SESSION_KEY, JSON.stringify({ token })); return true; } catch (e) { return false; } },
    clear() { for (const area of ['sessionStorage', 'localStorage']) { try { window[area].removeItem(SESSION_KEY); } catch (e) { /* nothing to clear */ } } },
  };

  function make(base, opts = {}) {
    const f = opts.fetch || ((...a) => window.fetch(...a));
    let token = opts.token || '';
    async function call(path, { method = 'GET', body, auth = false, timeout = 10000 } = {}) {
      const ctl = typeof AbortController === 'function' ? new AbortController() : null, timer = setTimeout(() => { if (ctl) ctl.abort(); }, timeout);
      try {
        const headers = {}; if (body !== undefined) headers['content-type'] = 'application/json'; if (auth && token) headers.authorization = 'Bearer ' + token;
        const r = await f(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), credentials: 'omit', referrerPolicy: 'no-referrer', cache: auth ? 'no-store' : 'default', redirect: 'error', signal: ctl ? ctl.signal : undefined });
        let data = null; if (r.status !== 204) { try { data = await r.json(); } catch (e) { data = null; } }
        const err = !r.ok ? text(data && data.error, 200) || ('The service answered ' + r.status + '.') : '';
        return { ok: r.ok, status: r.status, data, error: err, retry: r.headers && r.headers.get ? r.headers.get('retry-after') : null };
      } catch (e) { return { ok: false, status: 0, data: null, error: 'The service cannot be reached right now.' }; }
      finally { clearTimeout(timer); }
    }
    const bad = r => ({ ok: false, status: r.status, error: r.error || 'The service sent something this page does not understand.' });
    const kindOk = k => k === 'pack' || k === 'bundle';
    const path = (kind, id) => `/v1/reviews/${kind}/${encodeURIComponent(id)}`;

    const api = {
      base,
      get signedIn() { return !!token; },
      setToken(t) { token = typeof t === 'string' ? t : ''; },

      /* public numbers */
      async stats() {
        const r = await call('/v1/stats'); if (!r.ok) return bad(r); const j = r.data;
        if (!j || j.opentick !== 'pack-stats' || j.format !== 1 || typeof j.packs !== 'object' || !j.packs || Array.isArray(j.packs)) return bad({ status: r.status });
        const pick = (src) => { const out = Object.create(null); if (src && typeof src === 'object' && !Array.isArray(src)) for (const k of Object.keys(src)) { const v = src[k]; if (ID.test(k) && v && int(v.downloads) && int(v.installs) && int(v.uses)) out[k] = { downloads: v.downloads, installs: v.installs, uses: v.uses }; } return out; };
        return { ok: true, packs: pick(j.packs), bundles: pick(j.bundles) };
      },
      async ratings() {
        const r = await call('/v1/ratings'); if (!r.ok) return bad(r); const j = r.data;
        if (!j || j.opentick !== 'pack-ratings' || j.format !== 1 || typeof j.packs !== 'object' || !j.packs) return bad({ status: r.status });
        const pick = (src) => { const out = Object.create(null); if (src && typeof src === 'object' && !Array.isArray(src)) for (const k of Object.keys(src)) { const v = src[k]; if (ID.test(k) && v && typeof v.average === 'number' && v.average >= 1 && v.average <= 5 && int(v.count) && v.count >= 1) out[k] = { average: Math.round(v.average * 10) / 10, count: v.count }; } return out; };
        return { ok: true, packs: pick(j.packs), bundles: pick(j.bundles) };
      },
      /* the older count (before 1.3.0 of the library): { packs: { id: uses } } */
      async legacyCounts() {
        const r = await call('/counts'); if (!r.ok) return bad(r); const j = r.data;
        if (!j || j.opentick !== 'pack-usage' || j.format !== 1 || !j.counts || typeof j.counts !== 'object' || Array.isArray(j.counts)) return bad({ status: r.status });
        const out = Object.create(null); for (const k of Object.keys(j.counts)) { const n = j.counts[k]; if (ID.test(k) && Number.isInteger(n) && n >= 1 && n <= 1e9) out[k] = n; } return { ok: true, uses: out };
      },
      /* counted when the button is pressed; whatever happens here, the file is handed over by the page itself. (An ordinary request that is not followed: a browser refuses a no-cors one that is not,
         and the service's answer is a redirect to the file, which is exactly what must not be fetched a second time.) */
      countDownload(kind, id) {
        if (!kindOk(kind) || !ID.test(id)) return; try { const p = f(`${base}/v1/download/${kind}/${encodeURIComponent(id)}`, { redirect: 'manual', credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true }); if (p && p.catch) p.catch(() => {}); } catch (e) { /* not counted; nothing else changes */ }
      },

      /* reviews */
      async reviews(kind, id, cursor) {
        if (!kindOk(kind) || !ID.test(id)) return { ok: false, error: 'Not a pack.' };
        const r = await call(path(kind, id) + (cursor ? '?cursor=' + encodeURIComponent(String(cursor)) : ''), { auth: true }); if (!r.ok) return bad(r); const j = r.data;
        if (!j || !Array.isArray(j.reviews) || !int(j.count) || !(j.average === null || (typeof j.average === 'number' && j.average >= 1 && j.average <= 5))) return bad({ status: r.status });
        const reviews = j.reviews.slice(0, 20).filter(x => x && int(x.rid) && Number.isInteger(x.stars) && x.stars >= 1 && x.stars <= 5).map(x => ({ rid: x.rid, stars: x.stars, comment: text(x.comment, 1000), name: text(x.name, 40) || 'A reader', at: int(x.at, 4e12) ? x.at : 0, mine: x.mine === true }));
        return { ok: true, average: j.average === null ? null : Math.round(j.average * 10) / 10, count: j.count, reviews, next: int(j.next) ? j.next : null };
      },
      async putReview(kind, id, stars, comment) {
        const r = await call(path(kind, id), { method: 'PUT', auth: true, body: comment ? { stars, comment } : { stars } });
        return r.ok ? { ok: true, status: r.data && r.data.status === 'held' ? 'held' : 'ok', note: text(r.data && r.data.note, 300) } : { ok: false, status: r.status, error: r.error };
      },
      async deleteReview(kind, id) { const r = await call(path(kind, id), { method: 'DELETE', auth: true }); return { ok: r.ok, status: r.status, error: r.error }; },
      async reportReview(kind, id, reviewId, reason, note) {
        const r = await call('/v1/reports', { method: 'POST', body: { target: 'review', kind, id, reviewId, reason, ...(note ? { note } : {}) } }); return { ok: r.ok, status: r.status, error: r.error };
      },

      /* a problem with a pack or bundle */
      async report({ kind, id, version, category, description }) {
        const body = { kind, id, version: SEMVER.test(version || '') ? version : 'unknown', category, ...(description ? { description } : {}) };
        const r = await call('/v1/issues', { method: 'POST', body }); if (!r.ok) return { ok: false, status: r.status, error: r.error };
        const j = r.data || {}, url = typeof j.url === 'string' && /^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/issues\/\d{1,9}$/.test(j.url) ? j.url : '';
        return { ok: true, private: j.private === true, queued: j.queued === true, duplicate: j.duplicate === true, issue: int(j.issue) ? j.issue : 0, url, advisory: typeof j.advisory === 'string' && /^https:\/\/github\.com\//.test(j.advisory) ? j.advisory : '' };
      },

      /* signing in by pairing a device */
      async pairStart(name) {
        const r = await call('/v1/pair/start', { method: 'POST', auth: true, body: name ? { name } : {} }); if (!r.ok) return bad(r); const j = r.data;
        if (!j || !CODE.test(j.code || '') || !/^[A-Za-z0-9_-]{43}$/.test(j.poll || '') || !int(j.expires, 3600)) return bad({ status: r.status });
        return { ok: true, code: j.code, poll: j.poll, expires: j.expires, link: `opentick://library/pair?code=${j.code}&site=${encodeURIComponent(base)}` }; // (made here, never taken from the answer)
      },
      async pairStatus(code, poll) {
        const r = await call(`/v1/pair/status?code=${encodeURIComponent(code)}&poll=${encodeURIComponent(poll)}`); if (!r.ok) return bad(r); const j = r.data || {};
        if (j.status === 'pending') return { ok: true, status: 'pending' }; if (j.status === 'expired') return { ok: true, status: 'expired' };
        if (j.status === 'done' && /^[A-Za-z0-9_-]{43}$/.test(j.session || '')) return { ok: true, status: 'done', session: j.session, name: text(j.name, 30) };
        return bad({ status: r.status });
      },
      async me() {
        const r = await call('/v1/me', { auth: true }); if (!r.ok) return { ok: false, status: r.status, error: r.error }; const j = r.data;
        if (!j || typeof j.account !== 'string' || !Array.isArray(j.devices) || !j.installed || !Array.isArray(j.installed.packs)) return bad({ status: r.status });
        const list = a => (Array.isArray(a) ? a : []).slice(0, 200).filter(x => x && ID.test(x.id || '')).map(x => ({ id: x.id, version: SEMVER.test(x.version || '') ? x.version : '' }));
        return { ok: true, name: text(j.name, 30), devices: j.devices.slice(0, 20).filter(d => d && /^dev_[0-9A-HJKMNP-TV-Z]{20}$/.test(d.id || '')).map(d => ({ id: d.id, label: text(d.label, 60), last: int(d.last, 4e12) ? d.last : 0 })), installed: { packs: list(j.installed.packs), bundles: list(j.installed.bundles) },
          reviews: (Array.isArray(j.reviews) ? j.reviews : []).slice(0, 200).filter(x => x && ID.test(x.id || '') && kindOk(x.kind) && Number.isInteger(x.stars)).map(x => ({ kind: x.kind, id: x.id, stars: x.stars, comment: text(x.comment, 1000), status: text(x.status, 10) })) };
      },
      async rename(name) { const r = await call('/v1/me', { method: 'PATCH', auth: true, body: { name } }); return { ok: r.ok, status: r.status, error: r.error }; },
      async unlinkDevice(id) { if (!/^dev_[0-9A-HJKMNP-TV-Z]{20}$/.test(id)) return { ok: false, error: 'Not a device.' }; const r = await call('/v1/devices/' + id, { method: 'DELETE', auth: true }); return { ok: r.ok, status: r.status, error: r.error }; },
      async logout() { const r = await call('/v1/session/logout', { method: 'POST', auth: true }); token = ''; return { ok: r.ok || r.status === 401, status: r.status }; },
      async deleteAccount() { const r = await call('/v1/me', { method: 'DELETE', auth: true }); if (r.ok) token = ''; return { ok: r.ok, status: r.status, error: r.error }; },
    };
    return api;
  }

  window.OTService = Object.freeze({ make, address, store });
})();
