import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  isZipFile,
  extractZipPackage,
  ZipPackageError,
} from '../../src/zip.js';
import {
  parseFaceContent,
  collectCardsImages,
  resolveImageUrl,
  clearImageCache,
} from '../../src/image.js';
import { pdfFilenameFor } from '../../src/csv.js';
import { buildZipBytes } from '../helpers/zip.js';

const TINY_PNG = fs.readFileSync(path.resolve('tests/fixtures/tiny.png'));
const TINY_JPG = fs.readFileSync(path.resolve('tests/fixtures/tiny.jpg'));

const stubDecode = vi.fn(async (dataUrl) => {
  if (dataUrl.startsWith('data:image/heic')) {
    throw new Error('HEIC unsupported');
  }
  return { dataUrl, width: 120, height: 90 };
});

describe('ZIP photo package extraction and filename matching', () => {
  beforeEach(() => {
    clearImageCache();
    stubDecode.mockClear();
  });

  it('detects .zip files by extension, MIME type, or PK magic bytes, and names output PDF', () => {
    expect(isZipFile({ name: 'cards.zip', type: '' })).toBe(true);
    expect(isZipFile({ name: 'cards', type: 'application/zip' })).toBe(true);
    expect(isZipFile({ name: 'cards.bin', type: '' }, new Uint8Array([0x50, 0x4b, 0x03, 0x04]))).toBe(true);
    expect(isZipFile({ name: 'cards.csv', type: 'text/csv' }, new Uint8Array([0x61, 0x2c, 0x62]))).toBe(false);
    expect(pdfFilenameFor('biology_photos.zip')).toBe('biology_photos.pdf');
  });

  it('extracts Deflate & Stored entries while ignoring __MACOSX, .DS_Store, ._ files, and preferring .csv over .txt', async () => {
    const zipBytes = await buildZipBytes([
      { name: '__MACOSX/._cards.csv', data: 'corrupt,junk', method: 0 },
      { name: '__MACOSX/._apple.png', data: 'junk', method: 0 },
      { name: 'deck/.DS_Store', data: 'dsstore', method: 0 },
      { name: 'deck/._apple.png', data: 'appledouble', method: 0 },
      { name: 'deck/README.txt', data: 'instructions,not cards', method: 8 },
      { name: 'deck/cards.csv', data: '表,裏\napple.png,りんご\nphotos/cat.jpg,ねこ', method: 8 },
      { name: 'deck/apple.png', data: TINY_PNG, method: 0 },
      { name: 'deck/photos/CAT.JPG', data: TINY_JPG, method: 8 },
    ]);

    const pkg = await extractZipPackage(zipBytes);
    expect(pkg.csvPath).toBe('deck/cards.csv');
    expect(pkg.csvText).toContain('apple.png,りんご');
    expect(pkg.imageCount).toBe(2);

    // Relative to CSV, ZIP root, basename, and case-insensitive lookups all work
    expect(pkg.zipIndex.lookup('apple.png')?.canonicalPath).toBe('deck/apple.png');
    expect(pkg.zipIndex.lookup('APPLE.PNG')?.canonicalPath).toBe('deck/apple.png');
    expect(pkg.zipIndex.lookup('photos/cat.jpg')?.canonicalPath).toBe('deck/photos/CAT.JPG');
    expect(pkg.zipIndex.lookup('./photos/cat.jpg')?.canonicalPath).toBe('deck/photos/CAT.JPG');
    expect(pkg.zipIndex.lookup('deck/photos/cat.jpg')?.canonicalPath).toBe('deck/photos/CAT.JPG');
    expect(pkg.zipIndex.lookup('cat.jpg')?.canonicalPath).toBe('deck/photos/CAT.JPG');
  });

  it('matches macOS NFD Japanese filenames and Windows Shift_JIS (CP932) filenames', async () => {
    const nfdName = 'リンゴ.png'.normalize('NFD');
    // Shift_JIS bytes for "心臓.png": 心(0x90,0x53) 臓(0x91,0x9臓 -> 0x91,0x93) .png
    // Exact Shift_JIS for "心臓.png": 心 = 0x90 0x53, 臓 = 0x91 0x9F
    const sjisHeartBytes = new Uint8Array([0x90, 0x53, 0x91, 0x9f, 0x2e, 0x70, 0x6e, 0x67]);

    const zipBytes = await buildZipBytes([
      { name: 'cards.csv', data: '表,裏\nリンゴ.png,りんご\n心臓.png,しんぞう', method: 8 },
      { name: nfdName, data: TINY_PNG, method: 8 },
      { nameBytes: sjisHeartBytes, utf8Flag: false, data: TINY_PNG, method: 8 },
    ]);

    const pkg = await extractZipPackage(zipBytes);
    expect(pkg.imageCount).toBe(2);
    expect(pkg.zipIndex.lookup('リンゴ.png'.normalize('NFC'))).toBeTruthy();
    expect(pkg.zipIndex.lookup('心臓.png')).toBeTruthy();
  });

  it('parses standalone photo cells, mixed bare photo filenames, and Markdown ![](photo) without false-matching URLs or substrings', async () => {
    const zipBytes = await buildZipBytes([
      { name: 'cards.csv', data: 'a,b' },
      { name: 'a.png', data: TINY_PNG },
      { name: 'photos/heart.png', data: TINY_PNG },
      { name: 'スクリーンショット 1.png', data: TINY_PNG },
    ]);
    const { zipIndex } = await extractZipPackage(zipBytes);

    // 1. Standalone filename (including spaces)
    const standalone = parseFaceContent('  スクリーンショット 1.png  ', { zipIndex });
    expect(standalone.standaloneImage).toBe(true);
    expect(standalone.parts[0].type).toBe('image');
    expect(standalone.parts[0].url).toMatch(/^zip:\/\//);

    // 2. Mixed text + bare photo filename (no Markdown needed!)
    const mixedBare = parseFaceContent('心臓の断面図\nphotos/heart.png を観察せよ', { zipIndex });
    expect(mixedBare.standaloneImage).toBe(false);
    expect(mixedBare.parts).toEqual([
      { type: 'text', value: '心臓の断面図\n' },
      {
        type: 'image',
        url: 'zip://photos/heart.png',
        alt: 'heart.png',
        raw: 'photos/heart.png',
      },
      { type: 'text', value: ' を観察せよ' },
    ]);

    // 3. Mixed text + Markdown ![](heart.png) + math
    const mixedMd = parseFaceContent('図 $x^2$ ![](heart.png)', { zipIndex });
    expect(mixedMd.standaloneImage).toBe(false);
    expect(mixedMd.parts).toEqual([
      { type: 'text', value: '図 ' },
      { type: 'inline', value: 'x^2' },
      { type: 'text', value: ' ' },
      {
        type: 'image',
        url: 'zip://photos/heart.png',
        alt: 'heart.png',
        raw: '![](heart.png)',
      },
    ]);

    // 4. Boundary safety: `a.png` must NOT match inside `banana.png` or `https://example.com/a.png`
    const externalUrlFace = parseFaceContent('https://example.com/a.png', { zipIndex });
    expect(externalUrlFace.standaloneImage).toBe(true);
    expect(externalUrlFace.parts[0].url).toBe('https://example.com/a.png');

    const missingSubstr = parseFaceContent('banana.png', { zipIndex });
    expect(missingSubstr.parts).toEqual([
      {
        type: 'image-error',
        value: 'banana.png',
        message: 'Image error: zip_missing',
      },
    ]);

    // 5. Standalone CSV without ZIP gives helpful local_requires_zip error
    const noZip = parseFaceContent('apple.jpg', { zipIndex: null });
    expect(noZip.parts).toEqual([
      {
        type: 'image-error',
        value: 'apple.jpg',
        message: 'Image error: local_requires_zip',
      },
    ]);
  });

  it('resolves zip:// URLs strictly locally without network fetch and reports HEIC unsupported_format', async () => {
    const zipBytes = await buildZipBytes([
      { name: 'cards.csv', data: 'apple.png,IMG_001.HEIC' },
      { name: 'apple.png', data: TINY_PNG },
      { name: 'IMG_001.HEIC', data: new Uint8Array([1, 2, 3, 4]) },
    ]);
    const { zipIndex } = await extractZipPackage(zipBytes);
    const fetchSpy = vi.fn();

    const cards = [{ front: 'apple.png', back: 'IMG_001.HEIC' }];
    const collected = collectCardsImages(cards, { zipIndex });
    expect(collected.externalUrls).toEqual([]);
    expect(collected.zipUrls).toEqual(['zip://apple.png', 'zip://IMG_001.HEIC']);

    const okRes = await resolveImageUrl('zip://apple.png', {
      zipIndex,
      fetchImpl: fetchSpy,
      decodeImpl: stubDecode,
    });
    expect(okRes.ok).toBe(true);
    expect(okRes.viaProxy).toBe(false);
    expect(okRes.dataUrl).toMatch(/^data:image\/png;base64,/);
    expect(fetchSpy).not.toHaveBeenCalled();

    const heicRes = await resolveImageUrl('zip://IMG_001.HEIC', {
      zipIndex,
      fetchImpl: fetchSpy,
      decodeImpl: stubDecode,
    });
    expect(heicRes.ok).toBe(false);
    expect(heicRes.code).toBe('unsupported_format');
  });

  it('throws descriptive ZipPackageError codes for missing CSV, encrypted ZIP, and invalid bytes', async () => {
    const noCsvZip = await buildZipBytes([{ name: 'apple.png', data: TINY_PNG }]);
    await expect(extractZipPackage(noCsvZip)).rejects.toMatchObject({
      name: 'ZipPackageError',
      code: 'no_csv_in_zip',
    });

    const encZip = await buildZipBytes([
      { name: 'cards.csv', data: 'a,b', encryptedFlag: true },
    ]);
    await expect(extractZipPackage(encZip)).rejects.toMatchObject({
      name: 'ZipPackageError',
      code: 'encrypted_zip',
    });

    await expect(extractZipPackage(new Uint8Array([1, 2, 3]))).rejects.toBeInstanceOf(
      ZipPackageError
    );
  });
});
