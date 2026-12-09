// Card face rendering: text with embedded TeX -> HTML (inline SVG math) -> PNG.
// Browser module. See docs/SPEC.md "Text / LaTeX" and "Card rendering and auto-fit".

import { mathjax } from '@mathjax/src/js/mathjax.js';
import { TeX } from '@mathjax/src/js/input/tex.js';
import { SVG } from '@mathjax/src/js/output/svg.js';
import { browserAdaptor } from '@mathjax/src/js/adaptors/browserAdaptor.js';
import { RegisterHTMLHandler } from '@mathjax/src/js/handlers/html.js';
import '@mathjax/src/js/input/tex/base/BaseConfiguration.js';
import '@mathjax/src/js/input/tex/ams/AmsConfiguration.js';
import '@mathjax/src/js/input/tex/newcommand/NewcommandConfiguration.js';
import { NoUndefinedConfiguration } from '@mathjax/src/js/input/tex/noundefined/NoUndefinedConfiguration.js';
import '@mathjax/src/js/input/tex/mhchem/MhchemConfiguration.js';
import { MathJaxNewcmFont } from '@mathjax/mathjax-newcm-font/js/svg.js';
// MathJax v4 fonts split rarely used glyphs into "dynamic" files that are normally fetched at
// runtime. We bundle the math-relevant ones statically (each registers itself on import) and
// make MathJax's loader synchronous, so no network access is ever needed. Glyphs from files not
// listed here (e.g. Cyrillic, Hebrew, Braille) fall back to the browser's text rendering.
import '@mathjax/mathjax-newcm-font/js/svg/dynamic/accents.js';
import '@mathjax/mathjax-newcm-font/js/svg/dynamic/arrows.js';
import '@mathjax/mathjax-newcm-font/js/svg/dynamic/calligraphic.js';
import '@mathjax/mathjax-newcm-font/js/svg/dynamic/double-struck.js';
import '@mathjax/mathjax-newcm-font/js/svg/dynamic/fraktur.js';
import '@mathjax/mathjax-newcm-font/js/svg/dynamic/latin.js';
import '@mathjax/mathjax-newcm-font/js/svg/dynamic/marrows.js';
import '@mathjax/mathjax-newcm-font/js/svg/dynamic/math.js';
import '@mathjax/mathjax-newcm-font/js/svg/dynamic/mshapes.js';
import '@mathjax/mathjax-newcm-font/js/svg/dynamic/script.js';
import '@mathjax/mathjax-newcm-font/js/svg/dynamic/shapes.js';
import '@mathjax/mathjax-newcm-font/js/svg/dynamic/symbols.js';
import '@mathjax/mathjax-newcm-font/js/svg/dynamic/variants.js';
import html2canvas from 'html2canvas-pro';
import { splitTex } from './texsplit.js';
import {
  parseFaceContent,
  extractFaceImageUrls,
  getCachedImage,
  prefetchImages,
} from './image.js';
import { CARD, facePadding } from './layout.js';
import { t } from './i18n.js';

export { splitTex };

const MM_PER_IN = 25.4;
const CSS_DPI = 96;
const PX_PER_MM = CSS_DPI / MM_PER_IN;

/** Card face width in CSS px (91 mm at 96 dpi = 343.94 px). */
export const FACE_WIDTH_PX = CARD.width * PX_PER_MM;
/** Card face height in CSS px (55 mm at 96 dpi = 207.87 px). */
export const FACE_HEIGHT_PX = CARD.height * PX_PER_MM;
/** Auto-fit font-size range and resolution in CSS px. */
export const FIT_MIN_PX = 6;
export const FIT_MAX_PX = 48;
export const FIT_STEP_PX = 0.5;

const FONT_FAMILY = '"Hiragino Sans","Noto Sans JP","Yu Gothic","Meiryo",sans-serif';
const ERROR_COLOR = '#c00';
const STYLE_ID = 'wordcard-tex-styles';

// Intercept undefined control sequence creation to mark the node with its name.
if (NoUndefinedConfiguration && NoUndefinedConfiguration.fallback) {
  NoUndefinedConfiguration.fallback.macro = function (parser, name) {
    const textNode = parser.create('text', '\\' + name);
    const options = parser.options.noundefined;
    const def = {};
    for (const id of ['color', 'background', 'size']) {
      if (options[id]) {
        def['math' + id] = options[id];
      }
    }
    const node = parser.create('node', 'mtext', [], def, textNode);
    node.setProperty('noundefined', '\\' + name);
    parser.Push(node);
  };
}

