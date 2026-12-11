// Snatch URL - value-inspect.js
//
// What a value really is, peeled one layer at a time: percent-encoding, then
// base64, then JSON, plus a JWT and a nested URL recognised on the way. The
// popup asks for `plainText(raw, decode)` to get the most human form of a
// value for "Copy decoded".
//
// Read-only: an edit re-encodes just the percent layer (see url-model.js);
// re-packing an edited JSON body back into base64 is not built.

import { decodeQueryPart } from './url-model.js';

// Long enough that a plain word is unlikely to qualify, and only the base64
// and base64url alphabets.
const B64 = /^[A-Za-z0-9+/_-]{12,}={0,2}$/;

function tryBase64(s) {
  if (!B64.test(s)) return null;
  try {
    const decoded = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
    // Only call it base64 if what comes out is plausible text.
    if (decoded.length < 4) return null;
    if (!/^[\x09\x0a\x0d\x20-\x7e]+$/.test(decoded)) return null;
    return decoded;
  } catch {
    return null;
  }
}

function tryJson(s) {
  const t = s.trim();
  if (!/^[[{]/.test(t)) return null;
  try {
    return JSON.stringify(JSON.parse(t), null, 2);
  } catch {
    return null;
  }
}

const NESTED_URL = /^https?:\/\/\S+$/i;

/**
 * The most human form of a value: percent-decoded, then (if it looks like
 * one) read as a nested URL, a JWT's header + payload, base64, or JSON.
 * Decoding never throws; a layer that does not apply is skipped.
 *
 * The percent step decodes the way the part's own section does: a query part
 * reads `+` as a space, a path segment or fragment keeps it a plus. Pass
 * `safeDecode` for those.
 *
 * @param {string} raw
 * @param {(raw: string) => string} [decode]
 * @returns {string}
 */
export function plainText(raw, decode = decodeQueryPart) {
  let current = decode(raw);

  if (NESTED_URL.test(current.trim())) return current;

  const jwtParts = current.split('.');
  if (jwtParts.length === 3) {
    const head = tryBase64(jwtParts[0]);
    const body = tryBase64(jwtParts[1]);
    if (head && body && tryJson(head) && tryJson(body)) {
      return [tryJson(head), tryJson(body)].join('\n---\n');
    }
  }

  const b64 = tryBase64(current);
  if (b64) current = b64;

  const json = tryJson(current);
  if (json) current = json;

  return current;
}
