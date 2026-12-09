// Dependency-free ZIP archive reader (Stored & Deflate, UTF-8 & Shift_JIS filenames,
// ZIP64 extra fields, macOS __MACOSX / NFD normalization) and CSV + photo package extractor.
// Works identically in modern browsers and Node.js 20+ via Web DecompressionStream('deflate-raw').

import { decodeBytes } from './csv.js';

const SIG_LOCAL_FILE_HEADER = 0x04034b50;
const SIG_CENTRAL_DIR_HEADER = 0x02014b50;
const SIG_EOCD = 0x06054b50;
const SIG_ZIP64_EOCD_LOCATOR = 0x07064b50;
const SIG_ZIP64_EOCD = 0x06064b50;

const MAX_TOTAL_UNCOMPRESSED_BYTES = 512 * 1024 * 1024; // 512 MB safety cap

export const IMAGE_EXT_TO_MIME = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.bmp': 'image/bmp',
  '.avif': 'image/avif',
  '.heic': 'image/heic',
  '.heif': 'image/heif',
};

const CSV_EXTENSIONS = ['.csv', '.tsv', '.txt'];

/**
 * Custom error thrown for user-facing ZIP extraction failures.
 */
export class ZipPackageError extends Error {
  /**
   * @param {'invalid_zip' | 'encrypted_zip' | 'unsupported_compression' | 'no_csv_in_zip'} code
   * @param {string} message
   */
  constructor(code, message) {
    super(message);
    this.name = 'ZipPackageError';
    this.code = code;
  }
}

/**
 * Checks if a file name or MIME type indicates a `.zip` archive, or if its magic bytes start with PK.
 * @param {{ name?: string, type?: string }} fileMeta
 * @param {Uint8Array} [bytes]
 * @returns {boolean}
 */
export function isZipFile(fileMeta, bytes) {
  const name = String(fileMeta?.name ?? '').trim().toLowerCase();
  const type = String(fileMeta?.type ?? '').trim().toLowerCase();
  if (name.endsWith('.zip') || type === 'application/zip' || type === 'application/x-zip-compressed') {
    return true;
  }
  if (
    bytes &&
    bytes.length >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    ((bytes[2] === 0x03 && bytes[3] === 0x04) || (bytes[2] === 0x05 && bytes[3] === 0x06))
  ) {
    return true;
  }
  return false;
}

/**
 * Decodes a ZIP entry path using UTF-8 (when flag bit 11 is set or valid UTF-8)
 * with automatic fallback to Shift_JIS (CP932) for Windows Explorer Japanese ZIPs.
 * Normalizes backslashes to `/` and Unicode NFD (macOS Finder) to NFC.
 *
 * @param {Uint8Array} nameBytes
 * @param {boolean} isUtf8Flag
 * @returns {string}
 */
export function decodeZipPath(nameBytes, isUtf8Flag) {
  let raw;
  if (isUtf8Flag) {
    raw = new TextDecoder('utf-8', { fatal: false }).decode(nameBytes);
  } else {
    try {
      raw = new TextDecoder('utf-8', { fatal: true }).decode(nameBytes);
    } catch {
      raw = new TextDecoder('shift_jis', { fatal: false }).decode(nameBytes);
    }
  }
  return raw
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .normalize('NFC');
}

/**
 * Normalizes a relative path reference for lookup (strips leading `./` or `/`,
 * converts `\` to `/`, collapses duplicate slashes, normalizes Unicode to NFC).
 *
 * @param {string} p
 * @returns {string}
 */
export function normalizeLookupPath(p) {
  let s = String(p ?? '').trim();
  try {
    if (/%[0-9a-fA-F]{2}/.test(s)) {
      s = decodeURIComponent(s);
    }
  } catch {
    // Keep original if percent-encoding is malformed
  }
  return s
    .replace(/\\/g, '/')
    .replace(/^(?:\.\/)+/, '')
    .replace(/^\/+/, '')
    .replace(/\/+/g, '/')
    .normalize('NFC');
}

/**
 * Returns true for OS metadata / hidden junk entries (`__MACOSX/`, `.DS_Store`, `._*`, `Thumbs.db`, `desktop.ini`).
 * @param {string} normalizedPath
 * @returns {boolean}
 */
