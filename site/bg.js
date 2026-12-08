/* The animated background of OpenTick, for this website: a few large, soft shapes that drift behind the page (the CSS is the app's own, in style.css).
   It costs almost nothing: five pre-painted layers moved by CSS only (no JavaScript loop), paused while the page is hidden, completely still when the
   device asks for reduced motion, and off with one press of the button in the footer (remembered on this device only, in localStorage).
   Like the app it never makes text harder to read: amax() finds the strongest the shapes may be on the colours this page really has, so that body text
   stays at 4.5:1 (or what the page itself has) and quiet text at 3:1, in the worst case of three shapes overlapping. */
(() => {
  'use strict';
  const KEY = 'opentick-packs-bg', root = document.documentElement;
  const rgb = v => { v = String(v || '').trim(); let m; if ((m = /^#([0-9a-f]{3})$/i.exec(v))) return [...m[1]].map(c => parseInt(c + c, 16)); if ((m = /^#([0-9a-f]{6})/i.exec(v))) return [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16)); if ((m = /rgba?\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)/i.exec(v))) return [+m[1], +m[2], +m[3]]; return null; };
  const lum = c => { const f = x => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const hsl = (H, S, L) => { S /= 100; L /= 100; const k = n => (n + H / 30) % 12, a = S * Math.min(L, 1 - L), f = n => L - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))); return [f(0), f(8), f(4)].map(x => Math.round(x * 255)); };
  const FIXED = [hsl(205, 85, 58), hsl(168, 70, 48), hsl(265, 75, 66), hsl(268, 70, 62), hsl(335, 75, 62), hsl(32, 90, 58)];
  function amax(v) { // v: { bg, text, muted, acc } as CSS colours
    const bg = rgb(v.bg), text = rgb(v.text), muted = rgb(v.muted || v.text); if (!bg || !text) return 0.12;
    const light = lum(bg) > 0.35, cap = light ? 0.12 : 0.16, glows = [v.acc, v.muted].map(rgb).filter(Boolean).concat(FIXED);
    const t0 = ratio(text, bg), m0 = ratio(muted, bg), needT = Math.min(4.5, t0 * 0.9), needM = Math.min(3, m0 * 0.8);
    const ok = a => glows.every(g => { const x = [a, a * 0.45, a * 0.45].reduce((cur, k) => cur.map((c, i) => c * (1 - k) + g[i] * k), bg); return ratio(text, x) >= needT && ratio(muted, x) >= needM; });
    let lo = 0, hi = cap; if (ok(hi)) return hi;
    for (let i = 0; i < 12; i++) { const mid = (lo + hi) / 2; if (ok(mid)) lo = mid; else hi = mid; }
    return Math.round(lo * 1000) / 1000;
  }
  const stored = () => { try { return localStorage.getItem(KEY); } catch (e) { return null; } };
  const store = v => { try { localStorage.setItem(KEY, v); } catch (e) { /* private window: it simply is not remembered */ } };
  const reduced = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  let on = stored() !== 'off';
  const low = () => root.classList.contains('low'); // low-resource mode (theme.js): no animated background, whatever the button says
  function paint() {
    let el = document.getElementById('bgfx');
    if (!on || low()) { if (el) el.remove(); root.classList.remove('bgfx', 'bgfx-still', 'bgfx-light'); }
    else {
      if (!el) { el = document.createElement('div'); el.id = 'bgfx'; el.className = 'bgfx-l'; el.setAttribute('aria-hidden', 'true'); el.dataset.style = 'accent'; el.dataset.shape = 'blobs'; el.innerHTML = '<i></i><i></i><i></i><i></i><i></i>'; el.style.setProperty('--bgfx-o', '0.60'); el.style.setProperty('--bgfx-sp', '1'); document.body.insertBefore(el, document.body.firstChild); }
      const cs = getComputedStyle(root), g = n => cs.getPropertyValue(n).trim(), bg = rgb(g('--bg'));
      el.style.setProperty('--amax', String(amax({ bg: g('--bg'), text: g('--text'), muted: g('--muted'), acc: g('--acc') })));
      root.classList.add('bgfx'); root.classList.toggle('bgfx-light', !!bg && lum(bg) > 0.35); root.classList.toggle('bgfx-still', reduced());
    }
    for (const b of document.querySelectorAll('[data-bgtoggle]')) { b.setAttribute('aria-pressed', String(on)); b.textContent = low() ? 'Animated background: off (low-resource mode)' : on ? 'Animated background: on' : 'Animated background: off'; }
  }
  document.addEventListener('opentick-look', paint); // (a theme or low-resource choice: the colours the shapes must stay readable on may have changed)
  document.addEventListener('visibilitychange', () => root.classList.toggle('bgfx-paused', document.hidden)); // no animation work while nobody can see it
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-bgtoggle]'); if (!b) return; on = !on; store(on ? 'on' : 'off'); paint(); });
  for (const q of ['(prefers-reduced-motion: reduce)', '(prefers-color-scheme: dark)']) { try { const mq = window.matchMedia(q); (mq.addEventListener ? mq.addEventListener.bind(mq, 'change') : mq.addListener.bind(mq))(paint); } catch (e) { /* no matchMedia */ } }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', paint); else paint();
  window.addEventListener('load', paint); // (the style sheet is certainly there now, so the colours it gives are the final ones)
})();
