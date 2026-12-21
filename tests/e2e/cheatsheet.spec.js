import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';

const STANDARD_FONTS_DIR = path.resolve('node_modules/pdfjs-dist/standard_fonts/') + '/';

test.describe('Cheat Sheet PDF feature', () => {
  test('generates 2-column and 1-column red-sheet cheat sheet PDFs and persists settings', async ({ page }) => {
    await page.goto('/');

    const csBtn = page.locator('#generate-cheatsheet-btn');
    await expect(csBtn).toBeDisabled();

    // Load a clean CSV with TeX & text
    const csvPath = path.resolve('tests/fixtures/dialog-valid.csv');
    await page.setInputFiles('#file-input', csvPath);
    await expect(csBtn).toBeEnabled();

    // Default 2-column download
    const dl1Promise = page.waitForEvent('download');
    await csBtn.click();
    const dl1 = await dl1Promise;
    expect(dl1.suggestedFilename()).toBe('dialog-valid-cheatsheet.pdf');

    const pdfBytes1 = fs.readFileSync(await dl1.path());
    const doc1 = await pdfjsLib.getDocument({
      data: new Uint8Array(pdfBytes1),
      standardFontDataUrl: STANDARD_FONTS_DIR,
    }).promise;
    expect(doc1.numPages).toBeGreaterThanOrEqual(1);
    const p1 = await doc1.getPage(1);
    const [x1, y1, x2, y2] = p1.view;
    expect(Math.abs(x2 - x1 - 595.28)).toBeLessThan(0.1);
    expect(Math.abs(y2 - y1 - 841.89)).toBeLessThan(0.1);

    // Duplex print notice stays hidden for cheat sheets
    await expect(page.locator('#print-notice')).toBeHidden();

    // Front-monochrome checkbox is disabled while red-sheet mode is off
    const frontMono = page.locator('#cheatsheet-front-mono');
    await expect(frontMono).toBeDisabled();

    // Change options: 1 column + red-sheet mode + front monochrome, verify persistence across reload
    await page.selectOption('#cheatsheet-columns', '1');
    await page.check('#cheatsheet-red-sheet');
    await expect(frontMono).toBeEnabled();
    await page.check('#cheatsheet-front-mono');
    await page.reload();

    await expect(page.locator('#cheatsheet-columns')).toHaveValue('1');
    await expect(page.locator('#cheatsheet-red-sheet')).toBeChecked();
    await expect(frontMono).toBeEnabled();
    await expect(frontMono).toBeChecked();

    // Upload CSV with TeX error -> clicking cheat sheet button opens confirm dialog -> proceed downloads PDF
    const appCsvPath = path.resolve('tests/fixtures/app.csv');
    await page.setInputFiles('#file-input', appCsvPath);

    const dl2Promise = page.waitForEvent('download');
    await csBtn.click();
    await expect(page.locator('#confirm-dialog')).toBeVisible();
    await page.click('#dialog-proceed-btn');
    const dl2 = await dl2Promise;
    expect(dl2.suggestedFilename()).toBe('app-cheatsheet.pdf');

    const pdfBytes2 = fs.readFileSync(await dl2.path());
    const doc2 = await pdfjsLib.getDocument({
      data: new Uint8Array(pdfBytes2),
      standardFontDataUrl: STANDARD_FONTS_DIR,
    }).promise;
    expect(doc2.numPages).toBeGreaterThanOrEqual(1);
  });
});