export function isIgnoredZipEntry(normalizedPath) {
  if (!normalizedPath || normalizedPath.endsWith('/')) return true;
  const segments = normalizedPath.split('/');
  if (segments.includes('__MACOSX')) return true;
  const base = segments[segments.length - 1];
  if (!base) return true;
  if (base.startsWith('.')) return true; // .DS_Store, ._photo.jpg, .gitkeep, etc.
  const lower = base.toLowerCase();
  if (lower === 'thumbs.db' || lower === 'desktop.ini') return true;
  return false;
}

/**
 * Returns the lowercase file extension (including `.`) of a path, or `''`.
 * @param {string} filePath
 * @returns {string}
 */
function extnameLower(filePath) {
  const base = filePath.split('/').pop() || '';
  const dot = base.lastIndexOf('.');
  if (dot <= 0) return '';
  return base.slice(dot).toLowerCase();
}

/**
 * Reads a 64-bit unsigned little-endian integer as a JS Number.
 * @param {DataView} view
 * @param {number} offset
 * @returns {number}
 */
function readUint64LE(view, offset) {
  const lo = view.getUint32(offset, true);
  const hi = view.getUint32(offset + 4, true);
  return hi * 0x100000000 + lo;
}

/**
 * Inflates raw DEFLATE bytes using the standard Web DecompressionStream API.
 * @param {Uint8Array} compressed
 * @returns {Promise<Uint8Array>}
 */
async function inflateRaw(compressed) {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('DecompressionStream is not supported in this environment');
  }
  const ds = new DecompressionStream('deflate-raw');
  const stream = new Blob([compressed]).stream().pipeThrough(ds);
  const ab = await new Response(stream).arrayBuffer();
  return new Uint8Array(ab);
}

/**
 * Parses the ZIP Central Directory and returns entry descriptors with lazy `extract()` methods.
 *
 * @param {Uint8Array} input
 * @returns {Array<{
 *   path: string,
 *   isDirectory: boolean,
 *   compressionMethod: number,
 *   compressedSize: number,
 *   uncompressedSize: number,
 *   extract: () => Promise<Uint8Array>
 * }>}
 */
