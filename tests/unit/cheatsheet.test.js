import { describe, it, expect } from 'vitest';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import {
  normalizeColumns,
  paginateCheatsheetRows,
  assembleCheatsheetPdf,
} from '../../src/cheatsheet.js';
import { cheatsheetFilenameFor } from '../../src/csv.js';

// 1x1 white PNG data URL
const TINY_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==';

describe('cheatsheetFilenameFor', () => {
  it('appends -cheatsheet.pdf after stripping supported extensions', () => {
    expect(cheatsheetFilenameFor('english.csv')).toBe('english-cheatsheet.pdf');
    expect(cheatsheetFilenameFor('vocab.TSV')).toBe('vocab-cheatsheet.pdf');
    expect(cheatsheetFilenameFor('photos.zip')).toBe('photos-cheatsheet.pdf');
    expect(cheatsheetFilenameFor('')).toBe('wordcards-cheatsheet.pdf');
    expect(cheatsheetFilenameFor(null)).toBe('wordcards-cheatsheet.pdf');
  });
});

describe('normalizeColumns', () => {
  it('accepts 1 or 2 and defaults to 2 for other values', () => {
    expect(normalizeColumns(1)).toBe(1);
    expect(normalizeColumns('1')).toBe(1);
    expect(normalizeColumns(2)).toBe(2);
    expect(normalizeColumns('2')).toBe(2);
    expect(normalizeColumns(3)).toBe(2);
    expect(normalizeColumns(undefined)).toBe(2);
  });
});

describe('paginateCheatsheetRows', () => {
  it('returns empty array for empty input', () => {
    expect(
      paginateCheatsheetRows([], {
        columns: 2,
        firstPageColHeight: 100,
        nextPageColHeight: 120,
      })
    ).toEqual([]);
  });

  it('paginates rows across 1 column and multiple pages without splitting rows', () => {
    const pages = paginateCheatsheetRows([40, 40, 40, 50, 50], {
      columns: 1,
      firstPageColHeight: 90,
      nextPageColHeight: 100,
    });
    expect(pages).toEqual([
      [[0, 1]],
      [[2, 3]],
      [[4]],
    ]);
  });

  it('fills left column then right column before starting page 2 in 2-column mode', () => {
    const pages = paginateCheatsheetRows([40, 40, 40, 40, 40], {
      columns: 2,
      firstPageColHeight: 90,
      nextPageColHeight: 100,
    });
    expect(pages).toEqual([
      [
        [0, 1],
        [2, 3],
      ],
      [
        [4],
        [],
      ],
    ]);
  });

  it('places an oversized single row in an empty column without infinite loop', () => {
    const pages = paginateCheatsheetRows([250, 30], {
      columns: 2,
      firstPageColHeight: 100,
      nextPageColHeight: 100,
    });
    expect(pages).toEqual([
      [
        [0],
        [1],
      ],
    ]);
  });
});

describe('assembleCheatsheetPdf', () => {
  it('assembles a multi-page A4 portrait PDF', async () => {
    const pdfBytes = assembleCheatsheetPdf([TINY_PNG, TINY_PNG]);
    const pdfDoc = await pdfjsLib.getDocument({ data: pdfBytes }).promise;
    expect(pdfDoc.numPages).toBe(2);

    for (let p = 1; p <= 2; p++) {
      const page = await pdfDoc.getPage(p);
      const [x1, y1, x2, y2] = page.view;
      expect(Math.abs(x2 - x1 - 595.28)).toBeLessThan(0.1);
      expect(Math.abs(y2 - y1 - 841.89)).toBeLessThan(0.1);
    }
  });
});
