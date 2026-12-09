// Image URL & Markdown image syntax parser, direct fetcher with public CORS proxy fallback,
// and in-memory image data-URL cache.
// Pure parsing helpers work in Node unit tests without a DOM; fetching/decoding supports
// injectable fetch/decode implementations for deterministic unit testing.

import { splitTex } from './texsplit.js';

export const DEFAULT_PROXY_ORIGIN = 'https://wsrv.nl/';
export const DEFAULT_FETCH_TIMEOUT_MS = 12000;
export const MAX_RASTER_DIMENSION_PX = 1800;

/** @type {Map<string, { ok: true, url: string, dataUrl: string, width: number, height: number, viaProxy: boolean }>} */
const resolvedImageCache = new Map();

/**
 * Clears the in-memory resolved image cache.
 */
export function clearImageCache() {
  resolvedImageCache.clear();
}

/**
 * Returns a cached resolved image entry if present.
 * @param {string} url
 */
export function getCachedImage(url) {
  return resolvedImageCache.get(url) || null;
}

/**
 * Checks if a string is a `data:image/...` URL without whitespace.
 * @param {string} str
 * @returns {boolean}
 */
export function isDataImageUrl(str) {
  if (typeof str !== 'string') return false;
  const s = str.trim();
  if (!s || /\s/.test(s)) return false;
  return /^data:image\/[a-zA-Z0-9+.-]+(?:;[^,]*)?,/i.test(s);
}

/**
 * Checks if a string is a valid single `http://` or `https://` URL without whitespace.
 * @param {string} str
 * @returns {boolean}
 */
export function isHttpUrl(str) {
  if (typeof str !== 'string') return false;
  const s = str.trim();
  if (!s || /\s/.test(s)) return false;
  if (!/^https?:\/\/\S+$/i.test(s)) return false;
  try {
    const u = new URL(s);
    return (u.protocol === 'http:' || u.protocol === 'https:') && Boolean(u.hostname);
  } catch {
    return false;
  }
}

/**
 * Checks if a string is an internal `zip://...` virtual image URL.
 * @param {string} str
 * @returns {boolean}
 */
export function isZipImageUrl(str) {
  if (typeof str !== 'string') return false;
  const s = str.trim();
  return /^zip:\/\/\S+$/i.test(s);
}

/**
 * Checks if a URL string has a supported image URL scheme (`http:`, `https:`, or `data:image/`).
 * @param {string} str
 * @returns {boolean}
 */
export function isSupportedImageUrl(str) {
  return isHttpUrl(str) || isDataImageUrl(str);
}

/**
 * Checks if a trimmed single-token cell looks like a bare local image filename/path
 * (e.g. `apple.jpg`, `photos/diagram.png`, `IMG_001.HEIC`) rather than ordinary prose or a URL.
 * @param {string} str
 * @returns {boolean}
 */
export function looksLikeLocalImageFilename(str) {
  if (typeof str !== 'string') return false;
  const s = str.trim();
  if (!s || /\s/.test(s)) return false;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/i.test(s)) return false;
  if (s.startsWith('.')) return false; // Exclude bare extension words like `.png`
  return /^[^\s、。，．！？!?]+\.(?:png|jpe?g|webp|gif|svg|bmp|avif|heic|heif)$/i.test(s);
}

/**
 * Checks whether an HTTP(S) URL is safe and reachable for a public image proxy
 * (excludes localhost, loopback, link-local, and private IPv4/IPv6 addresses).
 * @param {string} urlStr
 * @returns {boolean}
 */