export function readZipEntries(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input || []);
  if (bytes.length < 22) {
    throw new ZipPackageError('invalid_zip', 'File is too small to be a valid ZIP archive');
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  // Locate End of Central Directory (EOCD) record from the end of the file
  const minEocdOffset = Math.max(0, bytes.length - 65557);
  let eocdOffset = -1;
  for (let pos = bytes.length - 22; pos >= minEocdOffset; pos--) {
    if (view.getUint32(pos, true) === SIG_EOCD) {
      const commentLen = view.getUint16(pos + 20, true);
      if (pos + 22 + commentLen <= bytes.length) {
        eocdOffset = pos;
        break;
      }
    }
  }

  if (eocdOffset === -1) {
    throw new ZipPackageError('invalid_zip', 'ZIP End of Central Directory signature not found');
  }

  let totalEntries = view.getUint16(eocdOffset + 10, true);
  let cdSize = view.getUint32(eocdOffset + 12, true);
  let cdOffset = view.getUint32(eocdOffset + 16, true);

  // Check for ZIP64 EOCD Locator right before EOCD
  if (
    eocdOffset >= 20 &&
    view.getUint32(eocdOffset - 20, true) === SIG_ZIP64_EOCD_LOCATOR
  ) {
    const zip64EocdOffset = readUint64LE(view, eocdOffset - 12);
    if (
      zip64EocdOffset + 56 <= bytes.length &&
      view.getUint32(zip64EocdOffset, true) === SIG_ZIP64_EOCD
    ) {
      totalEntries = readUint64LE(view, zip64EocdOffset + 32);
      cdSize = readUint64LE(view, zip64EocdOffset + 40);
      cdOffset = readUint64LE(view, zip64EocdOffset + 48);
    }
  }

  if (cdOffset < 0 || cdOffset + cdSize > bytes.length) {
    throw new ZipPackageError('invalid_zip', 'Invalid ZIP Central Directory bounds');
  }

  const entries = [];
  let pos = cdOffset;
  const cdEnd = cdOffset + cdSize;
  let totalUncompressed = 0;

  for (let idx = 0; idx < totalEntries && pos + 46 <= cdEnd; idx++) {
    if (view.getUint32(pos, true) !== SIG_CENTRAL_DIR_HEADER) {
      throw new ZipPackageError('invalid_zip', 'Corrupt ZIP Central Directory entry header');
    }

    const flags = view.getUint16(pos + 8, true);
    if ((flags & 0x0001) !== 0) {
      throw new ZipPackageError('encrypted_zip', 'Password-protected ZIP files are not supported');
    }

    const compressionMethod = view.getUint16(pos + 10, true);
    let compressedSize = view.getUint32(pos + 20, true);
    let uncompressedSize = view.getUint32(pos + 24, true);
    const nameLen = view.getUint16(pos + 28, true);
    const extraLen = view.getUint16(pos + 30, true);
    const commentLen = view.getUint16(pos + 32, true);
    let localHeaderOffset = view.getUint32(pos + 42, true);

    const nameStart = pos + 46;
    const extraStart = nameStart + nameLen;
    const nextPos = extraStart + extraLen + commentLen;
    if (nextPos > bytes.length) {
      throw new ZipPackageError('invalid_zip', 'Truncated ZIP Central Directory entry');
    }

    const nameBytes = bytes.subarray(nameStart, extraStart);
    const isUtf8Flag = (flags & 0x0800) !== 0;
    let decodedPath = decodeZipPath(nameBytes, isUtf8Flag);

    // Parse Extra Fields (0x0001 = ZIP64, 0x7075 = Info-ZIP Unicode Path)
    let ep = extraStart;
    const extraEnd = extraStart + extraLen;
    while (ep + 4 <= extraEnd) {
      const headerId = view.getUint16(ep, true);
      const dataSize = view.getUint16(ep + 2, true);
      const dataStart = ep + 4;
      const dataEnd = dataStart + dataSize;
      if (dataEnd > extraEnd) break;

      if (headerId === 0x0001) {
        let zp = dataStart;
        if (uncompressedSize === 0xffffffff && zp + 8 <= dataEnd) {
          uncompressedSize = readUint64LE(view, zp);
          zp += 8;
        }
        if (compressedSize === 0xffffffff && zp + 8 <= dataEnd) {
          compressedSize = readUint64LE(view, zp);
          zp += 8;
        }
        if (localHeaderOffset === 0xffffffff && zp + 8 <= dataEnd) {
          localHeaderOffset = readUint64LE(view, zp);
          zp += 8;
        }
      } else if (headerId === 0x7075 && dataSize > 5 && bytes[dataStart] === 1) {
        const unicodeBytes = bytes.subarray(dataStart + 5, dataEnd);
        decodedPath = decodeZipPath(unicodeBytes, true);
      }

      ep = dataEnd;
    }

    const isDirectory = decodedPath.endsWith('/');
    if (!isDirectory) {
      totalUncompressed += uncompressedSize;
      if (totalUncompressed > MAX_TOTAL_UNCOMPRESSED_BYTES) {
        throw new ZipPackageError('invalid_zip', 'ZIP uncompressed size exceeds safety limit');
      }
    }

    const entryOffset = localHeaderOffset;
    const entryCompSize = compressedSize;
    const entryMethod = compressionMethod;

    entries.push({
      path: decodedPath,
      isDirectory,
      compressionMethod: entryMethod,
      compressedSize: entryCompSize,
      uncompressedSize,
      extract: async () => {
        if (entryOffset + 30 > bytes.length || view.getUint32(entryOffset, true) !== SIG_LOCAL_FILE_HEADER) {
          throw new ZipPackageError('invalid_zip', 'Invalid ZIP Local File Header');
        }
        const localNameLen = view.getUint16(entryOffset + 26, true);
        const localExtraLen = view.getUint16(entryOffset + 28, true);
        const payloadStart = entryOffset + 30 + localNameLen + localExtraLen;
        const payloadEnd = payloadStart + entryCompSize;
        if (payloadEnd > bytes.length) {
          throw new ZipPackageError('invalid_zip', 'Truncated ZIP file payload');
        }
        const rawSlice = bytes.subarray(payloadStart, payloadEnd);
        if (entryMethod === 0) {
          return rawSlice.slice();
        }
        if (entryMethod === 8) {
          return inflateRaw(rawSlice);
        }
        throw new ZipPackageError(
          'unsupported_compression',
          `Unsupported ZIP compression method: ${entryMethod}`
        );
      },
    });

    pos = nextPos;
  }

  return entries;
}

/**
 * Checks whether a character is an ASCII file-path constituent character.
 * Used as word/path boundary guard when matching bare photo filenames inside mixed card text
 * so `a.png` never matches the suffix of `banana.png` or `https://example.com/a.png`.
 *
 * @param {string | undefined} ch
 * @returns {boolean}
 */
function isAsciiPathChar(ch) {
  if (!ch) return false;
  return /^[a-zA-Z0-9_./:\\-]$/u.test(ch);
}

