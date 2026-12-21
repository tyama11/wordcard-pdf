/**
 * Cheat sheet A4 PDF generator (1-column or 2-column table layout with optional red-sheet mode).
 * Renders Japanese text, MathJax SVG math/mhchem, and embedded images cleanly without splitting rows.
 */

import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas-pro';
import { PAGE } from './layout.js';
import { toHtml } from './tex.js';

export const CHEATSHEET_COLUMNS_OPTIONS = [1, 2];
export const DEFAULT_CHEATSHEET_COLUMNS = 2;
export const RED_SHEET_COLOR = '#e63b2e';

const MM_PER_IN = 25.4;
const CSS_DPI = 96;
const PX_PER_MM = CSS_DPI / MM_PER_IN;

const PAGE_MARGIN_MM = 10;
const COL_GAP_MM = 5;
const CONTENT_WIDTH_MM = PAGE.width - PAGE_MARGIN_MM * 2; // 190 mm
const CONTENT_HEIGHT_MM = PAGE.height - PAGE_MARGIN_MM * 2; // 277 mm

const FONT_FAMILY = '"Hiragino Sans","Noto Sans JP","Yu Gothic","Meiryo",sans-serif';
const STYLE_ID = 'wordcard-cheatsheet-styles';

/**
 * Normalizes columns option to 1 or 2.
 * @param {number|string} value
 * @returns {1|2}
 */
export function normalizeColumns(value) {
  const num = Number(value);
  return num === 1 ? 1 : 2;
}

/**
 * Pure pagination algorithm for cheat sheet rows.
 * Assigns card indices into pages and columns so no row is split across columns/pages.
 *
 * @param {number[]} rowHeights Height in px of each row
 * @param {{
 *   columns?: 1 | 2,
 *   firstPageColHeight: number,
 *   nextPageColHeight: number,
 * }} opts
 * @returns {Array<Array<number[]>>} pages -> columns -> row indices
 */
export function paginateCheatsheetRows(
  rowHeights,
  { columns = DEFAULT_CHEATSHEET_COLUMNS, firstPageColHeight, nextPageColHeight }
) {
  const cols = normalizeColumns(columns);
  if (!Array.isArray(rowHeights) || rowHeights.length === 0) {
    return [];
  }

  const pages = [];
  let currentPage = Array.from({ length: cols }, () => []);
  let colIdx = 0;
  let usedHeight = 0;
  let maxColHeight = firstPageColHeight;

  const advanceColumnOrPage = () => {
    if (colIdx + 1 < cols) {
      colIdx += 1;
      usedHeight = 0;
    } else {
      pages.push(currentPage);
      currentPage = Array.from({ length: cols }, () => []);
      colIdx = 0;
      usedHeight = 0;
      maxColHeight = nextPageColHeight;
    }
  };

  for (let i = 0; i < rowHeights.length; i++) {
    const h = Math.max(0, Number(rowHeights[i]) || 0);
    if (usedHeight > 0 && usedHeight + h > maxColHeight) {
      advanceColumnOrPage();
    }
    currentPage[colIdx].push(i);
    usedHeight += h;
  }

  if (currentPage.some((col) => col.length > 0)) {
    pages.push(currentPage);
  }

  return pages;
}

/**
 * Infers jsPDF image format from a data URL.
 * @param {string} dataUrl
 * @returns {'PNG'|'JPEG'|'WEBP'}
 */
function getImageFormat(dataUrl) {
  if (typeof dataUrl === 'string') {
    const match = dataUrl.match(/^data:image\/([a-zA-Z0-9+.-]+);/);
    if (match) {
      const type = match[1].toLowerCase();
      if (type === 'jpeg' || type === 'jpg') return 'JPEG';
      if (type === 'png') return 'PNG';
      if (type === 'webp') return 'WEBP';
    }
  }
  return 'PNG';
}

/**
 * Assembles an A4 portrait PDF from an array of full-page data URLs.
 *
 * @param {string[]} pageImages Data URLs for each A4 page
 * @returns {Uint8Array}
 */
export function assembleCheatsheetPdf(pageImages) {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  if (!Array.isArray(pageImages) || pageImages.length === 0) {
    return new Uint8Array(doc.output('arraybuffer'));
  }

  for (let i = 0; i < pageImages.length; i++) {
    if (i > 0) {
      doc.addPage();
    }
    const img = pageImages[i];
    if (img) {
      doc.addImage(img, getImageFormat(img), 0, 0, PAGE.width, PAGE.height, undefined, 'FAST');
    }
  }

  return new Uint8Array(doc.output('arraybuffer'));
}

/**
 * Ensures cheat sheet print styles are injected once in document.head.
 */