export function canUsePublicProxy(urlStr) {
  if (!isHttpUrl(urlStr)) return false;
  try {
    const u = new URL(urlStr);
    const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (
      host === 'localhost' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.endsWith('.localhost') ||
      host.endsWith('.local') ||
      !host.includes('.')
    ) {
      return false;
    }
    // Private / loopback IPv4 ranges
    const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
    if (ipv4) {
      const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
      if (
        a === 10 ||
        a === 127 ||
        a === 0 ||
        (a === 169 && b === 254) ||
        (a === 192 && b === 168) ||
        (a === 172 && b >= 16 && b <= 31)
      ) {
        return false;
      }
    }
    // Unique-local / link-local IPv6
    if (/^(?:fc|fd|fe80):/i.test(host)) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Builds the public CORS image proxy URL (wsrv.nl) for a target HTTP(S) image URL.
 * @param {string} urlStr
 * @returns {string}
 */
export function buildProxyUrl(urlStr) {
  return `${DEFAULT_PROXY_ORIGIN}?url=${encodeURIComponent(urlStr)}`;
}

/**
 * Parses a Markdown image token `![alt](url)` starting at index `start` (where `s.startsWith('![', start)`).
 * Supports balanced parentheses inside URLs (e.g. Wikimedia URLs like `320px-Apple_(1).jpg`),
 * angle-bracketed URLs `![alt](<url>)`, and optional quoted titles `![alt](url "title")`.
 *
 * Returns `null` when `![...]` is NOT followed by `(` (so text like `Hello![1]` remains plain text).
 *
 * @param {string} s
 * @param {number} start
 * @param {any} [zipIndex=null]
 * @returns {
 *   | { kind: 'image', alt: string, url: string, raw: string, nextIndex: number }
 *   | { kind: 'error', raw: string, message: string, nextIndex: number }
 *   | null
 * }
 */
function parseMarkdownImageAt(s, start, zipIndex = null) {
  // 1. Find matching ']' for alt text
  let i = start + 2;
  let alt = '';
  let closedBracket = -1;
  while (i < s.length) {
    const c = s[i];
    if (c === '\\' && i + 1 < s.length) {
      const next = s[i + 1];
      if (next === ']' || next === '[' || next === '\\') {
        alt += next;
        i += 2;
        continue;
      }
    }
    if (c === ']') {
      closedBracket = i;
      break;
    }
    if (c === '\n' || c === '\r') {
      return null;
    }
    alt += c;
    i++;
  }

  if (closedBracket === -1 || s[closedBracket + 1] !== '(') {
    return null;
  }

  // 2. Parse `(url ...)` starting at `closedBracket + 2`
  const parenStart = closedBracket + 2;
  let p = parenStart;

  // Helper for unclosed error span: stop at newline so subsequent lines still parse
  const unclosedResult = () => {
    let lineEnd = s.indexOf('\n', start);
    if (lineEnd === -1) lineEnd = s.length;
    else if (lineEnd > start && s[lineEnd - 1] === '\r') lineEnd--;
    return {
      kind: 'error',
      raw: s.slice(start, lineEnd),
      message: 'Image error: unclosed_syntax',
      nextIndex: lineEnd,
    };
  };

  while (p < s.length && (s[p] === ' ' || s[p] === '\t')) p++;
  if (p >= s.length || s[p] === '\n' || s[p] === '\r') {
    return unclosedResult();
  }

  let url = '';
  if (s[p] === '<') {
    p++;
    const angleStart = p;
    while (p < s.length && s[p] !== '>' && s[p] !== '\n' && s[p] !== '\r') {
      p++;
    }
    if (p >= s.length || s[p] !== '>') {
      return unclosedResult();
    }
    url = s.slice(angleStart, p).trim().replace(/ /g, '%20');
    p++; // skip '>'
  } else {
    let depth = 0;
    const urlStart = p;
    while (p < s.length) {
      const c = s[p];
      if (c === '\n' || c === '\r') {
        return unclosedResult();
      }
      if (c === '(') {
        depth++;
        p++;
        continue;
      }
      if (c === ')') {
        if (depth > 0) {
          depth--;
          p++;
          continue;
        }
        break;
      }
      if ((c === ' ' || c === '\t') && depth === 0) {
        break;
      }
      p++;
    }
    url = s.slice(urlStart, p).trim();
  }

  // Skip optional whitespace and optional quoted title `"..."` or `'...'`
  while (p < s.length && (s[p] === ' ' || s[p] === '\t')) p++;
  if (p < s.length && (s[p] === '"' || s[p] === "'")) {
    const quote = s[p];
    p++;
    while (p < s.length && s[p] !== quote && s[p] !== '\n' && s[p] !== '\r') {
      if (s[p] === '\\' && p + 1 < s.length) {
        p += 2;
        continue;
      }
      p++;
    }
    if (p >= s.length || s[p] !== quote) {
      return unclosedResult();
    }
    p++; // skip closing quote
    while (p < s.length && (s[p] === ' ' || s[p] === '\t')) p++;
  }

  if (p >= s.length || s[p] !== ')') {
    return unclosedResult();
  }

  const nextIndex = p + 1;
  const raw = s.slice(start, nextIndex);

  if (!url) {
    return {
      kind: 'error',
      raw,
      message: 'Image error: empty_url',
      nextIndex,
    };
  }

  if (isSupportedImageUrl(url) || isZipImageUrl(url)) {
    return {
      kind: 'image',
      alt,
      url,
      raw,
      nextIndex,
    };
  }

  // Has an explicit URI scheme (e.g. javascript:, ftp:, file:) -> unsupported scheme
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(url)) {
    return {
      kind: 'error',
      raw,
      message: 'Image error: unsupported_url',
      nextIndex,
    };
  }

  // Relative / local image filename inside `![alt](photo.jpg)`
  if (zipIndex && typeof zipIndex.lookup === 'function') {
    const entry = zipIndex.lookup(url);
    if (entry) {
      return {
        kind: 'image',
        alt: alt || entry.displayName,
        url: entry.zipUrl,
        raw,
        nextIndex,
      };
    }
    return {
      kind: 'error',
      raw,
      message: 'Image error: zip_missing',
      nextIndex,
    };
  }

  return {
    kind: 'error',
    raw,
    message: 'Image error: local_requires_zip',
    nextIndex,
  };
}

/**
 * Splits a plain-text segment (already outside TeX math delimiters) into
 * text, image (`![alt](url)` or bare ZIP photo filenames), and image syntax error parts.
 * Escaped `\![` becomes literal `![`.
 *
 * @param {string} segment
 * @param {any} [zipIndex=null]
 * @returns {Array<
 *   | { type: 'text', value: string }
 *   | { type: 'image', url: string, alt: string, raw: string }
 *   | { type: 'image-error', value: string, message: string }
 * >}
 */
function splitImagesInText(segment, zipIndex = null) {
  const out = [];
  let buf = '';
  const flush = () => {
    if (!buf) return;
    if (zipIndex && typeof zipIndex.splitTextByKnownFilenames === 'function') {
      for (const part of zipIndex.splitTextByKnownFilenames(buf)) {
        out.push(part);
      }
    } else {
      out.push({ type: 'text', value: buf });
    }
    buf = '';
  };

  let i = 0;
  while (i < segment.length) {
    if (segment.startsWith('\\![', i)) {
      buf += '![';
      i += 3;
      continue;
    }
    if (segment.startsWith('![', i)) {
      const parsed = parseMarkdownImageAt(segment, i, zipIndex);
      if (parsed) {
        flush();
        if (parsed.kind === 'image') {
          out.push({
            type: 'image',
            url: parsed.url,
            alt: parsed.alt,
            raw: parsed.raw,
          });
        } else {
          out.push({
            type: 'image-error',
            value: parsed.raw,
            message: parsed.message,
          });
        }
        i = parsed.nextIndex;
        continue;
      }
    }
    buf += segment[i];
    i++;
  }
  flush();
  return out;
}

/**
 * Protects `$` characters inside Markdown image tokens `![alt](url)` outside math so
 * `splitTex()` never misinterprets a `$` in an image query string as a math delimiter,
 * while leaving `![...]` inside TeX math untouched.
 *
 * Even cleaner: scan left-to-right once for both TeX delimiters and Markdown images!
 *
 * @param {string} text
 * @param {{ zipIndex?: any }} [opts]
 * @returns {{
 *   standaloneImage: boolean,
 *   parts: Array<
 *     | { type: 'text', value: string }
 *     | { type: 'inline' | 'display', value: string }
 *     | { type: 'error', value: string, message: string }
 *     | { type: 'image', url: string, alt: string, raw: string }
 *     | { type: 'image-error', value: string, message: string }
 *   >
 * }}
 */
export function parseFaceContent(text, { zipIndex = null } = {}) {
  const s = String(text ?? '');
  const trimmed = s.trim();
  if (!trimmed) {
    return { standaloneImage: false, parts: [] };
  }

  // 1a. Bare image URL cell (entire cell is a single supported HTTP(S)/data/zip image URL)
  if (!/\s/.test(trimmed) && (isSupportedImageUrl(trimmed) || isZipImageUrl(trimmed))) {
    return {
      standaloneImage: true,
      parts: [{ type: 'image', url: trimmed, alt: '', raw: trimmed }],
    };
  }

  // 1b. Single-line photo filename matching an entry in the uploaded ZIP (supports spaces in filename)
  if (zipIndex && typeof zipIndex.lookup === 'function' && !/[\r\n]/.test(trimmed)) {
    const zipEntry = zipIndex.lookup(trimmed);
    if (zipEntry) {
      return {
        standaloneImage: true,
        parts: [
          {
            type: 'image',
            url: zipEntry.zipUrl,
            alt: zipEntry.displayName,
            raw: trimmed,
          },
        ],
      };
    }
  }

  // 1c. Bare local image filename that wasn't found in ZIP (or uploaded as standalone CSV without ZIP)
  if (looksLikeLocalImageFilename(trimmed)) {
    return {
      standaloneImage: false,
      parts: [
        {
          type: 'image-error',
          value: trimmed,
          message: zipIndex ? 'Image error: zip_missing' : 'Image error: local_requires_zip',
        },
      ],
    };
  }

  // 2. Mixed content: scan Markdown images outside math first by masking valid/invalid
  // `![alt](...)` tokens only when we are outside TeX math delimiters.
  // To guarantee 100% parity with splitTex() on all TeX edge cases, we mask `![...](...)`
  // outside TeX delimiters with ASCII-safe placeholders containing no TeX specials, run splitTex(),
  // and expand the placeholders in the resulting text parts.
  /** @type {Array<{ placeholder: string, token: ReturnType<typeof parseMarkdownImageAt> }>} */
  const masked = [];
  let maskedStr = '';
  let idx = 0;

  while (idx < s.length) {
    const c = s[idx];

    // Skip TeX escapes and math blocks verbatim so `![` inside math is untouched
    if (c === '\\') {
      const n = s[idx + 1];
      if (n === '$' || n === '\\') {
        maskedStr += s.slice(idx, idx + 2);
        idx += 2;
        continue;
      }
      if (s.startsWith('\\![', idx)) {
        // Keep `\![` for splitImagesInText to unescape into literal `![`
        const id = masked.length;
        const placeholder = `\u0000IMGESC_${id}\u0000`;
        masked.push({ placeholder, token: null });
        maskedStr += placeholder;
        idx += 3;
        continue;
      }
      if (n === '(' || n === '[') {
        const closeSeq = n === '(' ? '\\)' : '\\]';
        let j = idx + 2;
        let found = -1;
        while (j < s.length) {
          if (s[j] === '\\') {
            if (s.startsWith(closeSeq, j)) {
              found = j + 2;
              break;
            }
            j += 2;
            continue;
          }
          j++;
        }
        if (found === -1) {
          maskedStr += s.slice(idx);
          break;
        }
        maskedStr += s.slice(idx, found);
        idx = found;
        continue;
      }
      const ce = /^\\ce\s*\{/.exec(s.slice(idx));
      if (ce) {
        let depth = 0;
        let j = idx + ce[0].length - 1;
        let found = -1;
        while (j < s.length) {
          if (s[j] === '\\') {
            j += 2;
            continue;
          }
          if (s[j] === '{') depth++;
          else if (s[j] === '}') {
            depth--;
            if (depth === 0) {
              found = j + 1;
              break;
            }
          }
          j++;
        }
        if (found === -1) {
          maskedStr += s.slice(idx);
          break;
        }
        maskedStr += s.slice(idx, found);
        idx = found;
        continue;
      }
      maskedStr += c;
      idx++;
      continue;
    }

    if (c === '$') {
      const display = s[idx + 1] === '$';
      const delim = display ? '$$' : '$';
      let j = idx + delim.length;
      let found = -1;
      while (j < s.length) {
        if (s[j] === '\\') {
          j += 2;
          continue;
        }
        if (s.startsWith(delim, j)) {
          found = j + delim.length;
          break;
        }
        j++;
      }
      if (found === -1) {
        maskedStr += s.slice(idx);
        break;
      }
      maskedStr += s.slice(idx, found);
      idx = found;
      continue;
    }

    if (s.startsWith('![', idx)) {
      const parsed = parseMarkdownImageAt(s, idx, zipIndex);
      if (parsed) {
        const id = masked.length;
        const placeholder = `\u0000IMGTOK_${id}\u0000`;
        masked.push({ placeholder, token: parsed });
        maskedStr += placeholder;
        idx = parsed.nextIndex;
        continue;
      }
    }

    maskedStr += c;
    idx++;
  }

  const texParts = splitTex(maskedStr);
  const parts = [];

  const pushText = (val) => {
    if (!val) return;
    const prev = parts[parts.length - 1];
    if (prev && prev.type === 'text') {
      prev.value += val;
    } else {
      parts.push({ type: 'text', value: val });
    }
  };

  // Restore placeholders inside text (and also inside error parts if a later unclosed math swallowed trailing text)
  const PLACEHOLDER_RE = /\u0000IMG(?:TOK|ESC)_(\d+)\u0000/g;
  const restoreRawString = (str) =>
    str.replace(PLACEHOLDER_RE, (_, numStr) => {
      const entry = masked[Number(numStr)];
      if (!entry) return '';
      return entry.token ? entry.token.raw : '\\![';
    });

  for (const tp of texParts) {
    if (tp.type !== 'text') {
      if (tp.type === 'error') {
        parts.push({
          type: 'error',
          value: restoreRawString(tp.value),
          message: tp.message,
        });
      } else {
        parts.push(tp);
      }
      continue;
    }

    let last = 0;
    let m;
    PLACEHOLDER_RE.lastIndex = 0;
    while ((m = PLACEHOLDER_RE.exec(tp.value)) !== null) {
      if (m.index > last) {
        for (const sub of splitImagesInText(tp.value.slice(last, m.index), zipIndex)) {
          if (sub.type === 'text') pushText(sub.value);
          else parts.push(sub);
        }
      }
      const entry = masked[Number(m[1])];
      if (!entry || !entry.token) {
        pushText('![');
      } else if (entry.token.kind === 'image') {
        parts.push({
          type: 'image',
          url: entry.token.url,
          alt: entry.token.alt,
          raw: entry.token.raw,
        });
      } else {
        parts.push({
          type: 'image-error',
          value: entry.token.raw,
          message: entry.token.message,
        });
      }
      last = m.index + m[0].length;
    }
    if (last < tp.value.length) {
      for (const sub of splitImagesInText(tp.value.slice(last), zipIndex)) {
        if (sub.type === 'text') pushText(sub.value);
        else parts.push(sub);
      }
    }
  }

  // Check if the face consists solely of a single image (ignoring surrounding whitespace)
  const nonWhitespaceParts = parts.filter(
    (p) => !(p.type === 'text' && p.value.trim() === '')
  );
  if (nonWhitespaceParts.length === 1 && nonWhitespaceParts[0].type === 'image') {
    return {
      standaloneImage: true,
      parts: [nonWhitespaceParts[0]],
    };
  }

  return { standaloneImage: false, parts };
}

/**
 * Finds synchronous image syntax errors (`![alt](...)` with unclosed parens, empty URL,
 * unsupported URL scheme, or missing local ZIP image) in cell text.
 *
 * @param {string} text
 * @param {{ zipIndex?: any }} [opts]
 * @returns {Array<{ source: string, message: string }>}
 */
export function findImageSyntaxErrors(text, opts = {}) {
  const { parts } = parseFaceContent(text, opts);
  const errors = [];
  for (const p of parts) {
    if (p.type === 'image-error') {
      errors.push({
        source: p.value,
        message: p.message,
      });
    }
  }
  return errors;
}

/**
 * Extracts all valid image URLs (HTTP(S), data:image, or `zip://...`) referenced in a cell text.
 *
 * @param {string} text
 * @param {{ zipIndex?: any }} [opts]
 * @returns {string[]}
 */
export function extractFaceImageUrls(text, opts = {}) {
  const { parts } = parseFaceContent(text, opts);
  const urls = [];
  for (const p of parts) {
    if (p.type === 'image') {
      urls.push(p.url);
    }
  }
  return urls;
}

/**
 * Collects unique image URLs (external HTTP/HTTPS URLs and internal `zip://` URLs) across all cards.
 *
 * @param {Array<{ front: string, back: string }>} cards
 * @param {{ zipIndex?: any }} [opts]
 * @returns {{
 *   urls: string[],
 *   externalUrls: string[],
 *   zipUrls: string[],
 *   occurrences: Array<{ rowOffsetIndex: number, side: 'front' | 'back', sideKey: string, url: string }>
 * }}
 */
export function collectCardsImages(cards, opts = {}) {
  const seen = new Set();
  const externalSeen = new Set();
  const zipSeen = new Set();
  const occurrences = [];

  for (let i = 0; i < (cards?.length || 0); i++) {
    const card = cards[i];
    for (const [side, sideKey] of [
      ['front', 'csv.sideFront'],
      ['back', 'csv.sideBack'],
    ]) {
      const urls = extractFaceImageUrls(card[side], opts);
      for (const url of urls) {
        seen.add(url);
        if (isHttpUrl(url)) {
          externalSeen.add(url);
        } else if (isZipImageUrl(url)) {
          zipSeen.add(url);
        }
        occurrences.push({
          rowOffsetIndex: i,
          side,
          sideKey,
          url,
        });
      }
    }
  }

  return {
    urls: Array.from(seen),
    externalUrls: Array.from(externalSeen),
    zipUrls: Array.from(zipSeen),
    occurrences,
  };
}

/**
 * Converts a Blob into a base64 Data URL.
 * Works in both browser and Node 20+ environments.
 *
 * @param {Blob} blob
 * @param {string} [fallbackMime]
 * @returns {Promise<string>}
 */
async function blobToDataUrl(blob, fallbackMime = 'image/png') {
  const rawType = (blob.type || '').split(';')[0].trim().toLowerCase();
  const mime = rawType.startsWith('image/') ? rawType : fallbackMime;

  if (typeof FileReader !== 'undefined') {
    const typedBlob = blob.type === mime ? blob : new Blob([blob], { type: mime });
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error || new Error('FileReader failed'));
      reader.readAsDataURL(typedBlob);
    });
  }

  const buf = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < buf.length; i += chunkSize) {
    binary += String.fromCharCode(...buf.subarray(i, i + chunkSize));
  }
  const b64 = typeof btoa === 'function'
    ? btoa(binary)
    : Buffer.from(buf).toString('base64');
  return `data:${mime};base64,${b64}`;
}

