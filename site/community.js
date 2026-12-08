/* Ratings, reviews, signing in and problem reports on the library website: the part of the page that talks to the library service (docs/service.md).
   It is only started when the library publishes a service address. Nothing here is needed to browse, search, read or download a pack.
   Everything that comes from the service is shown as text, never as markup. Signing in is by pairing a device: the page shows a short code, OpenTick (which holds a key made on the
   person's device) confirms it, and the page is handed a session. There is no password, no e-mail address and no sign-in through a sync provider. */
(() => {
  'use strict';
  const CATEGORIES = [['bug', 'Something does not work'], ['broken', 'It is broken or will not add'], ['docs', 'The words or instructions are wrong'], ['compat', 'It does not work with my version or device'], ['security', 'It does something dangerous (security)'], ['harmful', 'It is harmful or against the rules'], ['other', 'Something else']];
  const REASONS = [['spam', 'Spam or advertising'], ['abuse', 'Rude or abusive'], ['malicious', 'Dangerous or misleading'], ['other', 'Something else']];
  const POLL_MS = 2500;
  const semver = v => String(v || '').split('.').map(n => parseInt(n, 10) || 0);
  const newer = (a, b) => { const x = semver(a), y = semver(b); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; }; // is a newer than b

  function create({ h, $, state, svc, plural, refresh, onRatings }) {
    const dlg2 = $('#dlg2'), body2 = $('#dlg2-body'), acct = $('#acct');
    let pair = null; // { timer, cancelled } while a code is waiting
    const stop = () => { if (pair) { pair.cancelled = true; clearTimeout(pair.timer); pair = null; } };
    dlg2.addEventListener('close', stop);
    dlg2.addEventListener('click', e => { if (e.target === dlg2) dlg2.close(); });
    const modal = (title, ...kids) => { body2.replaceChildren(h('div', { class: 'd' }, h('button', { type: 'button', class: 'close', text: 'Close', onclick: () => dlg2.close() }), h('h2', { id: 'dlg2-title', text: title }), ...kids)); if (!dlg2.open) dlg2.showModal(); };
    const alertBox = () => { const p = h('p', { class: 'note bad', role: 'alert' }); p.hidden = true; return p; };
    const say = (box, msg) => { box.hidden = !msg; box.textContent = msg || ''; };
    const stars = n => h('span', { class: 'stars' }, h('span', { 'aria-hidden': 'true', text: '★'.repeat(n) + '☆'.repeat(5 - n) }), h('span', { class: 'sr', text: `${n} out of 5` }));
    const nameOf = (kind, id) => { const p = state.packs.find(q => q.id === id && q.kind === kind); return p ? p.name : id; };
    const when = at => (at ? new Date(at).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '');

    /* ---------- who is signed in, and what the library knows of their devices ---------- */
    function installedOf(p) { // the version on one of the person's devices, or ''
      const list = state.me && state.me.installed[p.kind === 'bundle' ? 'bundles' : 'packs']; const hit = list && list.find(x => x.id === p.id); return hit ? hit.version || '?' : '';
    }
    const repaintForms = () => { for (const b of document.querySelectorAll('.reviews')) b.dispatchEvent(new CustomEvent('opentick-account')); }; // (a window that is open shows the right form after signing in or out)
    function paintAccount() { repaintForms(); acct.hidden = false; acct.textContent = state.me ? (state.me.name ? 'Signed in: ' + state.me.name : 'Signed in') : 'Sign in'; acct.setAttribute('aria-haspopup', 'dialog'); }
    function signedOutLocally(why) { OTService.store.clear(); svc.setToken(''); state.me = null; paintAccount(); refresh(); return why; }
    async function loadMe() {
      if (!svc.signedIn) { state.me = null; paintAccount(); refresh(); return false; }
      const r = await svc.me(); if (r.ok) { state.me = r; paintAccount(); refresh(); return true; }
      if (r.status === 401) signedOutLocally(); else { paintAccount(); } // (a service that is only down for a moment does not sign the person out)
      return false;
    }
    async function restore() { const s = OTService.store.load(); if (s) svc.setToken(s.token); await loadMe(); }

    /* ---------- the sign-in and account window ---------- */
    function openAccount() { stop(); if (state.me) accountView(); else signInView(); }
    function signInView() {
      const err = alertBox(), name = h('input', { type: 'text', maxlength: '30', autocomplete: 'off', id: 'pname' }), keep = h('input', { type: 'checkbox', id: 'pkeep' });
      const go = h('button', { type: 'button', class: 'btn pri', text: 'Get a code', onclick: async () => { go.disabled = true; say(err, ''); const r = await svc.pairStart(name.value.trim()); go.disabled = false; if (!r.ok) return say(err, r.status === 429 ? 'Too many tries just now. Wait a few minutes and try again.' : r.error || 'Could not get a code.'); codeView(r, keep.checked); } });
      modal('Sign in', h('p', {}, 'Signing in is only for rating packs and for seeing which packs you already have. ', h('b', { text: 'You never need it to browse or download.' })),
        h('p', {}, 'There is no password and no e-mail address. You sign in with OpenTick: this page shows a short code, you confirm it in the app, and OpenTick proves with a key that was made on your device that it is you. The website learns a random id, the name you choose, and, only if you switch it on in OpenTick, which library packs are on your devices. It never receives your tasks, notes, sync login or passphrase. ', h('a', { href: 'docs/service.html', text: 'Exactly what is kept' }), '.'),
        h('label', { class: 'fld' }, h('span', { text: 'Name shown on your reviews (optional, up to 30 letters)' }), name),
        h('label', { class: 'chk' }, keep, ' Keep me signed in on this browser (otherwise only until you close it)'), err, h('div', { class: 'btns' }, go));
    }
    function codeView(r, keep) {
      const err = alertBox(), wait = h('p', { class: 'note', role: 'status', text: 'Waiting for OpenTick…' });
      modal('Confirm in OpenTick', h('p', { text: 'Open OpenTick on the device you want to link and type this code, or press the button if OpenTick is installed on this device.' }),
        h('div', { class: 'code' }, h('strong', { id: 'paircode', text: r.code }), h('a', { class: 'btn', href: r.link, text: 'Open in OpenTick' }), h('small', { text: 'In OpenTick: Settings → Sections & packs → Library account → Link this device. The code works once and for 10 minutes.' })),
        wait, err, h('div', { class: 'btns' }, h('button', { type: 'button', class: 'btn', text: 'Cancel', onclick: () => { stop(); signInView(); } })));
      const me = { cancelled: false, timer: 0 }; pair = me; const until = Date.now() + r.expires * 1000;
      const tick = async () => {
        if (me.cancelled) return; const s = await svc.pairStatus(r.code, r.poll); if (me.cancelled) return;
        if (s.ok && s.status === 'done') { const saved = OTService.store.save(s.session, keep); svc.setToken(s.session); pair = null; await loadMe(); if (!saved) state.noStore = true; return accountView(true); }
        if (s.ok && s.status === 'pending' && Date.now() < until) { me.timer = setTimeout(tick, POLL_MS); return; }
        if (s.ok) { wait.textContent = ''; say(err, 'The code ran out. Get a new one.'); return; }
        if (s.status === 429) { me.timer = setTimeout(tick, 15000); return; }
        say(err, s.error || 'Something went wrong while waiting.'); wait.textContent = '';
      };
      me.timer = setTimeout(tick, POLL_MS);
    }
    function accountView(fresh) {
      const m = state.me; if (!m) return signInView();
      const err = alertBox(), ok = h('p', { class: 'note', role: 'status' }), nm = h('input', { type: 'text', maxlength: '30', value: m.name, id: 'aname', autocomplete: 'off' });
      const save = h('button', { type: 'button', class: 'btn', text: 'Save name', onclick: async () => { say(err, ''); const r = await svc.rename(nm.value.trim()); if (!r.ok) return say(err, r.error); await loadMe(); accountView(); } });
      const devices = h('ul', { class: 'parts' }, m.devices.map(d => h('li', {}, h('b', { text: d.label || 'A device' }), h('button', { type: 'button', class: 'btn', text: 'Unlink', onclick: async () => { say(err, ''); const r = await svc.unlinkDevice(d.id); if (!r.ok) return say(err, r.error); await loadMe(); accountView(); } }), h('small', { text: d.last ? 'Last used ' + when(d.last) : '' }))));
      const inst = m.installed.packs.length + m.installed.bundles.length;
      const mine = m.reviews.length ? h('ul', { class: 'parts' }, m.reviews.map(r => h('li', {}, h('b', { text: nameOf(r.kind, r.id) }), stars(r.stars), h('small', { text: r.status === 'held' ? 'Waiting for a person to look at it (it has a link or repeated text)' : r.status === 'removed' ? 'Removed by a moderator' : r.comment.slice(0, 120) })))) : h('p', { class: 'note', text: 'You have not rated anything yet.' });
      const del = h('button', { type: 'button', class: 'btn', text: 'Delete my account', onclick: () => { del.hidden = true; sure.hidden = false; } });
      const sure = h('span', { class: 'sure' }, h('b', { text: 'This deletes your account, your reviews and the links to your devices, now. ' }), h('button', { type: 'button', class: 'btn pri', text: 'Yes, delete everything', onclick: async () => { const r = await svc.deleteAccount(); if (!r.ok) return say(err, r.error); signedOutLocally(); dlg2.close(); } }), h('button', { type: 'button', class: 'btn', text: 'Keep it', onclick: () => { sure.hidden = true; del.hidden = false; } })); sure.hidden = true;
      modal('Your library account', fresh ? h('p', { class: 'note', role: 'status', text: 'Signed in. Thank you for confirming in OpenTick.' }) : null,
        h('p', {}, 'Signed in as ', h('b', { text: m.name || 'a reader with no name' }), '.'), h('label', { class: 'fld' }, h('span', { text: 'Name shown on your reviews' }), nm), h('div', { class: 'btns' }, save), ok,
        h('h3', { text: 'Linked devices' }), m.devices.length ? devices : h('p', { class: 'note', text: 'No device linked.' }),
        h('p', { class: 'note', text: inst ? `${plural(m.installed.packs.length, 'pack')} and ${plural(m.installed.bundles.length, 'bundle')} from the library on your devices are marked on the cards.` : 'Nothing is shared yet. To mark the packs you already have, turn on “Share installed packs” in OpenTick (Settings → Sections & packs → Library account).' }),
        h('h3', { text: 'Your ratings' }), mine, err,
        h('div', { class: 'btns' }, h('button', { type: 'button', class: 'btn', text: 'Sign out', onclick: async () => { await svc.logout(); signedOutLocally(); dlg2.close(); } }), del, sure));
      if (fresh && state.noStore) ok.textContent = 'This browser would not keep the sign-in, so you will need to sign in again after you reload.';
    }
    acct.addEventListener('click', openAccount);

    /* ---------- ratings and reviews of one pack ---------- */
    function reviewsBlock(p) {
      const sum = h('p', { class: 'rv-sum', role: 'status', text: 'Loading ratings…' }), list = h('ul', { class: 'rvs' }), more = h('button', { type: 'button', class: 'btn', text: 'Show more reviews' }), box = h('section', { class: 'reviews', 'aria-label': 'Ratings and reviews' }, h('h3', { text: 'Ratings and reviews' }), sum, list, more);
      more.hidden = true; let next = null, flash = '';
      const mineNow = () => (state.me && state.me.reviews.find(r => r.kind === p.kind && r.id === p.id)) || null;
      const form = h('div', { class: 'rvform' }); box.append(form);
      function paintForm() {
        form.replaceChildren(); if (!state.me) return form.append(h('p', { class: 'note' }, h('button', { type: 'button', class: 'linkbtn', text: 'Sign in', onclick: openAccount }), ' to rate this ' + p.kind + '. Reading and downloading never need it.'));
        const have = mineNow(), err = alertBox(), msg = h('p', { class: 'note', role: 'status', text: flash }); let pick = have ? have.stars : 0;
        const row = h('div', { class: 'pick', role: 'group', 'aria-label': 'Your rating' }); const paint = () => row.replaceChildren(...[1, 2, 3, 4, 5].map(n => h('button', { type: 'button', class: 'star', 'aria-pressed': String(pick === n), 'aria-label': `${n} out of 5`, text: n <= pick ? '★' : '☆', onclick: () => { pick = n; paint(); } }))); paint();
        const text = h('textarea', { rows: '3', maxlength: '1000', 'aria-label': 'Your comment (optional)', placeholder: 'A comment is optional. Plain text only; links are not allowed.' }); text.value = have ? have.comment : '';
        const send = h('button', { type: 'button', class: 'btn pri', text: have ? 'Update my review' : 'Post my review', onclick: async () => {
          say(err, ''); flash = ''; msg.textContent = ''; if (!pick) return say(err, 'Pick 1 to 5 stars first.'); send.disabled = true; const r = await svc.putReview(p.kind, p.id, pick, text.value.trim()); send.disabled = false;
          if (r.status === 401) { signedOutLocally(); return paintForm(); } if (!r.ok) return say(err, r.status === 429 ? 'You have posted a lot just now. Try again later.' : r.error);
          flash = r.status === 'held' ? r.note || 'Your review is waiting for a person to look at it.' : 'Thank you. Your review is up.'; await loadMe(); await onRatings(); await reload(); } });
        const del = have ? h('button', { type: 'button', class: 'btn', text: 'Delete my review', onclick: async () => { const r = await svc.deleteReview(p.kind, p.id); if (!r.ok && r.status !== 404) return say(err, r.error); await loadMe(); await onRatings(); await reload(); } }) : null;
        form.append(h('h4', { text: have ? 'Your review' : 'Rate this ' + p.kind }), row, text, err, h('div', { class: 'btns' }, send, del), msg);
      }
      function item(r) {
        const rep = h('button', { type: 'button', class: 'linkbtn', text: 'Report', 'aria-label': 'Report this review', onclick: () => reportReview(p, r, li, rep) });
        const li = h('li', { class: 'rv' }, h('div', { class: 'rvh' }, stars(r.stars), h('b', { text: r.name }), r.mine ? h('i', { text: 'you' }) : null, h('small', { text: when(r.at) })), r.comment ? h('p', { text: r.comment }) : null, r.mine ? null : h('div', { class: 'rvr' }, rep));
        return li;
      }
      async function reload() { list.replaceChildren(); next = null; await page(); }
      async function page(cursor) {
        const r = await svc.reviews(p.kind, p.id, cursor); if (!box.isConnected) return; // (the window was closed or shows another pack)
        if (!r.ok) { sum.className = 'rv-sum note'; sum.textContent = 'Ratings are unavailable right now.'; more.hidden = true; return; }
        sum.className = 'rv-sum'; sum.replaceChildren(...(r.count ? [h('b', { text: '★ ' + r.average }), ` ${plural(r.count, 'rating')}`] : ['No ratings yet. Be the first.'])); if (r.count) sum.setAttribute('title', 'The plain average of the ratings that are showing');
        list.append(...r.reviews.map(item)); next = r.next; more.hidden = !next;
      }
      more.addEventListener('click', () => page(next));
      paintForm(); page();
      box.addEventListener('opentick-account', paintForm);
      return box;
    }
    function reportReview(p, r, li, btn) {
      btn.hidden = true; const err = alertBox(), sel = h('select', { 'aria-label': 'Why' }, REASONS.map(([v, t]) => h('option', { value: v, text: t }))), note = h('input', { type: 'text', maxlength: '300', 'aria-label': 'A note (optional)', placeholder: 'A note (optional)' });
      const out = h('div', { class: 'rvreport' }, sel, note, h('button', { type: 'button', class: 'btn', text: 'Send report', onclick: async () => { const x = await svc.reportReview(p.kind, p.id, r.rid, sel.value, note.value.trim()); if (!x.ok) return say(err, x.status === 429 ? 'Too many reports just now. Try again later.' : x.error); out.replaceChildren(h('span', { class: 'note', role: 'status', text: 'Thank you. A review that several people report is hidden until a person has looked at it.' })); } }), h('button', { type: 'button', class: 'linkbtn', text: 'Cancel', onclick: () => { out.remove(); btn.hidden = false; } }), err);
      li.append(out);
    }

    /* ---------- report a problem with a pack or bundle ---------- */
    function reportButton(p) {
      return h('button', { type: 'button', class: 'btn', text: 'Report a problem', onclick: () => reportView(p) });
    }
    function reportView(p) {
      stop(); const err = alertBox(), sel = h('select', { id: 'rcat' }, CATEGORIES.map(([v, t]) => h('option', { value: v, text: t }))), desc = h('textarea', { rows: '5', maxlength: '2000', id: 'rdesc', placeholder: 'What happened, and what did you expect? Please leave out passwords and private information.' });
      const sec = h('p', { class: 'note warn' }); sec.hidden = true; sec.append('A security report is not made public. It is kept privately for the maintainers. Please also use ', h('a', { href: 'https://github.com/JebbyCodes/OpenTick-Packs/security/advisories/new', rel: 'noopener', text: 'GitHub’s private vulnerability reporting' }), ', which lets us answer you.');
      sel.addEventListener('change', () => { sec.hidden = sel.value !== 'security'; });
      const send = h('button', { type: 'button', class: 'btn pri', text: 'Send the report', onclick: async () => {
        say(err, ''); send.disabled = true; const r = await svc.report({ kind: p.kind, id: p.id, version: p.version, category: sel.value, description: desc.value.trim() }); send.disabled = false;
        if (!r.ok) return say(err, r.status === 429 ? 'You have sent a few reports just now. Please try again later.' : r.error);
        const msg = r.private ? ['Thank you. This report was kept private. ', r.advisory ? h('a', { href: r.advisory, rel: 'noopener', text: 'Please also report it on GitHub' }) : null, '.'] : r.duplicate ? ['This was already reported today. Thank you.'] : r.queued ? ['Thank you. The report is saved and will be passed on shortly.'] : ['Thank you. The report is public on GitHub: ', r.url ? h('a', { href: r.url, rel: 'noopener', text: 'issue #' + r.issue }) : 'it has been created', '.'];
        modal('Report sent', h('p', { role: 'status' }, ...msg), h('div', { class: 'btns' }, h('button', { type: 'button', class: 'btn', text: 'Close', onclick: () => dlg2.close() })));
      } });
      modal('Report a problem with ' + p.name, h('p', { class: 'note', text: `${p.kind === 'bundle' ? 'Bundle' : 'Pack'} ${p.name}${p.version ? ' ' + p.version : ''}. Nothing about you, your data or your device is sent: only what you write below. Reports other than security ones become public issues in this library’s GitHub.` }),
        h('label', { class: 'fld' }, h('span', { text: 'What kind of problem?' }), sel), sec, h('label', { class: 'fld' }, h('span', { text: 'Tell us more (optional)' }), desc), err, h('div', { class: 'btns' }, send));
    }

    return { reviewsBlock, reportButton, installedOf, restore, loadMe, paintAccount, openAccount, newer, repaintForms };
  }
  window.OTCommunity = Object.freeze({ create, newer });
})();
