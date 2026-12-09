import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import { buildZipBytes } from '../helpers/zip.js';

const STANDARD_FONTS_DIR = path.resolve('node_modules/pdfjs-dist/standard_fonts/') + '/';

const DARK_SQUARE_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="160"><rect width="240" height="160" fill="#111111"/></svg>';

test.describe('ZIP with bundled photos E2E', () => {
  test('uploads a .zip containing CSV and photos, renders photo faces into PDF, and makes zero external requests', async ({
    page,
  }) => {
    let externalRequests = 0;
    await page.route('https://**', async (route) => {
      externalRequests++;
      await route.abort();
    });

    await page.goto('/');

    const csvText = [
      '表,裏',
      'apple.svg,りんご',
      '"問題: 次の図は何ですか？\nphotos/diagram.svg",ミトコンドリア',
    ].join('\n');

    const zipBytes = await buildZipBytes([
      { name: '__MACOSX/._cards.csv', data: 'junk', method: 0 },
      { name: 'cards.csv', data: csvText, method: 8 },
      { name: 'apple.svg', data: DARK_SQUARE_SVG, method: 8 },
      { name: 'photos/diagram.svg', data: DARK_SQUARE_SVG, method: 8 },
    ]);

    await page.setInputFiles('#file-input', {
      name: 'photo-cards.zip',
      mimeType: 'application/zip',
      buffer: Buffer.from(zipBytes),
    });

    await expect(page.locator('#card-summary')).toContainText('2枚のカード');

    const infoAlert = page.locator('#alert-container .alert-info');
    await expect(infoAlert).toBeVisible();
    await expect(infoAlert).toContainText('ZIP内の写真 2件');
    await expect(page.locator('#alert-container .alert-warning')).not.toBeVisible();

    const downloadPromise = page.waitForEvent('download');
    await page.click('#generate-btn');
    await expect(page.locator('#confirm-dialog')).not.toBeVisible();

    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('photo-cards.pdf');
    expect(externalRequests).toBe(0);

    const downloadPath = await download.path();
    const pdfBytes = fs.readFileSync(downloadPath);
    const pdfDoc = await pdfjsLib.getDocument({
      data: new Uint8Array(pdfBytes),
      standardFontDataUrl: STANDARD_FONTS_DIR,
    }).promise;
    expect(pdfDoc.numPages).toBe(2);

    // Verify page 1 contains embedded card images via PDF operator list
    const page1 = await pdfDoc.getPage(1);
    const ops = await page1.getOperatorList();
    const paintImageOps = ops.fnArray.filter(
      (fn) =>
        fn === pdfjsLib.OPS.paintImageXObject ||
        fn === pdfjsLib.OPS.paintInlineImageXObject
    );
    expect(paintImageOps.length).toBe(2);
  });

  test('warns immediately and opens confirm dialog when CSV references a photo filename missing from the ZIP', async ({
    page,
  }) => {
    await page.goto('/');

    const zipBytes = await buildZipBytes([
      { name: 'cards.csv', data: '表,裏\nmissing_photo.jpg,テスト' },
      { name: 'other.svg', data: DARK_SQUARE_SVG },
    ]);

    await page.setInputFiles('#file-input', {
      name: 'missing-photo.zip',
      mimeType: 'application/zip',
      buffer: Buffer.from(zipBytes),
    });

    const warning = page.locator('#alert-container .alert-warning');
    await expect(warning).toBeVisible();
    await expect(warning).toContainText('missing_photo.jpg');
    await expect(warning).toContainText('ZIP内に該当する画像ファイルが見つかりません');

    await page.click('#generate-btn');
    const dialog = page.locator('#confirm-dialog');
    await expect(dialog).toBeVisible();
    await expect(page.locator('#confirm-dialog-list')).toContainText('missing_photo.jpg');

    const downloadPromise = page.waitForEvent('download');
    await page.click('#dialog-proceed-btn');
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('missing-photo.pdf');
  });

  test('shows clear error message when uploaded ZIP contains no CSV file', async ({ page }) => {
    await page.goto('/');

    const zipBytes = await buildZipBytes([
      { name: 'only_photo.svg', data: DARK_SQUARE_SVG },
    ]);

    await page.setInputFiles('#file-input', {
      name: 'photos-only.zip',
      mimeType: 'application/zip',
      buffer: Buffer.from(zipBytes),
    });

    const errAlert = page.locator('#alert-container .alert-error');
    await expect(errAlert).toBeVisible();
    await expect(errAlert).toContainText('ZIPファイル内にCSVファイル');
    await expect(page.locator('#generate-btn')).toBeDisabled();
  });
});