/**
 * Default browser image decoder & downsampler: verifies that `dataUrl` decodes as a real image,
 * returns its natural dimensions, and downsamples huge raster images (> MAX_RASTER_DIMENSION_PX)
 * so large photo decks do not exhaust browser memory.
 *
 * @param {string} dataUrl
 * @param {{ maxDimension?: number }} [opts]
 * @returns {Promise<{ dataUrl: string, width: number, height: number }>}
 */
export async function defaultDecodeImage(dataUrl, { maxDimension = MAX_RASTER_DIMENSION_PX } = {}) {
  if (typeof Image === 'undefined' || typeof document === 'undefined') {
    throw new Error('Browser Image decoder is not available in this environment');
  }

  const img = new Image();
  img.decoding = 'async';

  await new Promise((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Image decode failed'));
    img.src = dataUrl;
  });

  if (typeof img.decode === 'function') {
    try {
      await img.decode();
    } catch {
      // If onload already fired with valid dimensions (e.g. certain SVGs), keep going
    }
  }

  // SVGs without intrinsic width/height attributes may report 0 or default 300x150; fall back gracefully
  const width = img.naturalWidth || img.width || 300;
  const height = img.naturalHeight || img.height || 150;
  if (width <= 0 || height <= 0) {
    throw new Error('Image has zero dimensions');
  }

  const isSvg = /^data:image\/svg\+xml/i.test(dataUrl);
  if (!isSvg && maxDimension > 0 && Math.max(width, height) > maxDimension) {
    const ratio = maxDimension / Math.max(width, height);
    const targetW = Math.max(1, Math.round(width * ratio));
    const targetH = Math.max(1, Math.round(height * ratio));
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, targetW, targetH);
    const isJpeg = /^data:image\/jpe?g/i.test(dataUrl);
    const resizedUrl = isJpeg
      ? canvas.toDataURL('image/jpeg', 0.92)
      : canvas.toDataURL('image/png');
    return { dataUrl: resizedUrl, width: targetW, height: targetH };
  }

  return { dataUrl, width, height };
}

