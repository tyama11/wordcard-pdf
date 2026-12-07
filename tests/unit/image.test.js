import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  isDataImageUrl,
  isHttpUrl,
  isSupportedImageUrl,
  canUsePublicProxy,
  buildProxyUrl,
  parseFaceContent,
  findImageSyntaxErrors,
  extractFaceImageUrls,
  collectCardsImages,
  resolveImageUrl,
  prefetchImages,
  clearImageCache,
} from '../../src/image.js';

const TINY_PNG_BYTES = fs.readFileSync(path.resolve('tests/fixtures/tiny.png'));
const TINY_PNG_DATA_URL = `data:image/png;base64,${TINY_PNG_BYTES.toString('base64')}`;

const stubDecode = vi.fn(async (dataUrl) => {
  if (!dataUrl.startsWith('data:image/png;base64,') && !dataUrl.startsWith('data:image/jpeg;base64,')) {
    throw new Error('Decode failed');
  }
  if (dataUrl.includes('CORRUPT')) {
    throw new Error('Corrupt image');
  }
  return { dataUrl, width: 64, height: 48 };
});

describe('URL validation and proxy eligibility', () => {
  it('validates supported HTTP(S) and data:image URLs', () => {
    expect(isHttpUrl('https://example.com/apple.png')).toBe(true);
    expect(isHttpUrl('http://example.com/photo?id=123')).toBe(true);
    expect(isHttpUrl('https://example.com/with space.png')).toBe(false);
    expect(isHttpUrl('ftp://example.com/a.png')).toBe(false);
    expect(isHttpUrl('javascript:alert(1)')).toBe(false);

    expect(isDataImageUrl(TINY_PNG_DATA_URL)).toBe(true);
    expect(isDataImageUrl('data:text/html;base64,PGgxPg==')).toBe(false);

    expect(isSupportedImageUrl('https://example.com/a.jpg')).toBe(true);
    expect(isSupportedImageUrl(TINY_PNG_DATA_URL)).toBe(true);
    expect(isSupportedImageUrl('plain word')).toBe(false);
  });

  it('allows public hosts for proxy fallback and blocks local/private hosts', () => {
    expect(canUsePublicProxy('https://example.com/img.png')).toBe(true);
    expect(canUsePublicProxy('http://cdn.example.org/path/to/photo')).toBe(true);

    expect(canUsePublicProxy('http://localhost:5173/img.png')).toBe(false);
    expect(canUsePublicProxy('http://127.0.0.1:8080/img.png')).toBe(false);
    expect(canUsePublicProxy('http://192.168.1.10/img.png')).toBe(false);
    expect(canUsePublicProxy('http://10.0.0.5/img.png')).toBe(false);
    expect(canUsePublicProxy('http://172.20.0.1/img.png')).toBe(false);
    expect(canUsePublicProxy('http://169.254.169.254/latest/meta-data')).toBe(false);
    expect(canUsePublicProxy('http://[::1]:3000/a.png')).toBe(false);
    expect(canUsePublicProxy('http://intranet.local/a.png')).toBe(false);
    expect(canUsePublicProxy(TINY_PNG_DATA_URL)).toBe(false);
  });

  it('builds wsrv.nl proxy URL with encoded target', () => {
    const target = 'https://example.com/path/img.png?size=large&v=2';
    expect(buildProxyUrl(target)).toBe(
      `https://wsrv.nl/?url=${encodeURIComponent(target)}`
    );
  });
});

