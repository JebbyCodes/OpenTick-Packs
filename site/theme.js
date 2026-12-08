/* Colour theme and low-resource mode for this website. Loaded first, in the head, so the page never flashes the wrong colours.
   Theme: "System" (the default: the device decides, light or dark), "Light" or "Dark". The choice is remembered on this device only (localStorage), and the page works without it.
   Low-resource mode: for old phones, slow connections and people who want a quiet page. Add ?low to any address of this website (?low=0 turns it off again). It turns off the animated
   background and every transition and shadow, and the library lists 24 packs at a time. The choice is remembered on this device only. Nothing about either choice is sent anywhere. */
(() => {
  'use strict';
  const root = document.documentElement, THEME = 'opentick-packs-theme', LOW = 'opentick-packs-low';
  const get = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const put = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* private window: it simply is not remembered */ } };
  const NAMES = { system: 'System', light: 'Light', dark: 'Dark' };
  let theme = get(THEME); if (theme !== 'light' && theme !== 'dark') theme = 'system';
  const q = new URLSearchParams(location.search); let low = get(LOW) === '1';
  if (q.has('low')) { low = q.get('low') !== '0'; put(LOW, low ? '1' : null); }
  const apply = () => { if (theme === 'system') root.removeAttribute('data-theme'); else root.setAttribute('data-theme', theme); root.classList.toggle('low', low); };
  const label = () => {
    for (const b of document.querySelectorAll('[data-themetoggle]')) b.textContent = 'Colours: ' + NAMES[theme];
    for (const b of document.querySelectorAll('[data-lowtoggle]')) { b.setAttribute('aria-pressed', String(low)); b.textContent = low ? 'Low-resource mode: on' : 'Low-resource mode: off'; }
  };
  apply();
  document.addEventListener('click', e => {
    const t = e.target.closest && e.target.closest('[data-themetoggle],[data-lowtoggle]'); if (!t) return;
    if (t.hasAttribute('data-themetoggle')) { theme = theme === 'system' ? 'light' : theme === 'light' ? 'dark' : 'system'; put(THEME, theme === 'system' ? null : theme); }
    else { low = !low; put(LOW, low ? '1' : null); }
    apply(); label(); document.dispatchEvent(new CustomEvent('opentick-look')); // (bg.js and the library list listen)
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', label); else label();
  window.OTLook = Object.freeze({ get low() { return low; }, get theme() { return theme; } });
})();
