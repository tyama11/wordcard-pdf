import fs from 'node:fs';
import { test, expect } from '@playwright/test';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import path from 'node:path';

const STANDARD_FONTS_DIR = path.resolve('node_modules/pdfjs-dist/standard_fonts/') + '/';

const BLACK_BOX_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="160"><rect width="240" height="160" fill="#111111"/></svg>';
const BLACK_BOX_DATA_URL = `data:image/svg+xml;utf8,${encodeURIComponent(BLACK_BOX_SVG)}`;

test.describe('Image URL rendering and proxy fallback E2E', () => {
  test('renderFace renders standalone image and mixed text+image while respecting hole padding', async ({
    page,
  }) => {
    await page.goto('/');

    const result = await page.evaluate(async (svgDataUrl) => {
      const m = await import('/src/tex.js');

      async function inspectRender(text, opts = {}) {
        const url = await m.renderFace(text, { dpi: 300, ...opts });
        const img = new Image();
        img.src = url;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0);
        const { data } = ctx.getImageData(0, 0, c.width, c.height);

        let darkTotal = 0;
        let darkInLeftHoleBand = 0;
        // 13 mm at 300 dpi is ~153.5 px; check x < 145 px stays clean white when holeSide='left'
        for (let y = 0; y < c.height; y++) {
          for (let x = 0; x < c.width; x++) {
            const idx = (y * c.width + x) * 4;
            if (data[idx] < 128 && data[idx + 1] < 128 && data[idx + 2] < 128) {
              darkTotal++;
              if (x < 145) darkInLeftHoleBand++;
            }
          }
        }
        return {
          width: c.width,
          height: c.height,
          darkTotal,
          darkInLeftHoleBand,
          fit: m.getLastFitInfo(),
        };
      }

      const standalone = await inspectRender(svgDataUrl, { holeSide: 'left' });
      const mixed = await inspectRender(`りんご $x^2$\n![図](${svgDataUrl})`, {
        holeSide: 'left',
      });
      return { standalone, mixed };
    }, BLACK_BOX_DATA_URL);

    expect(result.standalone.width).toBe(1075);
    expect(result.standalone.height).toBe(650);
    expect(result.standalone.darkTotal).toBeGreaterThan(100_000);
    expect(result.standalone.darkInLeftHoleBand).toBe(0);

    expect(result.mixed.width).toBe(1075);
    expect(result.mixed.height).toBe(650);
    expect(result.mixed.fit.fits).toBe(true);
    expect(result.mixed.darkTotal).toBeGreaterThan(20_000);
    expect(result.mixed.darkInLeftHoleBand).toBe(0);
  });

  test('fetches direct image URLs, falls back to wsrv.nl on CORS failure, and downloads valid PDF', async ({
    page,
  }) => {
    let proxyRequests = 0;

    await page.route('https://direct-ok.example/**', async (route) => {
      await route.fulfill({
        status: 200,
        headers: {
          'content-type': 'image/svg+xml',
          'access-control-allow-origin': '*',
        },
        body: BLACK_BOX_SVG,
      });
    });

    await page.route('https://cors-blocked.example/**', async (route) => {
      await route.abort('failed');
    });

    await page.route('https://wsrv.nl/**', async (route) => {
      proxyRequests++;
      const reqUrl = new URL(route.request().url());
      const target = reqUrl.searchParams.get('url') || '';
      if (target.startsWith('https://cors-blocked.example/')) {
        await route.fulfill({
          status: 200,
          headers: {
            'content-type': 'image/svg+xml',
            'access-control-allow-origin': '*',
          },
          body: BLACK_BOX_SVG,
        });
      } else {
        await route.fulfill({ status: 404, body: 'Not found' });
      }
    });

    await page.goto('/');

    const csvContent = [
      '表,裏',
      'https://direct-ok.example/apple.svg,りんご',
      '"図解 ![](https://cors-blocked.example/diagram.svg)",解説テキスト',
    ].join('\n');

    await page.setInputFiles('#file-input', {
      name: 'images.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(csvContent, 'utf-8'),
    });

    const infoAlert = page.locator('#alert-container .alert-info');
    await expect(infoAlert).toBeVisible();
    await expect(infoAlert).toContainText('2');
    await expect(infoAlert).toContainText('wsrv.nl');

    const downloadPromise = page.waitForEvent('download');
    await page.click('#generate-btn');
    await expect(page.locator('#confirm-dialog')).not.toBeVisible();

    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('images.pdf');
    expect(proxyRequests).toBe(1);

    const downloadPath = await download.path();
    const pdfBytes = fs.readFileSync(downloadPath);
    const pdfDoc = await pdfjsLib.getDocument({
      data: new Uint8Array(pdfBytes),
      standardFontDataUrl: STANDARD_FONTS_DIR,
    }).promise;
    expect(pdfDoc.numPages).toBe(2);
  });

  test('opens confirmation dialog when image fetch fails on both direct and proxy, and proceeds on confirm', async ({
    page,
  }) => {
    await page.route('https://broken-img.example/**', async (route) => {
      await route.abort('failed');
    });
    await page.route('https://wsrv.nl/**', async (route) => {
      await route.fulfill({
        status: 404,
        headers: { 'access-control-allow-origin': '*' },
        body: 'Not found',
      });
    });

    await page.goto('/');

    const csvContent = '表,裏\nhttps://broken-img.example/404.png,テスト\n';
    await page.setInputFiles('#file-input', {
      name: 'broken-image.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(csvContent, 'utf-8'),
    });

    await page.click('#generate-btn');

    const dialog = page.locator('#confirm-dialog');
    await expect(dialog).toBeVisible();
    await expect(page.locator('#confirm-dialog-title')).toContainText('画像の読み込み・記法に問題が1件あります');
    await expect(page.locator('#confirm-dialog-list')).toContainText('https://broken-img.example/404.png');

    const downloadPromise = page.waitForEvent('download');
    await page.click('#dialog-proceed-btn');
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('broken-image.pdf');
  });
});