describe('parseFaceContent', () => {
  it('treats a cell containing only a bare HTTP(S) or data:image URL as standaloneImage', () => {
    const res = parseFaceContent('  https://example.com/apple.png  ');
    expect(res).toEqual({
      standaloneImage: true,
      parts: [
        {
          type: 'image',
          url: 'https://example.com/apple.png',
          alt: '',
          raw: 'https://example.com/apple.png',
        },
      ],
    });

    // Extensionless image URL with query params containing '$'
    const queryUrl = 'https://images.example.com/photo-123?token=a$b&w=800';
    const resQuery = parseFaceContent(queryUrl);
    expect(resQuery.standaloneImage).toBe(true);
    expect(resQuery.parts).toEqual([
      { type: 'image', url: queryUrl, alt: '', raw: queryUrl },
    ]);

    const resData = parseFaceContent(TINY_PNG_DATA_URL);
    expect(resData.standaloneImage).toBe(true);
    expect(resData.parts[0].type).toBe('image');
  });

  it('keeps bare URLs mixed with text as plain text (requires ![](URL) when mixed)', () => {
    const res = parseFaceContent('参考URL: https://example.com/page');
    expect(res.standaloneImage).toBe(false);
    expect(res.parts).toEqual([
      { type: 'text', value: '参考URL: https://example.com/page' },
    ]);
  });

  it('treats a cell with a single Markdown image ![alt](url) as standaloneImage', () => {
    const res = parseFaceContent('  ![りんご](https://example.com/apple.png) \n ');
    expect(res).toEqual({
      standaloneImage: true,
      parts: [
        {
          type: 'image',
          url: 'https://example.com/apple.png',
          alt: 'りんご',
          raw: '![りんご](https://example.com/apple.png)',
        },
      ],
    });
  });

  it('parses mixed text, TeX math, and Markdown images together', () => {
    const input = '放物線 $y = x^2$ のグラフ\n![graph](https://example.com/parabola.png?v=$1) と \\ce{H2O}';
    const res = parseFaceContent(input);
    expect(res.standaloneImage).toBe(false);
    expect(res.parts).toEqual([
      { type: 'text', value: '放物線 ' },
      { type: 'inline', value: 'y = x^2' },
      { type: 'text', value: ' のグラフ\n' },
      {
        type: 'image',
        url: 'https://example.com/parabola.png?v=$1',
        alt: 'graph',
        raw: '![graph](https://example.com/parabola.png?v=$1)',
      },
      { type: 'text', value: ' と ' },
      { type: 'inline', value: '\\ce{H2O}' },
    ]);
  });

  it('supports balanced parentheses inside Wikimedia-style image URLs and angle-bracketed URLs', () => {
    const wikiUrl = 'https://upload.wikimedia.org/wikipedia/commons/320px-Red_Apple_(1).jpg';
    const res = parseFaceContent(`りんご ![](${wikiUrl})`);
    expect(res.parts).toEqual([
      { type: 'text', value: 'りんご ' },
      { type: 'image', url: wikiUrl, alt: '', raw: `![](${wikiUrl})` },
    ]);

    const angle = parseFaceContent('図 ![alt](<https://example.com/my image (2).png> "title")');
    expect(angle.parts).toEqual([
      { type: 'text', value: '図 ' },
      {
        type: 'image',
        url: 'https://example.com/my%20image%20(2).png',
        alt: 'alt',
        raw: '![alt](<https://example.com/my image (2).png> "title")',
      },
    ]);
  });

  it('does not treat ![...] without following ( as an image, and respects \\![ escape and math mode', () => {
    expect(parseFaceContent('すごい![注1] テスト').parts).toEqual([
      { type: 'text', value: 'すごい![注1] テスト' },
    ]);

    expect(parseFaceContent('\\![alt](https://example.com/a.png)').parts).toEqual([
      { type: 'text', value: '![alt](https://example.com/a.png)' },
    ]);

    expect(parseFaceContent('$a![b](c)$').parts).toEqual([
      { type: 'inline', value: 'a![b](c)' },
    ]);
  });

  it('reports image syntax errors for unclosed, empty, or unsupported Markdown image URLs', () => {
    expect(findImageSyntaxErrors('りんご ![](https://example.com/a.png')).toEqual([
      {
        source: '![](https://example.com/a.png',
        message: 'Image error: unclosed_syntax',
      },
    ]);

    expect(findImageSyntaxErrors('りんご ![](   )')).toEqual([
      {
        source: '![](   )',
        message: 'Image error: empty_url',
      },
    ]);

    expect(findImageSyntaxErrors('![](javascript:alert(1))')).toEqual([
      {
        source: '![](javascript:alert(1))',
        message: 'Image error: unsupported_url',
      },
    ]);

    // Unclosed image on line 1 does not break TeX parsing on line 2
    const multi = parseFaceContent('![](https://example.com/a.png\n$x^2$');
    expect(multi.parts).toEqual([
      {
        type: 'image-error',
        value: '![](https://example.com/a.png',
        message: 'Image error: unclosed_syntax',
      },
      { type: 'text', value: '\n' },
      { type: 'inline', value: 'x^2' },
    ]);
  });

  it('collects unique URLs and external HTTP(S) URLs across cards', () => {
    const cards = [
      { front: 'https://example.com/1.png', back: 'りんご ![](https://example.com/1.png)' },
      { front: TINY_PNG_DATA_URL, back: '![](https://example.com/2.png)' },
    ];
    expect(extractFaceImageUrls(cards[0].back)).toEqual(['https://example.com/1.png']);
    const collected = collectCardsImages(cards);
    expect(collected.urls).toEqual([
      'https://example.com/1.png',
      TINY_PNG_DATA_URL,
      'https://example.com/2.png',
    ]);
    expect(collected.externalUrls).toEqual([
      'https://example.com/1.png',
      'https://example.com/2.png',
    ]);
  });
});