/**
 * Fetches a single URL with a timeout and decodes it as an image Data URL.
 *
 * @param {string} targetUrl
 * @param {{
 *   fetchImpl: typeof fetch,
 *   decodeImpl: typeof defaultDecodeImage,
 *   timeoutMs: number,
 *   maxDimension: number
 * }} ctx
 * @returns {Promise<
 *   | { ok: true, dataUrl: string, width: number, height: number }
 *   | { ok: false, reason: 'html' | 'timeout' | 'http_error' | 'network_error' | 'decode_error' }
 * >}
 */
async function tryFetchImageOnce(targetUrl, { fetchImpl, decodeImpl, timeoutMs, maxDimension }) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller && timeoutMs > 0
    ? setTimeout(() => controller.abort(), timeoutMs)
    : null;

  try {
    const res = await fetchImpl(targetUrl, {
      mode: 'cors',
      credentials: 'omit',
      signal: controller ? controller.signal : undefined,
    });

    if (!res.ok) {
      return { ok: false, reason: 'http_error' };
    }

    const contentType = (res.headers?.get?.('content-type') || '').toLowerCase();
    if (
      contentType.includes('text/html') ||
      contentType.includes('application/xhtml+xml')
    ) {
      return { ok: false, reason: 'html' };
    }

    const blob = await res.blob();
    if (!blob || blob.size === 0) {
      return { ok: false, reason: 'decode_error' };
    }

    // Sniff mime type if server sent application/octet-stream or empty content-type
    const head = new Uint8Array(await blob.slice(0, 16).arrayBuffer());
    const fallbackMime = sniffImageMime(head);
    const rawDataUrl = await blobToDataUrl(blob, fallbackMime);

    try {
      const decoded = await decodeImpl(rawDataUrl, { maxDimension });
      return {
        ok: true,
        dataUrl: decoded.dataUrl,
        width: decoded.width,
        height: decoded.height,
      };
    } catch {
      if (contentType.startsWith('text/') || contentType.includes('json')) {
        return { ok: false, reason: 'html' };
      }
      return { ok: false, reason: 'decode_error' };
    }
  } catch (err) {
    if (err?.name === 'AbortError') {
      return { ok: false, reason: 'timeout' };
    }
    return { ok: false, reason: 'network_error' };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Best-effort magic-byte MIME sniffer for servers returning `application/octet-stream`.
 * @param {Uint8Array} bytes
 * @returns {string}
 */
function sniffImageMime(bytes) {
  if (bytes.length >= 4) {
    if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
      return 'image/png';
    }
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
      return 'image/jpeg';
    }
    if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) {
      return 'image/gif';
    }
    if (
      bytes.length >= 12 &&
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    ) {
      return 'image/webp';
    }
  }
  const ascii = new TextDecoder('utf-8', { fatal: false }).decode(bytes).trimStart();
  if (ascii.startsWith('<svg') || ascii.startsWith('<?xml')) {
    return 'image/svg+xml';
  }
  return 'image/png';
}