function ensureCheatsheetStyles() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
.wordcard-cs-root,
.wordcard-cs-root * {
  box-sizing: border-box;
}
.wordcard-cs-table {
  width: 100%;
  border-collapse: collapse;
  table-layout: fixed;
}
.wordcard-cs-table th,
.wordcard-cs-table td {
  border: 1px solid #cbd5e1;
  padding: 3.5px 5.5px;
  vertical-align: middle;
  overflow-wrap: anywhere;
  word-break: break-word;
  line-height: 1.38;
}
.wordcard-cs-table th {
  background: #e2e8f0;
  color: #0f172a;
  font-weight: 700;
  text-align: left;
  font-size: 0.88em;
}
.wordcard-cs-col-front {
  width: 44%;
  background: #f8fafc;
  color: #0f172a;
  font-weight: 600;
}
.wordcard-cs-col-front.wordcard-cs-front-mono {
  background: #f2f2f2;
  color: #000000;
  filter: grayscale(100%);
}
.wordcard-cs-col-front.wordcard-cs-front-mono span {
  color: #000000 !important;
}
.wordcard-cs-col-front.wordcard-cs-front-mono mjx-container {
  color: #000000;
}
.wordcard-cs-col-back {
  width: 56%;
  background: #ffffff;
  color: #0f172a;
}
.wordcard-cs-col-back.wordcard-cs-red {
  color: ${RED_SHEET_COLOR};
}
.wordcard-cs-col-back.wordcard-cs-red mjx-container {
  color: ${RED_SHEET_COLOR};
}
.wordcard-cs-cell mjx-container {
  max-width: 100%;
}
.wordcard-cs-cell mjx-container[jax="SVG"][display="true"] {
  margin: 0.2em 0;
}
.wordcard-cs-cell img.wordcard-img {
  max-width: 100% !important;
  width: auto !important;
  height: auto !important;
  object-fit: contain;
  vertical-align: middle;
}
.wordcard-cs-cols-1 .wordcard-cs-cell img.wordcard-img {
  max-height: ${Math.round(30 * PX_PER_MM)}px !important;
}
.wordcard-cs-cols-2 .wordcard-cs-cell img.wordcard-img {
  max-height: ${Math.round(20 * PX_PER_MM)}px !important;
}
`;
  document.head.appendChild(style);
}

/**
 * Waits for all <img> elements inside root to finish loading/decoding.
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
          // Ignore decode errors on fallback images
        }
      }
    })
  );
}

/**
 * Creates a table element with a localized header row (Front / Back).
 * @param {{ frontLabel: string, backLabel: string }} labels
 * @returns {{ table: HTMLTableElement, tbody: HTMLTableSectionElement }}
 */
function createColumnTable(labels) {
  const table = document.createElement('table');
  table.className = 'wordcard-cs-table';

  const thead = document.createElement('thead');
  const headRow = document.createElement('tr');

  const thFront = document.createElement('th');
  thFront.className = 'wordcard-cs-col-front';
  thFront.textContent = labels.frontLabel;

  const thBack = document.createElement('th');
  thBack.className = 'wordcard-cs-col-back';
  thBack.textContent = labels.backLabel;

  headRow.appendChild(thFront);
  headRow.appendChild(thBack);
  thead.appendChild(headRow);
  table.appendChild(thead);

  const tbody = document.createElement('tbody');
  table.appendChild(tbody);

  return { table, tbody };
}

/**
 * Converts an already-loaded <img> element to a grayscale PNG data URL via canvas.
 * Ensures monochrome rendering even if html2canvas ignores CSS filter on <img>.
 * @param {HTMLImageElement} img
 */
function convertImageToGrayscale(img) {
  const w = img.naturalWidth || Number(img.dataset.naturalW) || 0;
  const h = img.naturalHeight || Number(img.dataset.naturalH) || 0;
  if (w <= 0 || h <= 0) return;

  try {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(img, 0, 0, w, h);
    const imageData = ctx.getImageData(0, 0, w, h);
    const data = imageData.data;
    for (let i = 0; i < data.length; i += 4) {
      const gray = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
      data[i] = gray;
      data[i + 1] = gray;
      data[i + 2] = gray;
    }
    ctx.putImageData(imageData, 0, 0);
    img.src = canvas.toDataURL('image/png');
  } catch {
    // Tainted canvas or unsupported environment: fall back to CSS filter
  }
}

/**
 * Builds a single rendered <tr> for a card.
 * @param {{ front: string, back: string }} card
 * @param {{ redSheet: boolean, frontMonochrome: boolean, resolvedImages: Map<string, any> | null, zipIndex: any }} opts
 * @returns {HTMLTableRowElement}
 */
function createCardRow(card, { redSheet, frontMonochrome, resolvedImages, zipIndex }) {
  const tr = document.createElement('tr');

  const tdFront = document.createElement('td');
  tdFront.className =
    redSheet && frontMonochrome
      ? 'wordcard-cs-cell wordcard-cs-col-front wordcard-cs-front-mono'
      : 'wordcard-cs-cell wordcard-cs-col-front';
  tdFront.innerHTML = toHtml(card.front ?? '', { resolvedImages, zipIndex });

  const tdBack = document.createElement('td');
  tdBack.className = redSheet
    ? 'wordcard-cs-cell wordcard-cs-col-back wordcard-cs-red'
    : 'wordcard-cs-cell wordcard-cs-col-back';
  tdBack.innerHTML = toHtml(card.back ?? '', { resolvedImages, zipIndex });

  tr.appendChild(tdFront);
  tr.appendChild(tdBack);
  return tr;
}

/**
 * Builds an A4 cheat sheet PDF from loaded cards (browser environment).
 *
 * @param {Array<{ front: string, back: string }>} cards
 * @param {object} [opts]
 * @param {1|2} [opts.columns=2] Number of columns per A4 page
 * @param {boolean} [opts.redSheet=false] Render back column in red for red check sheets
 * @param {boolean} [opts.frontMonochrome=false] When redSheet is true, render front column in monochrome
 * @param {string} [opts.title=''] Header title
 * @param {string} [opts.frontLabel='表'] Front column header label
 * @param {string} [opts.backLabel='裏'] Back column header label
 * @param {string} [opts.redSheetBadge=''] Optional badge text when redSheet is true
 * @param {string} [opts.countLabel=''] Optional item count label for page 1 header
 * @param {Map<string, any> | null} [opts.resolvedImages=null]
 * @param {any} [opts.zipIndex=null]
 * @param {number} [opts.dpi=200] Rasterization DPI
 * @param {(done: number, total: number) => void} [opts.onProgress]
 * @returns {Promise<Uint8Array>}
 */
export async function buildCheatsheetPdf(cards, opts = {}) {
  const {
    columns = DEFAULT_CHEATSHEET_COLUMNS,
    redSheet = false,
    frontMonochrome = false,
    title = '',
    frontLabel = '表',
    backLabel = '裏',
    redSheetBadge = '',
    countLabel = '',
    resolvedImages = null,
    zipIndex = null,
    dpi = 200,
    onProgress,
  } = opts;

  const cols = normalizeColumns(columns);

  if (!cards || cards.length === 0) {
    if (typeof onProgress === 'function') {
      onProgress(0, 0);
    }
    return assembleCheatsheetPdf([]);
  }

  ensureCheatsheetStyles();

  const pageWidthPx = PAGE.width * PX_PER_MM;
  const pageHeightPx = PAGE.height * PX_PER_MM;
  const marginPx = PAGE_MARGIN_MM * PX_PER_MM;
  const contentWidthPx = CONTENT_WIDTH_MM * PX_PER_MM;
  const contentHeightPx = CONTENT_HEIGHT_MM * PX_PER_MM;
  const colGapPx = COL_GAP_MM * PX_PER_MM;
  const colWidthPx = cols === 2 ? (contentWidthPx - colGapPx) / 2 : contentWidthPx;
  const fontSizePx = cols === 2 ? 9.5 : 11;

  // Off-screen host for measuring and rendering
  const host = document.createElement('div');
  host.className = `wordcard-cs-root wordcard-cs-cols-${cols}`;
  Object.assign(host.style, {
    position: 'fixed',
    left: '-10000px',
    top: '0px',
    fontFamily: FONT_FAMILY,
    fontSize: `${fontSizePx}px`,
    color: '#0f172a',
    background: '#ffffff',
  });
  document.body.appendChild(host);

  try {
    // 1. Render all rows once into a measurement table with exact column width
    const measureWrap = document.createElement('div');
    measureWrap.style.width = `${colWidthPx}px`;
    const { table: measureTable, tbody: measureTbody } = createColumnTable({
      frontLabel,
      backLabel,
    });
    const rowElements = cards.map((card) => {
      const tr = createCardRow(card, { redSheet, frontMonochrome, resolvedImages, zipIndex });
      measureTbody.appendChild(tr);
      return tr;
    });
    measureWrap.appendChild(measureTable);
    host.appendChild(measureWrap);

    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }
    await waitForImagesIn(measureWrap);

    if (redSheet && frontMonochrome) {
      const frontImgs = measureWrap.querySelectorAll('.wordcard-cs-front-mono img.wordcard-img');
      for (const img of frontImgs) {
        convertImageToGrayscale(img);
      }
      if (frontImgs.length > 0) {
        await waitForImagesIn(measureWrap);
      }
    }

    const theadHeight = measureTable.querySelector('thead').getBoundingClientRect().height;
    const rowHeights = rowElements.map((tr) => tr.getBoundingClientRect().height);

    // Reserve vertical space for page header, table header, and footer
    const firstPageHeaderH = 30;
    const nextPageHeaderH = 18;
    const footerH = 16;
    const safetyPx = 4;

    const firstPageColHeight = Math.max(
      40,
      contentHeightPx - firstPageHeaderH - footerH - theadHeight - safetyPx
    );
    const nextPageColHeight = Math.max(
      40,
      contentHeightPx - nextPageHeaderH - footerH - theadHeight - safetyPx
    );

    const pages = paginateCheatsheetRows(rowHeights, {
      columns: cols,
      firstPageColHeight,
      nextPageColHeight,
    });

    const totalPages = pages.length;
    if (typeof onProgress === 'function') {
      onProgress(0, totalPages);
    }

    const outW = Math.round((PAGE.width / MM_PER_IN) * dpi);
    const outH = Math.round((PAGE.height / MM_PER_IN) * dpi);
    const scale = dpi / CSS_DPI;
    const pageImages = [];

    for (let p = 0; p < totalPages; p++) {
      await new Promise((resolve) => setTimeout(resolve, 0));

      const pageEl = document.createElement('div');
      Object.assign(pageEl.style, {
        width: `${pageWidthPx}px`,
        height: `${pageHeightPx}px`,
        padding: `${marginPx}px`,
        background: '#ffffff',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
      });

      // Header
      const headerEl = document.createElement('div');
      Object.assign(headerEl.style, {
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'baseline',
        borderBottom: p === 0 ? '1.5px solid #334155' : '1px solid #cbd5e1',
        paddingBottom: p === 0 ? '4px' : '2px',
        marginBottom: '6px',
        flex: 'none',
      });

      const titleEl = document.createElement('div');
      titleEl.textContent = title;
      Object.assign(titleEl.style, {
        fontWeight: '700',
        fontSize: p === 0 ? '13px' : '9.5px',
        color: '#0f172a',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
      });
      headerEl.appendChild(titleEl);

      const metaEl = document.createElement('div');
      Object.assign(metaEl.style, {
        display: 'flex',
        alignItems: 'center',
        gap: '6px',
        flexShrink: '0',
        fontSize: '9px',
        color: '#475569',
      });
      if (p === 0 && countLabel) {
        const countSpan = document.createElement('span');
        countSpan.textContent = countLabel;
        metaEl.appendChild(countSpan);
      }
      if (redSheet && redSheetBadge) {
        const badge = document.createElement('span');
        badge.textContent = redSheetBadge;
        Object.assign(badge.style, {
          color: RED_SHEET_COLOR,
          border: `1px solid ${RED_SHEET_COLOR}`,
          borderRadius: '3px',
          padding: '0 4px',
          fontSize: '8.5px',
          fontWeight: '600',
        });
        metaEl.appendChild(badge);
      }
      headerEl.appendChild(metaEl);
      pageEl.appendChild(headerEl);

      // Columns container
      const colsEl = document.createElement('div');
      Object.assign(colsEl.style, {
        display: 'grid',
        gridTemplateColumns: cols === 2 ? `1fr 1fr` : '1fr',
        gap: `${colGapPx}px`,
        alignItems: 'start',
        flex: '1 1 auto',
        minHeight: '0',
        overflow: 'hidden',
      });

      const pageCols = pages[p];
      for (let c = 0; c < cols; c++) {
        const colWrap = document.createElement('div');
        const indices = pageCols[c];
        if (indices && indices.length > 0) {
          const { table, tbody } = createColumnTable({ frontLabel, backLabel });
          for (const idx of indices) {
            tbody.appendChild(rowElements[idx]);
          }
          colWrap.appendChild(table);
        }
        colsEl.appendChild(colWrap);
      }
      pageEl.appendChild(colsEl);

      // Footer
      const footerEl = document.createElement('div');
      footerEl.textContent = `${p + 1} / ${totalPages}`;
      Object.assign(footerEl.style, {
        flex: 'none',
        textAlign: 'center',
        fontSize: '8.5px',
        color: '#64748b',
        paddingTop: '4px',
      });
      pageEl.appendChild(footerEl);

      host.appendChild(pageEl);

      const src = await html2canvas(pageEl, {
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
        ctx.drawImage(src, 0, 0);
      } else {
        ctx.drawImage(src, 0, 0, outW, outH);
      }

      pageImages.push(out.toDataURL('image/png'));
      pageEl.remove();

      if (typeof onProgress === 'function') {
        onProgress(p + 1, totalPages);
      }
    }

    return assembleCheatsheetPdf(pageImages);
  } finally {
    host.remove();
  }
}
