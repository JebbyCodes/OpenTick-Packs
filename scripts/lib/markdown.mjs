// A small Markdown reader for the pages of the website (docs/, legal/): headings, paragraphs, lists (nested), tables, quotes, fenced code, rules, and the inline
// `code`, **bold**, *italic* and [links](…). It exists so that the documentation is written once, as ordinary Markdown that GitHub shows too, and is also a page of the
// website without a build tool or a dependency. Raw HTML in the text is never passed through: every `<` is shown as text. A link may only be http(s), mailto, a page
// of this site or an #anchor.
export const escHtml = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const slugOf = s => String(s).toLowerCase().replace(/<[^>]*>/g, '').replace(/[`*_]/g, '').replace(/[^\p{L}\p{N}\s-]/gu, '').trim().replace(/\s+/g, '-').replace(/-+/g, '-');
const safeHref = (h, linkFn) => { const u = linkFn ? linkFn(h) : h; return /^(https?:\/\/[^\s<>"]+|mailto:[^\s<>"]+|#[\w-]*|[\w./-]+(#[\w.-]*)?)$/i.test(u) ? u : '#'; };
export function inline(src, linkFn) {
  const codes = [], keep = h => { codes.push(h); return `\u0000${codes.length - 1}\u0000`; };
  let s = String(src).replace(/(`+)([\s\S]*?[^`])\1(?!`)/g, (m, a, c) => keep(`<code>${escHtml(c.trim())}</code>`)); // code first: nothing inside it is read as Markdown
  s = s.replace(/\\([\\`*_{}\[\]()#+\-.!|<>~])/g, (m, c) => keep(escHtml(c)));
  s = escHtml(s);
  s = s.replace(/\[([^\]]+)\]\(([^()\s]*(?:\([^()\s]*\)[^()\s]*)*)(?:\s+&quot;([^&]*)&quot;)?\)/g, (m, t, h, title) => { const href = safeHref(h.replace(/&amp;/g, '&'), linkFn), ext = /^https?:/i.test(href); return `<a href="${escHtml(href)}"${title ? ` title="${title}"` : ''}${ext ? ' rel="noopener"' : ''}>${t}</a>`; });
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[^\w*])\*([^*\s][^*]*?)\*(?![\w*])/g, '$1<em>$2</em>').replace(/(^|[^\w])_([^_\s][^_]*?)_(?![\w])/g, '$1<em>$2</em>');
  return s.replace(/\u0000(\d+)\u0000/g, (m, i) => codes[+i]);
}
const cells = line => { let t = line.trim(); if (t.startsWith('|')) t = t.slice(1); if (t.endsWith('|') && !t.endsWith('\\|')) t = t.slice(0, -1); const out = []; let cur = ''; for (let i = 0; i < t.length; i++) { if (t[i] === '\\' && t[i + 1] === '|') { cur += '|'; i++; } else if (t[i] === '|') { out.push(cur.trim()); cur = ''; } else cur += t[i]; } out.push(cur.trim()); return out; };
const isRule = l => /^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(l), isFence = l => /^\s*(```|~~~)/.test(l), listItem = l => /^(\s*)([-*+]|\d+[.)])\s+(.*)$/.exec(l), isTableSep = l => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/.test(l);
// -> { html, title, headings: [{ level, id, text }], description }
export function render(md, { linkFn } = {}) {
  const lines = String(md).replace(/\r\n?/g, '\n').split('\n'), out = [], heads = [], ids = new Map(); let title = '', description = '', i = 0;
  const inl = t => inline(t, linkFn);
  const uniq = base => { let id = base || 'section', n = ids.get(id) || 0; ids.set(id, n + 1); return n ? `${id}-${n}` : id; };
  function list(indent) { // a list whose items start at `indent`
    const first = listItem(lines[i]), ordered = /\d/.test(first[2]), tag = ordered ? 'ol' : 'ul', items = [];
    while (i < lines.length) {
      const m = listItem(lines[i]); if (!m || m[1].length < indent) break; if (m[1].length > indent) break;
      let text = m[3]; i++; let nested = '';
      while (i < lines.length && lines[i].trim() !== '') {
        const n = listItem(lines[i]);
        if (n && n[1].length > indent) nested += list(n[1].length);
        else if (n && n[1].length <= indent) break;
        else if (/^\s+\S/.test(lines[i])) text += ' ' + lines[i].trim(); else break;
        if (nested) { /* the nested list consumed its own lines */ }
      }
      items.push(`<li>${inl(text)}${nested}</li>`);
      if (i < lines.length && lines[i].trim() === '' && i + 1 < lines.length) { const n = listItem(lines[i + 1]); if (n && n[1].length === indent && /\d/.test(n[2]) === ordered) i++; else break; }
    }
    return `<${tag}>${items.join('')}</${tag}>`;
  }
  while (i < lines.length) {
    const l = lines[i];
    if (l.trim() === '') { i++; continue; }
    if (/^\s*<!--/.test(l)) { while (i < lines.length && !/-->/.test(lines[i])) i++; i++; continue; }
    if (isFence(l)) { const f = /^\s*(```|~~~)\s*([\w-]*)/.exec(l); const code = []; i++; while (i < lines.length && !new RegExp('^\\s*' + f[1]).test(lines[i])) code.push(lines[i++]); i++; out.push(`<pre><code${f[2] ? ` class="lang-${escHtml(f[2])}"` : ''}>${escHtml(code.join('\n'))}\n</code></pre>`); continue; }
    const h = /^(#{1,4})\s+(.+?)\s*#*\s*$/.exec(l);
    if (h) { const level = h[1].length, text = h[2].trim(), id = uniq(slugOf(text)); if (level === 1 && !title) title = text.replace(/[`*_]/g, ''); else if (level > 1) heads.push({ level, id, text: text.replace(/[`*_]/g, '') }); out.push(level === 1 ? `<h1>${inl(text)}</h1>` : `<h${level} id="${id}">${inl(text)}<a class="anchor" href="#${id}" aria-label="Link to this heading">#</a></h${level}>`); i++; continue; }
    if (isRule(l)) { out.push('<hr>'); i++; continue; }
    if (/^\s*>/.test(l)) { const q = []; while (i < lines.length && /^\s*>/.test(lines[i])) q.push(lines[i++].replace(/^\s*>\s?/, '')); out.push(`<blockquote>${render(q.join('\n'), { linkFn }).html}</blockquote>`); continue; }
    if (l.includes('|') && i + 1 < lines.length && isTableSep(lines[i + 1])) {
      const head = cells(l), al = cells(lines[i + 1]).map(c => (/^:-+:$/.test(c) ? 'center' : /-+:$/.test(c) ? 'right' : '')); i += 2; const rows = [];
      while (i < lines.length && lines[i].trim() !== '' && lines[i].includes('|')) rows.push(cells(lines[i++]));
      const td = (t, c, k) => `<${t}${al[k] ? ` style="text-align:${al[k]}"` : ''}>${inl(c)}</${t}>`;
      out.push(`<div class="tw"><table><thead><tr>${head.map((c, k) => td('th', c, k)).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${head.map((_, k) => td('td', r[k] || '', k)).join('')}</tr>`).join('')}</tbody></table></div>`); continue;
    }
    if (listItem(l)) { out.push(list(listItem(l)[1].length)); continue; }
    const para = [l.trim()]; i++;
    while (i < lines.length && lines[i].trim() !== '' && !isFence(lines[i]) && !/^#{1,4}\s/.test(lines[i]) && !listItem(lines[i]) && !/^\s*>/.test(lines[i]) && !isRule(lines[i]) && !(lines[i].includes('|') && i + 1 < lines.length && isTableSep(lines[i + 1]))) para.push(lines[i++].trim());
    const text = para.join(' '); if (!description && title) description = text.replace(/[`*_]|\[([^\]]*)\]\([^)]*\)/g, '$1').slice(0, 200); out.push(`<p>${inl(text)}</p>`);
  }
  return { html: out.join('\n'), title, headings: heads, description };
}