/**
 * Resolves an image URL (`data:image/...` or `http(s)://...`) into a validated Data URL.
 * Strategy:
 * 1. Return immediately if already cached in memory.
 * 2. For `data:image/...`, decode directly in browser.
 * 3. For `http(s)://...`, try direct browser `fetch()` first.
 * 4. Only if direct fetch fails (e.g. CORS block / hotlink 403) and `canUsePublicProxy(url)` is true,
 *    fall back to the public CORS image proxy (`wsrv.nl`).
 *
 * @param {string} url
 * @param {{
 *   fetchImpl?: typeof fetch,
 *   decodeImpl?: typeof defaultDecodeImage,
 *   proxyBuilder?: (url: string) => string,
 *   useCache?: boolean,
 *   timeoutMs?: number,
 *   maxDimension?: number
 * }} [opts]
 * @returns {Promise<
 *   | { ok: true, url: string, dataUrl: string, width: number, height: number, viaProxy: boolean }
 *   | { ok: false, url: string, code: 'not_an_image' | 'timeout' | 'fetch_failed' | 'invalid_data_url', message: string }
 * >}
 */
export async function resolveImageUrl(url, opts = {}) {
  const {
    fetchImpl = typeof fetch === 'function' ? fetch.bind(globalThis) : null,
    decodeImpl = defaultDecodeImage,
    proxyBuilder = buildProxyUrl,
    zipIndex = null,
    useCache = true,
    timeoutMs = DEFAULT_FETCH_TIMEOUT_MS,
    maxDimension = MAX_RASTER_DIMENSION_PX,
  } = opts;

  if (useCache && resolvedImageCache.has(url)) {
    return resolvedImageCache.get(url);
  }

  if (isZipImageUrl(url)) {
    const entry = zipIndex?.getByZipUrl?.(url);
    if (!entry) {
      return {
        ok: false,
        url,
        code: 'zip_missing',
        message: 'Image error: zip_missing',
      };
    }
    try {
      const rawBytes = await entry.extractBytes();
      if (!rawBytes || rawBytes.length === 0) {
        throw new Error('Empty ZIP image entry');
      }
      const fallbackMime = entry.mime || sniffImageMime(rawBytes.subarray(0, 16));
      const blob = new Blob([rawBytes], { type: fallbackMime });
      const rawDataUrl = await blobToDataUrl(blob, fallbackMime);
      const decoded = await decodeImpl(rawDataUrl, { maxDimension });
      const result = {
        ok: true,
        url,
        dataUrl: decoded.dataUrl,
        width: decoded.width,
        height: decoded.height,
        viaProxy: false,
      };
      if (useCache) resolvedImageCache.set(url, result);
      return result;
    } catch {
      const isHeic = entry.ext === '.heic' || entry.ext === '.heif';
      return {
        ok: false,
        url,
        code: isHeic ? 'unsupported_format' : 'invalid_zip_image',
        message: isHeic
          ? 'Image error: unsupported_format'
          : 'Image error: invalid_zip_image',
      };
    }
  }

  if (isDataImageUrl(url)) {
    try {
      const decoded = await decodeImpl(url, { maxDimension });
      const result = {
        ok: true,
        url,
        dataUrl: decoded.dataUrl,
        width: decoded.width,
        height: decoded.height,
        viaProxy: false,
      };
      if (useCache) resolvedImageCache.set(url, result);
      return result;
    } catch {
      return {
        ok: false,
        url,
        code: 'invalid_data_url',
        message: 'Image error: invalid_data_url',
      };
    }
  }

  if (!isHttpUrl(url) || !fetchImpl) {
    return {
      ok: false,
      url,
      code: 'fetch_failed',
      message: 'Image error: fetch_failed',
    };
  }

  // Step 1: Direct fetch
  const direct = await tryFetchImageOnce(url, {
    fetchImpl,
    decodeImpl,
    timeoutMs,
    maxDimension,
  });

  if (direct.ok) {
    const result = {
      ok: true,
      url,
      dataUrl: direct.dataUrl,
      width: direct.width,
      height: direct.height,
      viaProxy: false,
    };
    if (useCache) resolvedImageCache.set(url, result);
    return result;
  }

  // If direct fetch clearly returned an HTML web page (200 OK text/html), wsrv.nl won't turn an HTML article into an image either;
  // still, if direct failed due to CORS/network/http_error/decode_error, try public proxy when eligible.
  if (direct.reason !== 'html' && canUsePublicProxy(url) && typeof proxyBuilder === 'function') {
    const proxyUrl = proxyBuilder(url);
    if (proxyUrl) {
      const proxied = await tryFetchImageOnce(proxyUrl, {
        fetchImpl,
        decodeImpl,
        timeoutMs,
        maxDimension,
      });
      if (proxied.ok) {
        const result = {
          ok: true,
          url,
          dataUrl: proxied.dataUrl,
          width: proxied.width,
          height: proxied.height,
          viaProxy: true,
        };
        if (useCache) resolvedImageCache.set(url, result);
        return result;
      }
      if (proxied.reason === 'timeout' && direct.reason === 'timeout') {
        return {
          ok: false,
          url,
          code: 'timeout',
          message: 'Image error: timeout',
        };
      }
    }
  }

  if (direct.reason === 'html') {
    return {
      ok: false,
      url,
      code: 'not_an_image',
      message: 'Image error: not_an_image',
    };
  }

  if (direct.reason === 'timeout') {
    return {
      ok: false,
      url,
      code: 'timeout',
      message: 'Image error: timeout',
    };
  }

  return {
    ok: false,
    url,
    code: 'fetch_failed',
    message: 'Image error: fetch_failed',
  };
}