/**
 * Creates a lookup index for images bundled inside a ZIP archive.
 *
 * @param {Array<{
 *   path: string,
 *   mime: string,
 *   ext: string,
 *   extract: () => Promise<Uint8Array>
 * }>} imageFiles
 * @param {string} [csvBaseDir=''] Directory prefix of the selected CSV inside the ZIP (e.g. "deck/")
 */
export function createZipImageIndex(imageFiles, csvBaseDir = '') {
  const byCanonical = new Map();
  const exactRelToCsv = new Map();
  const lowerRelToCsv = new Map();
  const exactFromRoot = new Map();
  const lowerFromRoot = new Map();
  const exactBasename = new Map();
  const lowerBasename = new Map();

  /** @type {Map<string, { candidateLower: string, entry: any }>} */
  const bareCandidatesMap = new Map();

  // Sort by shallowest path first so root-level files win on basename ties
  const sorted = [...(imageFiles || [])].sort((a, b) => {
    const depthDiff = a.path.split('/').length - b.path.split('/').length;
    if (depthDiff !== 0) return depthDiff;
    return a.path.localeCompare(b.path);
  });

  for (const img of sorted) {
    const canonicalPath = normalizeLookupPath(img.path);
    const basename = canonicalPath.split('/').pop() || canonicalPath;
    const relPath =
      csvBaseDir && canonicalPath.startsWith(csvBaseDir)
        ? canonicalPath.slice(csvBaseDir.length)
        : null;

    const record = {
      canonicalPath,
      zipUrl: `zip://${encodeURI(canonicalPath)}`,
      displayName: basename,
      mime: img.mime,
      ext: img.ext,
      extractBytes: img.extract,
    };

    byCanonical.set(canonicalPath, record);

    if (!exactFromRoot.has(canonicalPath)) exactFromRoot.set(canonicalPath, record);
    const rootLower = canonicalPath.toLowerCase();
    if (!lowerFromRoot.has(rootLower)) lowerFromRoot.set(rootLower, record);

    if (relPath) {
      if (!exactRelToCsv.has(relPath)) exactRelToCsv.set(relPath, record);
      const relLower = relPath.toLowerCase();
      if (!lowerRelToCsv.has(relLower)) lowerRelToCsv.set(relLower, record);
      if (!bareCandidatesMap.has(relLower)) {
        bareCandidatesMap.set(relLower, { candidateLower: relLower, entry: record });
      }
    }

    if (!exactBasename.has(basename)) exactBasename.set(basename, record);
    const baseLower = basename.toLowerCase();
    if (!lowerBasename.has(baseLower)) lowerBasename.set(baseLower, record);

    if (!bareCandidatesMap.has(rootLower)) {
      bareCandidatesMap.set(rootLower, { candidateLower: rootLower, entry: record });
    }
    if (!bareCandidatesMap.has(baseLower)) {
      bareCandidatesMap.set(baseLower, { candidateLower: baseLower, entry: record });
    }
  }

  // Longest candidate strings first so `photos/apple.jpg` matches as a whole before `apple.jpg`
  const bareCandidates = Array.from(bareCandidatesMap.values()).sort(
    (a, b) => b.candidateLower.length - a.candidateLower.length
  );

  return {
    size: byCanonical.size,

    /**
     * Looks up a ZIP image record by its `zip://...` virtual URL or canonical path.
     * @param {string} zipUrlOrPath
     */
    getByZipUrl(zipUrlOrPath) {
      const raw = String(zipUrlOrPath ?? '').startsWith('zip://')
        ? String(zipUrlOrPath).slice('zip://'.length)
        : String(zipUrlOrPath ?? '');
      const norm = normalizeLookupPath(raw);
      return byCanonical.get(norm) || null;
    },

    /**
     * Resolves a user-written photo filename or relative path from a CSV cell.
     * Priority: CSV-relative exact -> CSV-relative case-insensitive ->
     * ZIP-root exact -> ZIP-root case-insensitive -> basename exact -> basename case-insensitive.
     *
     * @param {string} rawRef
     */
    lookup(rawRef) {
      const q = normalizeLookupPath(rawRef);
      if (!q) return null;
      const qLower = q.toLowerCase();
      return (
        exactRelToCsv.get(q) ||
        lowerRelToCsv.get(qLower) ||
        exactFromRoot.get(q) ||
        lowerFromRoot.get(qLower) ||
        exactBasename.get(q) ||
        lowerBasename.get(qLower) ||
        null
      );
    },

    /**
     * Scans a plain-text segment (outside TeX math and `![](...)` tokens) and replaces bare
     * occurrences of known ZIP photo filenames/paths (respecting path boundaries) with image tokens.
     *
     * @param {string} segment
     * @returns {Array<
     *   | { type: 'text', value: string }
     *   | { type: 'image', url: string, alt: string, raw: string }
     * >}
     */
    splitTextByKnownFilenames(segment) {
      if (!segment || bareCandidates.length === 0) {
        return segment ? [{ type: 'text', value: segment }] : [];
      }

      // Normalize segment to NFC so NFD/NFC filenames align index-for-index
      const normSeg = segment.normalize('NFC');
      const lowerSeg = normSeg.toLowerCase().replace(/\\/g, '/');
      const out = [];
      let buf = '';
      let i = 0;

      const flush = () => {
        if (buf) out.push({ type: 'text', value: buf });
        buf = '';
      };

      while (i < normSeg.length) {
        const prevChar = i > 0 ? normSeg[i - 1] : undefined;
        let matched = null;

        // Allow optional `./` prefix before a known filename if not preceded by path chars
        if (!isAsciiPathChar(prevChar)) {
          const hasDotSlash = lowerSeg.startsWith('./', i);
          const checkStart = hasDotSlash ? i + 2 : i;

          for (const cand of bareCandidates) {
            const len = cand.candidateLower.length;
            if (lowerSeg.startsWith(cand.candidateLower, checkStart)) {
              const endIdx = checkStart + len;
              const nextChar = endIdx < normSeg.length ? normSeg[endIdx] : undefined;
              if (!isAsciiPathChar(nextChar)) {
                matched = {
                  entry: cand.entry,
                  raw: normSeg.slice(i, endIdx),
                  endIdx,
                };
                break;
              }
            }
          }
        }

        if (matched) {
          flush();
          out.push({
            type: 'image',
            url: matched.entry.zipUrl,
            alt: matched.entry.displayName,
            raw: matched.raw,
          });
          i = matched.endIdx;
        } else {
          buf += normSeg[i];
          i++;
        }
      }

      flush();
      return out;
    },
  };
}