/**
 * mhchem emits Private Use Area code points whose glyphs live in the separate
 * `mathjax-mhchem-font-extension` package (not a dependency). Map them to standard
 * Unicode arrows/bonds that the bundled New CM font provides (stretchy where needed).
 * @type {Record<string, string>}
 */
const MHCHEM_CHAR_MAP = {
  '\uE408': '\u21CC', // rightleftharpoons
  '\uE409': '\u21CC', // Rightleftharpoons (approx.)
  '\uE40A': '\u21CC', // Leftrightharpoons (approx.)
  '\uE410': '\u22EF', // tripledash (approx.)
  '\uE411': '=', // bond ~- (approx.)
  '\uE412': '\u2261', // bond ~-- (approx.)
  '\uE413': '\u2261', // bond -~- (approx.)
  '\uE428': '\u27F5', // long left arrow
  '\uE429': '\u27F6', // long right arrow
  '\uE42A': '\u27F7', // long left-right arrow
  '\uE42B': '\u21C4', // left-right arrows
  '\uE42C': '\u2190', // left arrow
  '\uE42D': '\u2192', // right arrow
  '\uE42E': '\u2194', // left-right arrow
};
const MHCHEM_CHAR_RE = /[\uE408-\uE40A\uE410-\uE413\uE428-\uE42E]/g;

/**
 * TeX post-filter replacing mhchem PUA characters in token nodes (see MHCHEM_CHAR_MAP).
 * @param {{data: {root: any}}} arg
 */
function remapMhchemChars({ data }) {
  data.root.walkTree((node) => {
    if (!node.isToken) return;
    for (const child of node.childNodes) {
      if (!child.isKind('text')) continue;
      const text = child.getText();
      const mapped = text.replace(MHCHEM_CHAR_RE, (c) => MHCHEM_CHAR_MAP[c] || c);
      if (mapped !== text) child.setText(mapped);
    }
  });
}

/** @type {string[]} List of undefined control sequences found during current TeX compilation. */
let currentUndefinedCS = [];

/**
 * TeX post-filter collecting undefined control sequences from the parsed MathItem root.
 * @param {{data: {root: any}}} arg
 */
function collectUndefinedCS({ data }) {
  data.root.walkTree((node) => {
    let name = node.getProperty ? node.getProperty('noundefined') : null;
    if (!name && node.isKind && node.isKind('merror')) {
      const err = node.attributes?.get('data-mjx-error');
      if (err) {
        const m = /^Undefined control sequence (\S+)/.exec(err);
        if (m) name = m[1];
      }
    }
    if (!name && node.isKind && node.isKind('mtext') && node.attributes?.get('mathcolor') === 'red') {
      const t = node.childNodes?.[0]?.getText ? node.childNodes[0].getText() : '';
      if (t.startsWith('\\')) name = t;
    }
    if (name) {
      currentUndefinedCS.push(name);
    }
  });
}

/** @type {{html: any, adaptor: any} | null} */
let mj = null;

/**
 * Lazily create the MathJax document (needs a browser `document`).
 * @returns {{html: any, adaptor: any}}
 */
function getMathJax() {
  if (mj) return mj;
  // Dynamic font files are statically imported above, so "loading" is a no-op;
  // files that were not imported keep their default setup and are marked failed.
  mathjax.asyncLoad = () => {};
  mathjax.asyncIsSynchronous = true;
  const adaptor = browserAdaptor();
  RegisterHTMLHandler(adaptor);
  const tex = new TeX({
    packages: ['base', 'ams', 'newcommand', 'noundefined', 'mhchem'],
    formatError: (_jax, err) => {
      throw err;
    },
  });
  tex.postFilters.add(remapMhchemChars, -1);
  tex.postFilters.add(collectUndefinedCS, 0);
  // Text in math (\text, CJK identifiers, glyphs missing from the math font) uses the card font.
  const svg = new SVG({
    fontData: MathJaxNewcmFont,
    fontCache: 'none',
    mtextFont: FONT_FAMILY,
    unknownFamily: FONT_FAMILY,
  });
  // mhchem marks its arrows with the '-mhchem' variant, which normally comes from a separate
  // font extension; alias it to 'normal' so arrows render with the bundled font.
  if (!svg.font.getVariant('-mhchem')) svg.font.createVariant('-mhchem', 'normal');
  const html = mathjax.document(document, { InputJax: tex, OutputJax: svg });
  if (!document.getElementById(STYLE_ID)) {
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent =
      adaptor.textContent(svg.styleSheet(html)) +
      '\n.wordcard-face mjx-container[jax="SVG"][display="true"]{margin:0.25em 0;}';
    document.head.appendChild(style);
  }
  mj = { html, adaptor };
  return mj;
}