/**
 * Prefetches an array of image URLs with bounded concurrency and returns a Map of URL -> resolution result.
 *
 * @param {string[]} urls
 * @param {{
 *   concurrency?: number,
 *   onProgress?: (done: number, total: number) => void,
 *   fetchImpl?: typeof fetch,
 *   decodeImpl?: typeof defaultDecodeImage,
 *   proxyBuilder?: (url: string) => string,
 *   useCache?: boolean,
 *   timeoutMs?: number,
 *   maxDimension?: number
 * }} [opts]
 * @returns {Promise<Map<string, Awaited<ReturnType<typeof resolveImageUrl>>>>}
 */
export async function prefetchImages(urls, opts = {}) {
  const uniqueUrls = Array.from(new Set(urls || []));
  const results = new Map();
  const total = uniqueUrls.length;

  if (total === 0) {
    if (typeof opts.onProgress === 'function') {
      opts.onProgress(0, 0);
    }
    return results;
  }

  const concurrency = Math.max(1, Math.min(opts.concurrency ?? 4, total));
  let cursor = 0;
  let done = 0;

  const worker = async () => {
    while (cursor < total) {
      const myIndex = cursor++;
      const url = uniqueUrls[myIndex];
      const res = await resolveImageUrl(url, opts);
      results.set(url, res);
      done++;
      if (typeof opts.onProgress === 'function') {
        opts.onProgress(done, total);
      }
    }
  };

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  return results;
}
