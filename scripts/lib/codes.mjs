// A pack's CODE: 8 letters and digits written XXXX-XXXX, worked out from the pack's id (so it never changes and needs no list to hand them out).
// The alphabet leaves out I, L, O and U, so nothing looks like anything else; OpenTick reads O as 0 and I or L as 1 when someone types one.
// DO NOT CHANGE THIS FILE'S RESULTS: every code that has been shared would stop working. test/codes.test.mjs checks fixed examples for packs and for bundles.
import { createHash } from 'node:crypto';
export const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const encode = seed => {
  const digest = createHash('sha256').update(seed).digest();
  let n = 0n; for (const b of digest.subarray(0, 5)) n = (n << 8n) | BigInt(b); // 40 bits -> 8 characters of 5 bits
  let s = ''; for (let i = 0; i < 8; i++) { s = ALPHABET[Number(n & 31n)] + s; n >>= 5n; }
  return s.slice(0, 4) + '-' + s.slice(4);
};
export const codeFor = id => encode('opentick-pack:' + id);
// A bundle's code is made the same way from its own id, with its own prefix, so a bundle and a pack can never be mistaken for each other (and one code opens one thing).
export const codeForBundle = id => encode('opentick-bundle:' + id);
export const CODE_RE = /^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/;