/**
 * Extracts the primary CSV/TSV/TXT text and builds a lazy `zipIndex` for all bundled photos
 * from a `.zip` byte buffer.
 *
 * @param {Uint8Array} zipBytes
 * @returns {Promise<{
 *   csvPath: string,
 *   csvText: string,
 *   zipIndex: ReturnType<typeof createZipImageIndex>,
 *   imageCount: number
 * }>}
 */
export async function extractZipPackage(zipBytes) {
  const entries = readZipEntries(zipBytes);
  const validFiles = entries.filter((e) => !e.isDirectory && !isIgnoredZipEntry(e.path));

  const csvCandidates = [];
  const imageFiles = [];

  for (const entry of validFiles) {
    const ext = extnameLower(entry.path);
    if (CSV_EXTENSIONS.includes(ext)) {
      csvCandidates.push({ entry, ext });
    } else if (Object.prototype.hasOwnProperty.call(IMAGE_EXT_TO_MIME, ext)) {
      imageFiles.push({
        path: entry.path,
        ext,
        mime: IMAGE_EXT_TO_MIME[ext],
        extract: entry.extract,
      });
    }
  }

  if (csvCandidates.length === 0) {
    throw new ZipPackageError('no_csv_in_zip', 'No CSV/TSV/TXT file found inside ZIP archive');
  }

  // Prefer .csv > .tsv > .txt; break ties by shallower directory depth, then alphabetical path
  const extPriority = { '.csv': 0, '.tsv': 1, '.txt': 2 };
  csvCandidates.sort((a, b) => {
    const pDiff = extPriority[a.ext] - extPriority[b.ext];
    if (pDiff !== 0) return pDiff;
    const dDiff = a.entry.path.split('/').length - b.entry.path.split('/').length;
    if (dDiff !== 0) return dDiff;
    return a.entry.path.localeCompare(b.entry.path);
  });

  const chosenCsv = csvCandidates[0].entry;
  const csvBytes = await chosenCsv.extract();
  const csvText = decodeBytes(csvBytes);

  const lastSlash = chosenCsv.path.lastIndexOf('/');
  const csvBaseDir = lastSlash >= 0 ? chosenCsv.path.slice(0, lastSlash + 1) : '';
  const zipIndex = createZipImageIndex(imageFiles, csvBaseDir);

  return {
    csvPath: chosenCsv.path,
    csvText,
    zipIndex,
    imageCount: zipIndex.size,
  };
}