/**
 * Looks up the i18n translation key and params for a TeX error message.
 * @param {string} message English error message
 * @returns {{ key: string, params?: Record<string, any> }}
 */
export function getTexErrorKeyAndParams(message) {
  const msg = String(message ?? '').trim();

  // Missing argument for \X
  const missingArg = /^Missing argument for (\\\S+|\S+?)(?:\.|$)/.exec(msg);
  if (missingArg) {
    return { key: 'tex.error.missingArg', params: { cmd: missingArg[1] } };
  }

  // Missing close brace
  if (/^Missing close brace(?:\.|$)/.test(msg)) {
    return { key: 'tex.error.missingCloseBrace' };
  }

  // Extra close brace / Extra open brace or missing close brace
  if (/^Extra (?:close brace|open brace or missing close brace)(?:\.|$)/.test(msg)) {
    return { key: 'tex.error.unbalancedBraces' };
  }

  // Undefined control sequence \X
  const undef = /^Undefined control sequence (\\\S+|\S+?)(?:\.|$)/.exec(msg);
  if (undef) {
    return { key: 'tex.error.undefinedCommand', params: { cmd: undef[1] } };
  }

  // Unclosed math delimiter $ (also $$ \( \[)
  const unclosed = /^Unclosed math delimiter (\$\$|\$|\\\(|\\\[)/.exec(msg);
  if (unclosed) {
    const delim = unclosed[1];
    let open = delim;
    let close = delim;
    if (delim === '\\(') close = '\\)';
    else if (delim === '\\[') close = '\\]';
    return { key: 'tex.error.unclosedDelimiter', params: { delim, open, close } };
  }

  // Double exponent / Double subscript
  if (/^Double (?:exponent|subscript)/.test(msg)) {
    return { key: 'tex.error.doubleScript' };
  }

  // Image errors
  if (msg === 'Image error: unclosed_syntax') {
    return { key: 'image.error.unclosedSyntax' };
  }
  if (msg === 'Image error: empty_url') {
    return { key: 'image.error.emptyUrl' };
  }
  if (msg === 'Image error: unsupported_url') {
    return { key: 'image.error.unsupportedUrl' };
  }
  if (msg === 'Image error: not_an_image') {
    return { key: 'image.error.notAnImage' };
  }
  if (msg === 'Image error: timeout') {
    return { key: 'image.error.timeout' };
  }
  if (msg === 'Image error: invalid_data_url') {
    return { key: 'image.error.invalidDataUrl' };
  }
  if (msg === 'Image error: fetch_failed') {
    return { key: 'image.error.fetchFailed' };
  }
  if (msg === 'Image error: zip_missing') {
    return { key: 'image.error.zipMissing' };
  }
  if (msg === 'Image error: local_requires_zip') {
    return { key: 'image.error.localRequiresZip' };
  }
  if (msg === 'Image error: unsupported_format') {
    return { key: 'image.error.unsupportedFormat' };
  }
  if (msg === 'Image error: invalid_zip_image') {
    return { key: 'image.error.invalidZipImage' };
  }

  // Fallback
  return { key: 'tex.error.unknown', params: { msg } };
}

/**
 * Returns localized explanation for a TeX error message.
 * @param {string} message English error message
 * @returns {string} Localized explanation
 */
export function explainTexErrorLocalized(message) {
  const { key, params } = getTexErrorKeyAndParams(message);
  return t(key, params);
}

/**
 * Translate a TeX error message to Japanese for user guidance.
 * @param {string} message English error message
 * @returns {string} Japanese explanation
 */
export function explainTexError(message) {
  const msg = String(message ?? '').trim();

  // Missing argument for \X -> 「\X の { } の中身が足りません」
  const missingArg = /^Missing argument for (\\\S+|\S+?)(?:\.|$)/.exec(msg);
  if (missingArg) {
    return `${missingArg[1]} の { } の中身が足りません`;
  }

  // Missing close brace -> 「閉じかっこ } が足りません」
  if (/^Missing close brace(?:\.|$)/.test(msg)) {
    return '閉じかっこ } が足りません';
  }

  // Extra close brace / Extra open brace or missing close brace -> 「かっこ { } の数が合っていません」
  if (/^Extra (?:close brace|open brace or missing close brace)(?:\.|$)/.test(msg)) {
    return 'かっこ { } の数が合っていません';
  }

  // Undefined control sequence \X -> 「\X という命令はありません（つづりを確認してください）」
  const undef = /^Undefined control sequence (\\\S+|\S+?)(?:\.|$)/.exec(msg);
  if (undef) {
    return `${undef[1]} という命令はありません（つづりを確認してください）`;
  }

  // Unclosed math delimiter $ (also $$ \( \[) -> 「$ が閉じられていません（数式は $ と $ ではさみます）」 adapted per delimiter
  const unclosed = /^Unclosed math delimiter (\$\$|\$|\\\(|\\\[)/.exec(msg);
  if (unclosed) {
    const delim = unclosed[1];
    let open = delim;
    let close = delim;
    if (delim === '\\(') close = '\\)';
    else if (delim === '\\[') close = '\\]';
    return `${delim} が閉じられていません（数式は ${open} と ${close} ではさみます）`;
  }

  // Double exponent / Double subscript -> 「^ や _ が続けて使われています。{ } でまとめてください」
  if (/^Double (?:exponent|subscript)/.test(msg)) {
    return '^ や _ が続けて使われています。{ } でまとめてください';
  }

  // Image errors
  if (msg === 'Image error: unclosed_syntax') {
    return '画像の記法 ![](URL) の閉じかっこ ) が足りません';
  }
  if (msg === 'Image error: empty_url') {
    return '画像のURLが空です（![](https://...) のようにURLを指定してください）';
  }
  if (msg === 'Image error: unsupported_url') {
    return '対応していない画像URLです（https:// または http:// で始まるURLを指定してください）';
  }
  if (msg === 'Image error: not_an_image') {
    return '画像ファイルではありません（Webページではなく画像自体のURLを指定してください）';
  }
  if (msg === 'Image error: timeout') {
    return '画像の取得がタイムアウトしました（通信状況またはURLを確認してください）';
  }
  if (msg === 'Image error: invalid_data_url') {
    return '画像データ（data:image/...）を読み込めませんでした';
  }
  if (msg === 'Image error: fetch_failed') {
    return '画像を取得できませんでした（URLのリンク切れやアクセス制限を確認してください）';
  }
  if (msg === 'Image error: zip_missing') {
    return 'ZIP内に該当する画像ファイルが見つかりません（ファイル名を確認してください）';
  }
  if (msg === 'Image error: local_requires_zip') {
    return 'ローカルの画像ファイルを使う場合は、CSVと画像を1つのZIPファイルにまとめて読み込んでください';
  }
  if (msg === 'Image error: unsupported_format') {
    return 'このブラウザでは非対応の画像形式（HEICなど）です。JPEGまたはPNGに変換してください';
  }
  if (msg === 'Image error: invalid_zip_image') {
    return 'ZIP内の画像ファイルを読み込めませんでした（画像が破損していないか確認してください）';
  }

  // Fallback -> 「数式の書き方に誤りがあります（<original>）」
  return `数式の書き方に誤りがあります（${msg}）`;
}

/**
 * Find TeX syntax errors in cell text.
 * Reuses the lazily created MathJax document.
 * Ignores `$` inside image URLs or Markdown `![alt](url)` tokens.
 * @param {string} text
 * @returns {{source: string, message: string, ja: string}[]} Array of error details for each invalid math part
 */
export function findTexErrors(text, { zipIndex = null } = {}) {
  const errors = [];
  const { parts } = parseFaceContent(text, { zipIndex });
  const { html } = getMathJax();

  for (const p of parts) {
    if (p.type === 'error') {
      errors.push({
        source: p.value,
        message: p.message,
        ja: explainTexError(p.message),
      });
    } else if (p.type === 'inline' || p.type === 'display') {
      currentUndefinedCS = [];
      try {
        html.convert(p.value, { display: p.type === 'display', em: 16, ex: 8 });
        for (const cs of currentUndefinedCS) {
          const msg = `Undefined control sequence ${cs}`;
          errors.push({
            source: p.value,
            message: msg,
            ja: explainTexError(msg),
          });
        }
      } catch (err) {
        const msg = err?.message || String(err);
        errors.push({
          source: p.value,
          message: msg,
          ja: explainTexError(msg),
        });
      }
    }
  }
  return errors;
}

/**
 * Find all errors (TeX syntax, Markdown image syntax, and failed image fetches) in cell text.
 * @param {string} text
 * @param {Map<string, any> | null} [resolvedImages=null]
 * @returns {Array<{ kind: 'tex' | 'image', source: string, message: string, ja: string }>}
 */
export function findFaceErrors(text, resolvedImages = null, { zipIndex = null } = {}) {
  const errors = [];
  const { parts } = parseFaceContent(text, { zipIndex });
  const { html } = getMathJax();

  for (const p of parts) {
    if (p.type === 'error') {
      errors.push({
        kind: 'tex',
        source: p.value,
        message: p.message,
        ja: explainTexError(p.message),
      });
    } else if (p.type === 'inline' || p.type === 'display') {
      currentUndefinedCS = [];
      try {
        html.convert(p.value, { display: p.type === 'display', em: 16, ex: 8 });
        for (const cs of currentUndefinedCS) {
          const msg = `Undefined control sequence ${cs}`;
          errors.push({
            kind: 'tex',
            source: p.value,
            message: msg,
            ja: explainTexError(msg),
          });
        }
      } catch (err) {
        const msg = err?.message || String(err);
        errors.push({
          kind: 'tex',
          source: p.value,
          message: msg,
          ja: explainTexError(msg),
        });
      }
    } else if (p.type === 'image-error') {
      errors.push({
        kind: 'image',
        source: p.value,
        message: p.message,
        ja: explainTexError(p.message),
      });
    } else if (p.type === 'image' && resolvedImages) {
      const res = resolvedImages.get(p.url);
      if (res && !res.ok) {
        errors.push({
          kind: 'image',
          source: p.raw,
          message: res.message,
          ja: explainTexError(res.message),
        });
      }
    }
  }

  return errors;
}

/**
 * Escape text for safe insertion into HTML.
 * @param {string} s
 * @returns {string}
 */
function escapeHtml(s) {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Convert a plain-text part to HTML (escaped, newlines as <br>).
 * @param {string} s
 * @returns {string}
 */
function textToHtml(s) {
  return escapeHtml(s).replace(/\r\n|\r|\n/g, '<br>');
}

/**
 * Render one TeX expression to an HTML string containing a self-contained SVG.
 * Invalid TeX yields the raw source in red.
 * @param {string} tex
 * @param {boolean} display
 * @returns {string}
 */
function mathToHtml(tex, display) {
  try {
    const { html, adaptor } = getMathJax();
    const node = html.convert(tex, { display, em: 16, ex: 8 });
    return adaptor.outerHTML(node);
  } catch {
    return `<span style="color:${ERROR_COLOR}">${textToHtml(tex)}</span>`;
  }
}

/**
 * Render an image part to HTML (`<img>` when resolved or unprefetched, red fallback span when fetch failed).
 * @param {{ url: string, alt: string, raw: string }} part
 * @param {{ standalone: boolean, resolvedImages?: Map<string, any> | null }} opts
 * @returns {string}
 */
function imagePartToHtml(part, { standalone, resolvedImages = null }) {
  const res = resolvedImages?.get(part.url) ?? getCachedImage(part.url);
  if (res && !res.ok) {
    const label = part.alt ? `[${part.alt}] (${part.url})` : part.raw;
    return `<span style="color:${ERROR_COLOR}">${textToHtml(label)}</span>`;
  }

  const src = res && res.ok ? res.dataUrl : part.url;
  const natAttrs =
    res && res.ok
      ? ` data-natural-w="${res.width}" data-natural-h="${res.height}"`
      : '';
  const modeAttr = standalone ? ' data-standalone="true"' : ' data-standalone="false"';
  const baseStyle = standalone
    ? 'display:block;margin:0 auto;max-width:100%;max-height:100%;width:auto;height:auto;'
    : 'display:inline-block;vertical-align:middle;margin:0.15em 0.2em;max-width:100%;height:auto;';

  return `<img class="wordcard-img" src="${escapeHtml(src)}" alt="${escapeHtml(part.alt)}"${natAttrs}${modeAttr} style="${baseStyle}">`;
}

/**
 * Convert cell text with embedded TeX and images to HTML. Plain text is HTML-escaped with newlines
 * turned into `<br>`; math (`$..$`, `\(..\)`, `$$..$$`, `\[..\]`, bare `\ce{..}`) becomes
 * inline SVG (MathJax v4, fontCache 'none'); bare image URLs and `![alt](url)` become `<img>`.
 * Invalid TeX or failed image tokens are shown as red source text.
 * @param {string} text
 * @param {{ resolvedImages?: Map<string, any> | null }} [opts]
 * @returns {string}
 */
export function toHtml(text, { resolvedImages = null, zipIndex = null } = {}) {
  const { standaloneImage, parts } = parseFaceContent(text, { zipIndex });
  return parts
    .map((p) => {
      if (p.type === 'text') return textToHtml(p.value);
      if (p.type === 'error' || p.type === 'image-error') {
        return `<span style="color:${ERROR_COLOR}">${textToHtml(p.value)}</span>`;
      }
      if (p.type === 'image') {
        return imagePartToHtml(p, { standalone: standaloneImage, resolvedImages });
      }
      return mathToHtml(p.value, p.type === 'display');
    })
    .join('');
}

/**
 * Build the off-screen card face element (not yet attached to the document).
 * Structure: card (width x height mm, padding per facePadding(holeSide)) > box (content box, overflow checked) > content
 * and optional footer (.wordcard-error-note) when errors exist.
 * @param {string} text
 * @param {{
 *   errorNote?: boolean,
 *   holeSide?: 'left'|'right'|null,
 *   cardWidthMm?: number,
 *   cardHeightMm?: number,
 *   resolvedImages?: Map<string, any> | null
 * }} [opts]
 * @returns {{card: HTMLDivElement, box: HTMLDivElement, note: HTMLDivElement | null}}
 */
export function buildFace(
  text,
  {
    errorNote = true,
    holeSide = null,
    cardWidthMm = CARD.width,
    cardHeightMm = CARD.height,
    resolvedImages = null,
    zipIndex = null,
  } = {}
) {
  const pad = facePadding(holeSide);
  const { standaloneImage, parts } = parseFaceContent(text, { zipIndex });
  const hasResolvedStandaloneImage =
    standaloneImage &&
    parts.length === 1 &&
    parts[0].type === 'image' &&
    ((resolvedImages?.get(parts[0].url) ?? getCachedImage(parts[0].url))?.ok !== false);

  const card = document.createElement('div');
  card.className = 'wordcard-face';
  Object.assign(card.style, {
    position: 'fixed',
    left: '-10000px',
    top: '0px',
    width: `${cardWidthMm * PX_PER_MM}px`,
    height: `${cardHeightMm * PX_PER_MM}px`,
    paddingTop: `${pad.top * PX_PER_MM}px`,
    paddingRight: `${pad.right * PX_PER_MM}px`,
    paddingBottom: `${pad.bottom * PX_PER_MM}px`,
    paddingLeft: `${pad.left * PX_PER_MM}px`,
    margin: '0',
    border: '0',
    boxSizing: 'border-box',
    overflow: 'hidden',
    background: '#ffffff',
    color: '#000000',
    fontFamily: FONT_FAMILY,
    lineHeight: '1.3',
    display: 'flex',
    flexDirection: 'column',
  });
  const box = document.createElement('div');
  if (hasResolvedStandaloneImage) {
    box.dataset.standaloneImage = 'true';
  }
  Object.assign(box.style, {
    width: '100%',
    flex: '1 1 auto',
    minHeight: '0',
    display: 'flex',
    flexDirection: 'column',
    // 'safe' keeps overflowing content start-aligned so scrollHeight reports the overflow.
    justifyContent: 'safe center',
    alignItems: hasResolvedStandaloneImage ? 'center' : 'stretch',
    overflow: 'hidden',
  });
  const content = document.createElement('div');
  Object.assign(content.style, {
    flex: hasResolvedStandaloneImage ? '1 1 auto' : 'none',
    width: '100%',
    height: hasResolvedStandaloneImage ? '100%' : 'auto',
    display: hasResolvedStandaloneImage ? 'flex' : 'block',
    alignItems: hasResolvedStandaloneImage ? 'center' : '',
    justifyContent: hasResolvedStandaloneImage ? 'center' : '',
    textAlign: 'center',
    overflowWrap: 'anywhere',
    whiteSpace: 'normal',
  });
  content.innerHTML = toHtml(text, { resolvedImages, zipIndex });
  box.appendChild(content);
  card.appendChild(box);

  let note = null;
  if (errorNote) {
    const errors = findFaceErrors(text, resolvedImages, { zipIndex });
    if (errors.length > 0) {
      note = document.createElement('div');
      note.className = 'wordcard-error-note';
      const firstErr = errors[0];
      const firstExp = explainTexErrorLocalized(firstErr.message);
      const more = errors.length > 1 ? t('tex.moreErrors', { count: errors.length - 1 }) : '';
      const noteKey = firstErr.kind === 'image' ? 'image.errorNote' : 'tex.errorNote';
      note.textContent = t(noteKey, { error: firstExp, more });
      Object.assign(note.style, {
        flex: 'none',
        width: '100%',
        color: ERROR_COLOR,
        fontSize: '7px',
        lineHeight: '1.2',
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        boxSizing: 'border-box',
      });
      card.appendChild(note);
    }
  }

  return { card, box, note };
}

/**
 * @typedef {object} FitInfo
 * @property {number} fontSize chosen font size in CSS px
 * @property {boolean} fits whether the content fits at that size (false only if even 6 px overflows)
 * @property {number} scrollWidth content box scrollWidth at the chosen size
 * @property {number} scrollHeight content box scrollHeight at the chosen size
 * @property {number} clientWidth content box clientWidth
 * @property {number} clientHeight content box clientHeight
 * @property {boolean} [hasFooter] whether an error footer is present
 * @property {{top: number, bottom: number, left: number, right: number}} [boxRect] bounding client rect of box
 * @property {{top: number, bottom: number, left: number, right: number} | null} [footerRect] bounding client rect of footer
 */

/** @type {FitInfo | null} */
let lastFitInfo = null;

/**
 * Applies exact aspect-ratio-preserving pixel dimensions to `<img>` elements inside `box`.
 * - For standalone image faces: fits maximally inside `box.clientWidth x box.clientHeight`.
 * - For mixed text + image faces: scales proportionally with `fontSize` (up to `6 * fontSize` tall
 *   and `75%` of `box.clientHeight`, within `box.clientWidth`) so binary-search `fitFace()`
 *   jointly fits text, math, and images without distortion or overflow.
 *
 * @param {HTMLElement} box
 * @param {number} fontSize
 */
function sizeImagesInBox(box, fontSize) {
  const imgs = box.querySelectorAll('img.wordcard-img');
  if (!imgs.length) return;

  const availW = Math.max(1, box.clientWidth);
  const availH = Math.max(1, box.clientHeight);
  const isStandalone = box.dataset.standaloneImage === 'true';

  for (const img of imgs) {
    const natW = Number(img.dataset.naturalW) || img.naturalWidth || 300;
    const natH = Number(img.dataset.naturalH) || img.naturalHeight || 150;
    if (natW <= 0 || natH <= 0) continue;

    if (isStandalone || img.dataset.standalone === 'true') {
      const scale = Math.min(availW / natW, availH / natH);
      img.style.width = `${Math.max(1, natW * scale)}px`;
      img.style.height = `${Math.max(1, natH * scale)}px`;
    } else {
      const maxW = Math.max(16, availW - 4);
      const maxH = Math.min(6 * fontSize, Math.max(20, availH * 0.75));
      const scale = Math.min(maxW / natW, maxH / natH);
      img.style.width = `${Math.max(1, natW * scale)}px`;
      img.style.height = `${Math.max(1, natH * scale)}px`;
    }
  }
}

/**
 * Waits for all `<img>` elements inside `root` to finish loading/decoding.
 * @param {HTMLElement} root
 */
async function waitForImagesIn(root) {
  const imgs = Array.from(root.querySelectorAll('img'));
  if (imgs.length === 0) return;

  await Promise.all(
    imgs.map(async (img) => {
      if (!img.complete) {
        await new Promise((resolve) => {
          img.addEventListener('load', resolve, { once: true });
          img.addEventListener('error', resolve, { once: true });
        });
      }
      if (typeof img.decode === 'function') {
        try {
          await img.decode();
        } catch {
          // Ignore decode errors on fallback/broken images
        }
      }
    })
  );
}

/**
 * Auto-fit: set the largest font size in [6, 48] px (0.5 px steps, binary search) on the
 * content box `box` such that it does not overflow (scrollWidth/scrollHeight <= clientWidth/
 * clientHeight). `box` must be attached to the document. If nothing fits, 6 px is used.
 * @param {HTMLElement} box
 * @returns {FitInfo}
 */
export function fitFace(box) {
  if (box.dataset.standaloneImage === 'true') {
    box.style.fontSize = `${FIT_MAX_PX}px`;
    sizeImagesInBox(box, FIT_MAX_PX);
    return {
      fontSize: FIT_MAX_PX,
      fits: true,
      scrollWidth: box.scrollWidth,
      scrollHeight: box.scrollHeight,
      clientWidth: box.clientWidth,
      clientHeight: box.clientHeight,
    };
  }

  const hasImages = box.querySelector('img.wordcard-img') !== null;
  const fitsAt = (size) => {
    box.style.fontSize = `${size}px`;
    if (hasImages) {
      sizeImagesInBox(box, size);
    }
    return box.scrollWidth <= box.clientWidth && box.scrollHeight <= box.clientHeight;
  };
  const steps = Math.round((FIT_MAX_PX - FIT_MIN_PX) / FIT_STEP_PX);
  let lo = -1; // largest step known to fit (-1 = none)
  let hi = steps + 1; // smallest step known not to fit
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (fitsAt(FIT_MIN_PX + mid * FIT_STEP_PX)) lo = mid;
    else hi = mid;
  }
  const fontSize = FIT_MIN_PX + Math.max(lo, 0) * FIT_STEP_PX;
  box.style.fontSize = `${fontSize}px`;
  if (hasImages) {
    sizeImagesInBox(box, fontSize);
  }
  return {
    fontSize,
    fits: lo >= 0,
    scrollWidth: box.scrollWidth,
    scrollHeight: box.scrollHeight,
    clientWidth: box.clientWidth,
    clientHeight: box.clientHeight,
  };
}

/**
 * Fit result of the most recent renderFace() call (for tests / diagnostics).
 * @returns {FitInfo | null}
 */
export function getLastFitInfo() {
  return lastFitInfo;
}

/**
 * Render a card face to a PNG data URL: resolves any uncached image URLs, builds an off-screen
 * element, auto-fits the font and image sizes, waits for fonts & images, and rasterizes with
 * html2canvas-pro on a white background.
 * The image is exactly round(cardWidthMm/25.4*dpi) x round(cardHeightMm/25.4*dpi) px (1075 x 650 at default 300 dpi).
 * After it resolves, getLastFitInfo() describes the chosen font size.
 * @param {string} text cell text (plain text with embedded TeX and/or image URLs)
 * @param {{
 *   dpi?: number,
 *   format?: 'png'|'jpeg'|'jpg',
 *   errorNote?: boolean,
 *   holeSide?: 'left'|'right'|null,
 *   cardWidthMm?: number,
 *   cardHeightMm?: number,
 *   resolvedImages?: Map<string, any> | null,
 *   imageFetchOpts?: Record<string, any>
 * }} [opts]
 * @returns {Promise<string>} PNG or JPEG data URL
 */
export async function renderFace(
  text,
  {
    dpi = 300,
    format = 'png',
    errorNote = true,
    holeSide = null,
    cardWidthMm = CARD.width,
    cardHeightMm = CARD.height,
    resolvedImages = null,
    zipIndex = null,
    imageFetchOpts = undefined,
  } = {}
) {
  let effectiveImages = resolvedImages;
  const faceUrls = extractFaceImageUrls(text, { zipIndex });
  if (faceUrls.length > 0) {
    const missing = faceUrls.filter(
      (u) => !(effectiveImages && effectiveImages.has(u)) && !getCachedImage(u)
    );
    if (missing.length > 0) {
      const fetched = await prefetchImages(missing, {
        zipIndex,
        ...imageFetchOpts,
      });
      effectiveImages = new Map([
        ...(effectiveImages ? effectiveImages.entries() : []),
        ...fetched.entries(),
      ]);
    }
  }

  const outW = Math.round((cardWidthMm / MM_PER_IN) * dpi);
  const outH = Math.round((cardHeightMm / MM_PER_IN) * dpi);
  const scale = dpi / CSS_DPI;
  const { card, box, note } = buildFace(text, {
    errorNote,
    holeSide,
    cardWidthMm,
    cardHeightMm,
    resolvedImages: effectiveImages,
    zipIndex,
  });
  document.body.appendChild(card);
  try {
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    await waitForImagesIn(card);
    const fit = fitFace(box);
    const boxRect = box.getBoundingClientRect();
    const noteRect = note ? note.getBoundingClientRect() : null;
    lastFitInfo = {
      ...fit,
      hasFooter: !!note,
      boxRect: {
        top: boxRect.top,
        bottom: boxRect.bottom,
        left: boxRect.left,
        right: boxRect.right,
      },
      footerRect: noteRect
        ? {
            top: noteRect.top,
            bottom: noteRect.bottom,
            left: noteRect.left,
            right: noteRect.right,
          }
        : null,
    };
    // Capture outW/scale x outH/scale CSS px so the canvas is (almost) exactly outW x outH;
    // any remaining rounding difference is fixed by copying onto an exact-size canvas.
    const src = await html2canvas(card, {
      scale,
      backgroundColor: '#ffffff',
      logging: false,
      width: outW / scale,
      height: outH / scale,
    });
    const out = document.createElement('canvas');
    out.width = outW;
    out.height = outH;
    const ctx = out.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, outW, outH);
    if (Math.abs(src.width - outW) <= 2 && Math.abs(src.height - outH) <= 2) {
      ctx.drawImage(src, 0, 0); // crop / pad by at most a couple of px, no resampling
    } else {
      ctx.drawImage(src, 0, 0, outW, outH);
    }
    if (format === 'jpeg' || format === 'jpg') {
      return out.toDataURL('image/jpeg', 0.92);
    }
    return out.toDataURL('image/png');
  } finally {
    card.remove();
  }
}
