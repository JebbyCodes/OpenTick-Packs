#!/usr/bin/env node
// Icon packs from a folder of SVG files. An icon pack with 40 drawings is awkward to write as one JSON file, so it can be kept as a folder and compiled:
//
//   sources/<pack-id>/pack.json                     the pack's details and its icon sets, without the drawings (same keys as a pack file; "icons" lists each set's key, name, style, weight, round, viewBox)
//   sources/<pack-id>/<set-key>/replace/<name>.svg  an icon of OpenTick's own, redrawn
//   sources/<pack-id>/<set-key>/add/<name>.svg      a new icon for the pickers
//
//   node scripts/icons-compile.mjs            writes packs/<pack-id>.json for every folder in sources/
//   node scripts/icons-compile.mjs --check    changes nothing; fails if a packs/<pack-id>.json is not what its folder compiles to (the checks run this)
//
// What is compiled is what gets reviewed and published (packs/<id>.json); the folder is the way to work on it. The drawings are copied as written (one line each);
// OpenTick reads them with its own strict SVG reader, and the library's checks run that same reader, so anything it would cut is reported.
import { readFileSync, writeFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from './lib/app.mjs';

const oneLine = s => String(s).replace(/<\?xml[\s\S]*?\?>/g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/<!DOCTYPE[^>]*>/gi, '').replace(/\s+/g, ' ').replace(/>\s+</g, '><').trim();
const dirs = p => (existsSync(p) ? readdirSync(p).filter(n => statSync(join(p, n)).isDirectory()).sort() : []);

// -> [{ id, file: 'packs/<id>.json', text }]
export function compileAll(root = ROOT) {
  const out = [], base = join(root, 'sources');
  for (const id of dirs(base)) {
    const dir = join(base, id), metaFile = join(dir, 'pack.json');
    if (!existsSync(metaFile)) throw new Error(`sources/${id}/pack.json is missing.`);
    let meta; try { meta = JSON.parse(readFileSync(metaFile, 'utf8')); } catch (e) { throw new Error(`sources/${id}/pack.json is not valid JSON: ${e.message}`); }
    if (meta.id !== id) throw new Error(`sources/${id}/pack.json says id "${meta.id}"; the folder and the id must match.`);
    const sets = (Array.isArray(meta.icons) ? meta.icons : []).map(set => {
      const key = set && set.key; if (!/^[a-z0-9][a-z0-9-]{0,23}$/.test(String(key))) throw new Error(`sources/${id}/pack.json: an icon set needs a "key" of lower-case letters, digits and hyphens.`);
      const made = { ...set, replace: {}, add: {} };
      for (const part of ['replace', 'add']) {
        const folder = join(dir, key, part); if (!existsSync(folder)) continue;
        for (const f of readdirSync(folder).sort()) { if (!f.endsWith('.svg')) throw new Error(`sources/${id}/${key}/${part}/${f}: only .svg files belong here.`); made[part][f.slice(0, -4)] = oneLine(readFileSync(join(folder, f), 'utf8')); }
      }
      if (!Object.keys(made.replace).length) delete made.replace; if (!Object.keys(made.add).length) delete made.add;
      return made;
    });
    out.push({ id, file: `packs/${id}.json`, text: JSON.stringify({ ...meta, icons: sets }, null, 2) + '\n' });
  }
  return out;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const check = process.argv.includes('--check'); let bad = 0;
  try {
    const all = compileAll();
    for (const { file, text } of all) {
      const path = join(ROOT, file), now = existsSync(path) ? readFileSync(path, 'utf8') : null;
      if (check) { if (now !== text) { bad++; console.error(`✗ ${file} is not what sources/${file.slice(6, -5)}/ compiles to. Run: node scripts/icons-compile.mjs`); } else console.log(`✓ ${file}`); }
      else { writeFileSync(path, text); console.log(`${now === text ? '=' : '+'} ${file}`); }
    }
    if (!all.length) console.log('There is no sources/ folder with icon packs.');
  } catch (e) { console.error(e.message); process.exit(1); }
  if (bad) process.exit(1);
}
