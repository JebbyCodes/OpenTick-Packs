/* The screenshots on this website, and how this page learns which look the visitor's OpenTick has.

   Every pack and bundle has pictures of itself in a real OpenTick (scripts/screenshots.mjs): one in each look of the app (Dark, Light, Glass) and one in each theme the pack brings.
   This file decides which picture to show first:
     1. the look the visitor picked here (the buttons under a picture);
     2. the look their OpenTick told this page: OpenTick's "Open the website" button adds "&ot=…" after the # of the address. That part is never sent to a server (a browser keeps
        everything after the # to itself), it holds nothing but { v: 1, look: "dark" | "light" | "glass", name: the theme's name }, this file checks it and keeps it only for this
        tab (sessionStorage), and the address is cleaned as soon as it is read, so a copied address does not carry it;
     3. the look the visitor chose here last time (the one word dark, light or glass in localStorage; nothing else about them is stored);
     4. the light or dark of their device (prefers-color-scheme).
   Nothing here is ever sent anywhere. */
(() => {
  'use strict';
  const ID = /^(dark|light|glass|theme-[0-3])$/, APP = ['dark', 'light', 'glass'], KEY = 'opentick-packs-look', HELLO = 'opentick-packs-hello';
  const CODE = /^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/;
  let chosen = '', hello = null;
  const get = (store, k) => { try { return window[store].getItem(k); } catch (e) { return null; } };
  const put = (store, k, v) => { try { if (v == null) window[store].removeItem(k); else window[store].setItem(k, v); } catch (e) { /* storage is off: it simply is not remembered */ } };

  // the hello, as OpenTick wrote it: base64url of a small JSON. Anything else is no hello at all.
  function readHello(text) {
    try {
      const b = String(text || '').replace(/-/g, '+').replace(/_/g, '/'); if (!/^[A-Za-z0-9+/]{4,400}$/.test(b)) return null;
      const bin = atob(b + '==='.slice((b.length + 3) % 4)), json = decodeURIComponent(Array.from(bin, c => '%' + c.charCodeAt(0).toString(16).padStart(2, '0')).join('')), o = JSON.parse(json);
      if (!o || o.v !== 1 || APP.indexOf(o.look) < 0) return null;
      return { look: o.look, name: typeof o.name === 'string' ? o.name.replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40) : '' };
    } catch (e) { return null; }
  }
  // the address after the #: "K7QM-3XRD", "K7QM-3XRD&ot=…" or "&ot=…". Returns the code ('' when none); the hello is kept for this tab and the address is cleaned.
  function take(hash) {
    const parts = String(hash || '').replace(/^#/, '').split('&'); let code = '', found = null, had = false;
    for (const p of parts) { if (p.slice(0, 3) === 'ot=') { had = true; found = readHello(p.slice(3)); } else if (p) { try { const c = decodeURIComponent(p).toUpperCase(); if (CODE.test(c)) code = c; } catch (e) { /* not a code */ } } }
    if (found) { hello = found; put('sessionStorage', HELLO, JSON.stringify(found)); }
    if (had) { try { history.replaceState(null, '', location.pathname + location.search + (code ? '#' + code : '')); } catch (e) { /* the address stays */ } }
    return code;
  }
  function restore() { if (hello) return; try { const o = JSON.parse(get('sessionStorage', HELLO) || 'null'); if (o && APP.indexOf(o.look) >= 0) hello = { look: o.look, name: typeof o.name === 'string' ? o.name.slice(0, 40) : '' }; } catch (e) { /* none */ } }
  restore();

  const scheme = () => { try { return window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'; } catch (e) { return 'dark'; } };
  const remembered = () => { const v = get('localStorage', KEY); return APP.indexOf(v) >= 0 ? v : ''; };
  // the look to show first
  const want = () => chosen || (hello && hello.look) || remembered() || scheme();
  const NEAR = { dark: ['dark', 'light', 'glass'], light: ['light', 'glass', 'dark'], glass: ['glass', 'light', 'dark'] };
  // which of a pack's pictures to show first: { id, name, kind } or null
  function pick(shots) {
    const list = (Array.isArray(shots) ? shots : []).filter(s => s && ID.test(s.id)); if (!list.length) return null;
    for (const id of NEAR[want()] || NEAR.dark) { const s = list.find(x => x.id === id); if (s) return s; }
    return list[0];
  }
  // the visitor pressed a look of the app
  function choose(id) { if (APP.indexOf(id) < 0) return; chosen = id; hello = null; put('sessionStorage', HELLO, null); put('localStorage', KEY, id); // (what they pick here is newer than what their OpenTick said)
  document.dispatchEvent(new CustomEvent('opentick-shotlook')); }
    window.OTShots = { take, pick, choose, hello: () => hello, readHello };
})();