describe('resolveImageUrl and prefetchImages', () => {
  beforeEach(() => {
    clearImageCache();
    stubDecode.mockClear();
  });

  it('resolves direct fetch without calling proxy and caches result in memory', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(TINY_PNG_BYTES, {
        status: 200,
        headers: { 'content-type': 'image/png' },
      })
    );

    const url = 'https://cdn.example.com/direct.png';
    const r1 = await resolveImageUrl(url, {
      fetchImpl: fetchMock,
      decodeImpl: stubDecode,
    });
    expect(r1.ok).toBe(true);
    expect(r1.viaProxy).toBe(false);
    expect(r1.width).toBe(64);
    expect(r1.height).toBe(48);
    expect(r1.dataUrl).toMatch(/^data:image\/png;base64,/);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Second call hits cache
    const r2 = await resolveImageUrl(url, {
      fetchImpl: fetchMock,
      decodeImpl: stubDecode,
    });
    expect(r2).toEqual(r1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('falls back to wsrv.nl public proxy when direct fetch throws CORS TypeError', async () => {
    const targetUrl = 'https://cors-blocked.example.com/photo.png';
    const expectedProxyUrl = buildProxyUrl(targetUrl);

    const fetchMock = vi.fn(async (reqUrl) => {
      if (reqUrl === targetUrl) {
        throw new TypeError('Failed to fetch');
      }
      if (reqUrl === expectedProxyUrl) {
        return new Response(TINY_PNG_BYTES, {
          status: 200,
          headers: { 'content-type': 'image/png' },
        });
      }
      return new Response('Not found', { status: 404 });
    });

    const res = await resolveImageUrl(targetUrl, {
      fetchImpl: fetchMock,
      decodeImpl: stubDecode,
    });

    expect(res.ok).toBe(true);
    expect(res.viaProxy).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][0]).toBe(targetUrl);
    expect(fetchMock.mock.calls[1][0]).toBe(expectedProxyUrl);
  });

  it('never sends localhost or private IP URLs to the public proxy when direct fetch fails', async () => {
    const localUrl = 'http://localhost:8080/private.png';
    const fetchMock = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });

    const res = await resolveImageUrl(localUrl, {
      fetchImpl: fetchMock,
      decodeImpl: stubDecode,
    });

    expect(res.ok).toBe(false);
    expect(res.code).toBe('fetch_failed');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('identifies HTML web pages as not_an_image without hitting proxy, and allows retry after failure', async () => {
    const pageUrl = 'https://example.com/article';
    let shouldSucceed = false;
    const fetchMock = vi.fn(async () => {
      if (!shouldSucceed) {
        return new Response('<!doctype html><html><body>Hello</body></html>', {
          status: 200,
          headers: { 'content-type': 'text/html; charset=utf-8' },
        });
      }
      return new Response(TINY_PNG_BYTES, {
        status: 200,
        headers: { 'content-type': 'image/png' },
      });
    });

    const failRes = await resolveImageUrl(pageUrl, {
      fetchImpl: fetchMock,
      decodeImpl: stubDecode,
    });
    expect(failRes.ok).toBe(false);
    expect(failRes.code).toBe('not_an_image');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Failures are not cached so retrying after fixing works
    shouldSucceed = true;
    const retryRes = await resolveImageUrl(pageUrl, {
      fetchImpl: fetchMock,
      decodeImpl: stubDecode,
    });
    expect(retryRes.ok).toBe(true);
  });

  it('prefetches unique URLs with progress reporting', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(TINY_PNG_BYTES, {
        status: 200,
        headers: { 'content-type': 'image/png' },
      })
    );
    const progressSteps = [];
    const map = await prefetchImages(
      [
        'https://example.com/a.png',
        'https://example.com/b.png',
        'https://example.com/a.png',
      ],
      {
        fetchImpl: fetchMock,
        decodeImpl: stubDecode,
        onProgress: (done, total) => progressSteps.push([done, total]),
      }
    );

    expect(map.size).toBe(2);
    expect(map.get('https://example.com/a.png')?.ok).toBe(true);
    expect(map.get('https://example.com/b.png')?.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(progressSteps).toEqual([
      [1, 2],
      [2, 2],
    ]);
  });
});
