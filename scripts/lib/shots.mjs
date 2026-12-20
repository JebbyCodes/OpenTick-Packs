// What a folder of screenshots holds (scripts/screenshots.mjs made it), as the rows of the index want it: { <pack or bundle id>: [{ id, name, kind }] }.
// Only pictures that exist and are not empty, with ids and names that are safe to put in an address and in a page. (Kept apart from screenshots.mjs so building the website
// does not need a browser.)
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
export const LOOK_ID = /^(dark|light|glass|theme-[0-3])$/;
export function readShots(dir) {
  const out = {}; if (!dir || !existsSync(join(dir, 'manifest.json'))) return out;
  let m; try { m = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')); } catch (e) { return out; }
  for (const [id, it] of Object.entries((m && m.items) || {})) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) || !it || !Array.isArray(it.looks)) continue;
    const ok = it.looks.filter(l => l && LOOK_ID.test(l.id) && existsSync(join(dir, id, l.id + '.jpg')) && statSync(join(dir, id, l.id + '.jpg')).size > 500);
    if (ok.length) out[id] = ok.map(l => ({ id: l.id, name: String(l.name || l.id).replace(/[\u0000-\u001f]/g, ' ').slice(0, 40), kind: l.kind === 'pack' ? 'pack' : 'app' }));
  }
  return out;
}

