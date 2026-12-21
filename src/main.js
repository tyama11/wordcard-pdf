import './style.css';
import { decodeBytes, parseCards, hasHeaderRow, pdfFilenameFor, cheatsheetFilenameFor } from './csv.js';
import { renderFace, findFaceErrors, explainTexErrorLocalized } from './tex.js';
import { collectCardsImages, prefetchImages, clearImageCache } from './image.js';
import { isZipFile, extractZipPackage, ZipPackageError } from './zip.js';
import { normalizeInput } from './texsplit.js';
import { buildCardsPdf, buildCalibrationPdf } from './pdf.js';
import { buildCheatsheetPdf, normalizeColumns } from './cheatsheet.js';
import {
  CARDS_PER_SHEET_OPTIONS,
  DEFAULT_CARDS_PER_SHEET,
  gridFor,
} from './layout.js';
import { drawCalibrationInstructions } from './calibration-text.js';
import { readSettings, writeSettings, clampOffset } from './settings.js';
import {
  LOCALES,
  LOCALE_NAMES,
  resolveInitialLocale,
  getLocale,
  setLocale,
  onLocaleChange,
  t,
  applyTranslations,
} from './i18n.js';

/**
 * Downloads a Blob as a file in browser.
 * @param {Blob} blob
 * @param {string} filename
 */
function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 1000);
}

// State
let loadedCards = [];
let hasDetectedHeader = false;
let loadedFileName = '';
let currentTexErrors = [];
let currentZipIndex = null;
let prefetchedImagesMap = null;
let isProceedingWithGeneration = false;
let pendingGenerateAction = 'cards';
let currentAlerts = null;
let currentProgress = null;

// DOM Elements
const localeSelect = document.getElementById('locale-select');
const dropZone = document.getElementById('drop-zone');
const fileInput = document.getElementById('file-input');
const browseBtn = document.getElementById('browse-btn');
const summaryContainer = document.getElementById('summary-container');
const cardSummary = document.getElementById('card-summary');
const largeFileWarning = document.getElementById('large-file-warning');
const alertContainer = document.getElementById('alert-container');

const confirmDialog = document.getElementById('confirm-dialog');
const confirmDialogTitle = document.getElementById('confirm-dialog-title');
const confirmDialogDesc = document.getElementById('confirm-dialog-desc');
const confirmDialogList = document.getElementById('confirm-dialog-list');
const dialogCancelBtn = document.getElementById('dialog-cancel-btn');
const dialogProceedBtn = document.getElementById('dialog-proceed-btn');

const cardsPerSheetSelect = document.getElementById('cards-per-sheet');
const flipSelect = document.getElementById('flip-select');
const offsetXInput = document.getElementById('offset-x');
const offsetYInput = document.getElementById('offset-y');
const cropMarksCheckbox = document.getElementById('crop-marks');
const holeCheckbox = document.getElementById('hole');
const holeGuideSelect = document.getElementById('hole-guide');
const calibrationBtn = document.getElementById('calibration-btn');

const generateBtn = document.getElementById('generate-btn');
const cheatsheetColumnsSelect = document.getElementById('cheatsheet-columns');
const cheatsheetRedSheetCheckbox = document.getElementById('cheatsheet-red-sheet');
const cheatsheetFrontMonoCheckbox = document.getElementById('cheatsheet-front-mono');
const generateCheatsheetBtn = document.getElementById('generate-cheatsheet-btn');
const progressContainer = document.getElementById('progress-container');
const progressBar = document.getElementById('progress-bar');
const progressText = document.getElementById('progress-text');
const printNotice = document.getElementById('print-notice');
const duplexNoticeText = document.getElementById('duplex-notice-text');

/**
 * Initializes and populates the locale select element with supported language names.
 */
function initLocaleSelect() {
  if (!localeSelect) return;
  localeSelect.innerHTML = '';
  for (const loc of LOCALES) {
    const opt = document.createElement('option');
    opt.value = loc;
    opt.textContent = LOCALE_NAMES[loc];
    localeSelect.appendChild(opt);
  }
  localeSelect.value = getLocale();
}

/**
 * Populates the cards-per-sheet select element using CARDS_PER_SHEET_OPTIONS and gridFor.
 * Preserves the currently selected value.
 */
function initCardsPerSheetSelect() {
  if (!cardsPerSheetSelect) return;
  const currentVal = cardsPerSheetSelect.value || String(DEFAULT_CARDS_PER_SHEET);
  cardsPerSheetSelect.innerHTML = '';
  for (const n of CARDS_PER_SHEET_OPTIONS) {
    const grid = gridFor(n);
    const opt = document.createElement('option');
    opt.value = String(n);
    const w = Math.round(grid.cardWidth);
    const h = Math.round(grid.cardHeight);
    opt.textContent = t('settings.cardsPerSheetOption', {
      n,
      cols: grid.cols,
      rows: grid.rows,
      w,
      h,
    });
    if (String(n) === currentVal) {
      opt.selected = true;
    }
    cardsPerSheetSelect.appendChild(opt);
  }
  cardsPerSheetSelect.value = currentVal;
}

/**
 * Returns currently selected cards-per-sheet count, falling back to DEFAULT_CARDS_PER_SHEET.
 * @returns {number}
 */
function getSelectedCardsPerSheet() {
  const val = parseInt(cardsPerSheetSelect?.value, 10);
  return CARDS_PER_SHEET_OPTIONS.includes(val) ? val : DEFAULT_CARDS_PER_SHEET;
}

/**
 * Updates card summary text based on loaded cards and current cardsPerSheet.
 */
function updateSummary() {
  if (loadedCards.length === 0) {
    summaryContainer.hidden = true;
    return;
  }
  const perSheet = getSelectedCardsPerSheet();
  const sheetCount = Math.ceil(loadedCards.length / perSheet);
  cardSummary.textContent = t('summary.cardCount', {
    count: loadedCards.length,
    sheets: sheetCount,
  });
  summaryContainer.hidden = false;
}

/**
 * Updates disabled state of the hole guide select according to hole checkbox.
 */
function updateHoleGuideState() {
  if (holeGuideSelect && holeCheckbox) {
    holeGuideSelect.disabled = !holeCheckbox.checked;
  }
}

/**
 * Updates disabled state of the front-monochrome checkbox according to red-sheet checkbox.
 */
function updateCheatsheetFrontMonoState() {
  if (cheatsheetFrontMonoCheckbox && cheatsheetRedSheetCheckbox) {
    cheatsheetFrontMonoCheckbox.disabled = !cheatsheetRedSheetCheckbox.checked;
  }
}

/**
 * Load settings from localStorage and apply to UI controls.
 */
function loadSettings() {
  const settings = readSettings();

  cardsPerSheetSelect.value = String(settings.cardsPerSheet);

  if (settings.flip !== null) {
    flipSelect.value = settings.flip;
  }

  if (settings.backOffsetX !== null) {
    offsetXInput.value = settings.backOffsetX.toFixed(1);
  }

  if (settings.backOffsetY !== null) {
    offsetYInput.value = settings.backOffsetY.toFixed(1);
  }

  if (settings.cropMarks !== null) {
    cropMarksCheckbox.checked = settings.cropMarks;
  }

  if (settings.hole !== null) {
    holeCheckbox.checked = settings.hole;
  }

  if (settings.holeGuide !== null) {
    holeGuideSelect.value = settings.holeGuide;
  }

  if (settings.cheatsheetColumns !== null && cheatsheetColumnsSelect) {
    cheatsheetColumnsSelect.value = String(settings.cheatsheetColumns);
  }

  if (settings.cheatsheetRedSheet !== null && cheatsheetRedSheetCheckbox) {
    cheatsheetRedSheetCheckbox.checked = settings.cheatsheetRedSheet;
  }

  if (settings.cheatsheetFrontMono !== null && cheatsheetFrontMonoCheckbox) {
    cheatsheetFrontMonoCheckbox.checked = settings.cheatsheetFrontMono;
  }

  updateHoleGuideState();
  updateCheatsheetFrontMonoState();
  updateDuplexNotice();
}

/**
 * Save current UI settings to localStorage.
 */
function saveSettings() {
  writeSettings({
    cardsPerSheet: cardsPerSheetSelect.value,
    flip: flipSelect.value,
    backOffsetX: offsetXInput.value,
    backOffsetY: offsetYInput.value,
    cropMarks: cropMarksCheckbox.checked,
    hole: holeCheckbox.checked,
    holeGuide: holeGuideSelect.value,
    cheatsheetColumns: cheatsheetColumnsSelect?.value,
    cheatsheetRedSheet: cheatsheetRedSheetCheckbox?.checked,
    cheatsheetFrontMono: cheatsheetFrontMonoCheckbox?.checked,
  });
  updateDuplexNotice();
}

function updateDuplexNotice() {
  if (duplexNoticeText) {
    if (flipSelect.value === 'short') {
      duplexNoticeText.textContent = t('print.duplexShort');
    } else {
      duplexNoticeText.textContent = t('print.duplexLong');
    }
  }
}

function updateLargeFileWarning() {
  if (loadedCards.length > 1000) {
    largeFileWarning.className = 'alert-box alert-warning';
    largeFileWarning.textContent = t('alert.largeFile', { count: loadedCards.length });
    largeFileWarning.hidden = false;
  } else {
    largeFileWarning.className = 'alert-box';
    largeFileWarning.hidden = true;
  }
}

/**
 * Returns the warning banner i18n title key based on error kinds present.
 * @param {Array<{ kind?: 'tex' | 'image' }>} warnings
 * @returns {string}
 */
function getWarningTitleKey(warnings) {
  const hasTex = warnings.some((w) => w.kind !== 'image');
  const hasImg = warnings.some((w) => w.kind === 'image');
  if (hasImg && hasTex) return 'alert.mixedWarningTitle';
  if (hasImg) return 'alert.imageWarningTitle';
  return 'alert.texWarningTitle';
}

/**
 * Render error/warning alerts in the UI using currentAlerts state.
 */
function renderCurrentAlerts() {
  alertContainer.innerHTML = '';
  if (!currentAlerts) return;

  const { error, info, infos = [], warnings = [] } = currentAlerts;

  if (error) {
    const errBox = document.createElement('div');
    errBox.className = 'alert-box alert-error';
    errBox.textContent = t(error.key, error.params);
    alertContainer.appendChild(errBox);
  }

  const allInfos = [...(info ? [info] : []), ...infos];
  for (const infoItem of allInfos) {
    const infoBox = document.createElement('div');
    infoBox.className = 'alert-box alert-info';
    infoBox.textContent = t(infoItem.key, infoItem.params);
    alertContainer.appendChild(infoBox);
  }

  if (warnings && warnings.length > 0) {
    const warnBox = document.createElement('div');
    warnBox.className = 'alert-box alert-warning';

    const title = document.createElement('p');
    title.style.margin = '0 0 6px';
    title.style.fontWeight = 'bold';
    title.textContent = t(getWarningTitleKey(warnings), { count: warnings.length });
    warnBox.appendChild(title);

    const ul = document.createElement('ul');
    const shown = warnings.slice(0, 10);
    for (const item of shown) {
      const li = document.createElement('li');
      const side = t(item.sideKey);
      const explanation = explainTexErrorLocalized(item.message);
      li.textContent = t('alert.texWarningItem', {
        row: item.row,
        side,
        source: item.source,
        explanation,
      });
      ul.appendChild(li);
    }
    warnBox.appendChild(ul);

    if (warnings.length > 10) {
      const more = document.createElement('p');
      more.style.margin = '6px 0 0';
      more.style.fontSize = '0.85rem';
      more.textContent = t('alert.moreItems', { count: warnings.length - 10 });
      warnBox.appendChild(more);
    }

    alertContainer.appendChild(warnBox);
  }
}

/**
 * Updates alerts state and re-renders alert container.
 * @param {{ error?: { key: string, params?: Record<string, any> }, info?: { key: string, params?: Record<string, any> }, infos?: Array<{ key: string, params?: Record<string, any> }>, warnings?: Array<any> }} [alerts]
 */
function setAlerts(alerts) {
  currentAlerts = alerts || null;
  renderCurrentAlerts();
}

/**
 * Validate TeX expressions, image syntax, and (optionally) resolved image results across all loaded cards.
 * @param {Array<{front: string, back: string}>} cards
 * @param {boolean} hasHeader
 * @param {Map<string, any> | null} [resolvedImages=null]
 * @returns {Array<{kind: 'tex' | 'image', row: number, sideKey: string, side: string, source: string, message: string, ja: string}>}
 */
function validateCardsContent(cards, hasHeader, resolvedImages = null, zipIndex = null) {
  const entries = [];
  const rowOffset = hasHeader ? 2 : 1;

  for (let i = 0; i < cards.length; i++) {
    const card = cards[i];
    const row = i + rowOffset;

    // Check front
    const frontErrors = findFaceErrors(card.front, resolvedImages, { zipIndex });
    for (const err of frontErrors) {
      entries.push({
        kind: err.kind,
        row,
        sideKey: 'csv.sideFront',
        side: 'front',
        source: err.source,
        message: err.message,
        ja: err.ja,
      });
    }

    // Check back
    const backErrors = findFaceErrors(card.back, resolvedImages, { zipIndex });
    for (const err of backErrors) {
      entries.push({
        kind: err.kind,
        row,
        sideKey: 'csv.sideBack',
        side: 'back',
        source: err.source,
        message: err.message,
        ja: err.ja,
      });
    }
  }

  return entries;
}

/**
 * Builds the list of informational alert items for the current CSV / ZIP package.
 * @param {number} yenCount
 * @param {number} externalImageCount
 * @param {{ used: number, total: number } | null} zipImageStats
 * @returns {Array<{ key: string, params: Record<string, any> }>}
 */
function buildCsvInfos(yenCount, externalImageCount, zipImageStats = null) {
  const infos = [];
  if (yenCount > 0) {
    infos.push({ key: 'alert.yenReplaced', params: { count: yenCount } });
  }
  if (zipImageStats && zipImageStats.used > 0) {
    infos.push({
      key: 'alert.zipImagesInfo',
      params: { used: zipImageStats.used, total: zipImageStats.total },
    });
  }
  if (externalImageCount > 0) {
    infos.push({ key: 'alert.externalImagesInfo', params: { count: externalImageCount } });
  }
  return infos;
}

let currentCsvYenCount = 0;
let currentExternalImageCount = 0;
let currentZipImageStats = null;

/**
 * Handles raw CSV / TSV text processing (with optional bundled ZIP image index).
 * @param {string} rawText
 * @param {{ zipIndex?: any, zipTotalImages?: number }} [opts]
 */
function processCsvText(rawText, { zipIndex = null, zipTotalImages = 0 } = {}) {
  prefetchedImagesMap = null;
  currentZipIndex = zipIndex;
  currentCsvYenCount = 0;
  currentExternalImageCount = 0;
  currentZipImageStats = null;

  if (!rawText || !rawText.trim()) {
    loadedCards = [];
    currentTexErrors = [];
    generateBtn.disabled = true;
    if (generateCheatsheetBtn) generateCheatsheetBtn.disabled = true;
    summaryContainer.hidden = true;
    largeFileWarning.hidden = true;
    setAlerts({ error: { key: 'alert.emptyCsv' } });
    return;
  }

  hasDetectedHeader = hasHeaderRow(rawText);
  const cards = parseCards(rawText);

  if (!cards || cards.length === 0) {
    loadedCards = [];
    currentTexErrors = [];
    generateBtn.disabled = true;
    if (generateCheatsheetBtn) generateCheatsheetBtn.disabled = true;
    summaryContainer.hidden = true;
    largeFileWarning.hidden = true;
    setAlerts({ error: { key: 'alert.emptyCsv' } });
    return;
  }

  // Normalize yen signs to backslashes for TeX expressions
  let yenCount = 0;
  for (const card of cards) {
    const normFront = normalizeInput(card.front);
    card.front = normFront.text;
    yenCount += normFront.count;

    const normBack = normalizeInput(card.back);
    card.back = normBack.text;
    yenCount += normBack.count;
  }

  loadedCards = cards;
  generateBtn.disabled = false;
  if (generateCheatsheetBtn) generateCheatsheetBtn.disabled = false;

  updateSummary();
  updateLargeFileWarning();

  const { externalUrls, zipUrls } = collectCardsImages(cards, { zipIndex });
  currentCsvYenCount = yenCount;
  currentExternalImageCount = externalUrls.length;
  currentZipImageStats = zipIndex
    ? { used: zipUrls.length, total: zipTotalImages }
    : null;

  // Synchronous TeX + Markdown image + ZIP filename existence check
  currentTexErrors = validateCardsContent(cards, hasDetectedHeader, null, zipIndex);
  setAlerts({
    infos: buildCsvInfos(currentCsvYenCount, currentExternalImageCount, currentZipImageStats),
    warnings: currentTexErrors,
  });
}

/**
 * Maps a ZipPackageError code to an alert translation key.
 * @param {string} code
 * @returns {string}
 */
function zipErrorAlertKey(code) {
  if (code === 'no_csv_in_zip') return 'alert.zipNoCsv';
  if (code === 'encrypted_zip') return 'alert.zipEncrypted';
  if (code === 'unsupported_compression') return 'alert.zipUnsupported';
  return 'alert.zipInvalid';
}

/**
 * Handles file reading and decoding (standalone CSV/TSV/TXT or ZIP containing CSV + photos).
 * @param {File} file
 */
async function handleFile(file) {
  if (!file) return;

  clearImageCache();
  currentZipIndex = null;

  try {
    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    loadedFileName = file.name;

    if (isZipFile(file, bytes)) {
      const pkg = await extractZipPackage(bytes);
      processCsvText(pkg.csvText, {
        zipIndex: pkg.zipIndex,
        zipTotalImages: pkg.imageCount,
      });
    } else {
      const text = decodeBytes(bytes);
      processCsvText(text);
    }
  } catch (err) {
    console.error('File reading failed:', err);
    loadedCards = [];
    currentTexErrors = [];
    currentZipIndex = null;
    generateBtn.disabled = true;
    if (generateCheatsheetBtn) generateCheatsheetBtn.disabled = true;
    summaryContainer.hidden = true;
    largeFileWarning.hidden = true;
    if (err instanceof ZipPackageError) {
      setAlerts({ error: { key: zipErrorAlertKey(err.code) } });
    } else {
      setAlerts({ error: { key: 'alert.readFailed' } });
    }
  }
}

// Event Listeners
browseBtn.addEventListener('click', () => {
  fileInput.click();
});

fileInput.addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (file) handleFile(file);
});

dropZone.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropZone.classList.add('dragover');
});

dropZone.addEventListener('dragleave', () => {
  dropZone.classList.remove('dragover');
});

dropZone.addEventListener('drop', (e) => {
  e.preventDefault();
  dropZone.classList.remove('dragover');
  const file = e.dataTransfer?.files?.[0];
  if (file) handleFile(file);
});

// Click or Enter/Space on dropZone opens file picker
dropZone.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    fileInput.click();
  }
});

// Settings change
cardsPerSheetSelect.addEventListener('change', () => {
  saveSettings();
  updateSummary();
});
flipSelect.addEventListener('change', saveSettings);
cropMarksCheckbox.addEventListener('change', saveSettings);
holeCheckbox.addEventListener('change', () => {
  updateHoleGuideState();
  saveSettings();
});
holeGuideSelect.addEventListener('change', saveSettings);
if (cheatsheetColumnsSelect) {
  cheatsheetColumnsSelect.addEventListener('change', saveSettings);
}
if (cheatsheetRedSheetCheckbox) {
  cheatsheetRedSheetCheckbox.addEventListener('change', () => {
    updateCheatsheetFrontMonoState();
    saveSettings();
  });
}
if (cheatsheetFrontMonoCheckbox) {
  cheatsheetFrontMonoCheckbox.addEventListener('change', saveSettings);
}

offsetXInput.addEventListener('change', () => {
  const val = parseFloat(offsetXInput.value);
  offsetXInput.value = clampOffset(val).toFixed(1);
  saveSettings();
});

offsetYInput.addEventListener('change', () => {
  const val = parseFloat(offsetYInput.value);
  offsetYInput.value = clampOffset(val).toFixed(1);
  saveSettings();
});

// Calibration PDF download
calibrationBtn.addEventListener('click', () => {
  const flip = flipSelect.value;
  const backOffsetX = clampOffset(parseFloat(offsetXInput.value) || 0);
  const backOffsetY = clampOffset(parseFloat(offsetYInput.value) || 0);

  const pdfBytes = buildCalibrationPdf({
    flip,
    backOffsetX,
    backOffsetY,
    drawText: (doc, page) => {
      drawCalibrationInstructions(doc, page, flip);
    },
  });

  const blob = new Blob([pdfBytes], { type: 'application/pdf' });
  triggerDownload(blob, 'wordcards-calibration.pdf');
});

/**
 * Re-renders pre-generation confirmation dialog items.
 */
function renderConfirmDialogList() {
  const hasTex = currentTexErrors.some((e) => e.kind !== 'image');
  const hasImg = currentTexErrors.some((e) => e.kind === 'image');
  let titleKey = 'dialog.title';
  let descKey = 'dialog.description';
  if (hasImg && hasTex) {
    titleKey = 'dialog.mixedTitle';
    descKey = 'dialog.mixedDescription';
  } else if (hasImg) {
    titleKey = 'dialog.imageTitle';
    descKey = 'dialog.imageDescription';
  }

  confirmDialogTitle.textContent = t(titleKey, { count: currentTexErrors.length });
  if (confirmDialogDesc) {
    confirmDialogDesc.textContent = t(descKey);
  }
  confirmDialogList.innerHTML = '';

  for (const err of currentTexErrors) {
    const item = document.createElement('div');
    item.className = 'confirm-dialog-item';
    item.style.marginBottom = '6px';

    const rowSide = document.createElement('span');
    const side = t(err.sideKey);
    rowSide.textContent = t('dialog.rowSide', { row: err.row, side });

    const code = document.createElement('code');
    code.textContent = err.source;

    const ja = document.createElement('span');
    const explanation = explainTexErrorLocalized(err.message);
    ja.textContent = ` — ${explanation}`;

    item.appendChild(rowSide);
    item.appendChild(code);
    item.appendChild(ja);
    confirmDialogList.appendChild(item);
  }
}

/**
 * Opens pre-generation confirmation dialog listing all TeX syntax errors.
 */
function openConfirmDialog() {
  renderConfirmDialogList();
  confirmDialog.showModal();
  dialogCancelBtn.focus();
}

/**
 * Enables or disables UI controls during PDF generation.
 * @param {boolean} disabled
 */
function setControlsDisabled(disabled) {
  generateBtn.disabled = disabled;
  if (generateCheatsheetBtn) generateCheatsheetBtn.disabled = disabled;
  if (cheatsheetColumnsSelect) cheatsheetColumnsSelect.disabled = disabled;
  if (cheatsheetRedSheetCheckbox) cheatsheetRedSheetCheckbox.disabled = disabled;
  if (cheatsheetFrontMonoCheckbox) {
    if (disabled) {
      cheatsheetFrontMonoCheckbox.disabled = true;
    } else {
      updateCheatsheetFrontMonoState();
    }
  }
  cardsPerSheetSelect.disabled = disabled;
  flipSelect.disabled = disabled;
  offsetXInput.disabled = disabled;
  offsetYInput.disabled = disabled;
  cropMarksCheckbox.disabled = disabled;
  holeCheckbox.disabled = disabled;
  if (disabled) {
    holeGuideSelect.disabled = true;
  } else {
    updateHoleGuideState();
  }
  calibrationBtn.disabled = disabled;
}

/**
 * Generates and downloads the PDF from loaded cards.
 * @param {Map<string, any> | null} [resolvedImages=null]
 */
async function generatePdf(resolvedImages = null) {
  if (loadedCards.length === 0) return;

  const flip = flipSelect.value;
  const backOffsetX = clampOffset(parseFloat(offsetXInput.value) || 0);
  const backOffsetY = clampOffset(parseFloat(offsetYInput.value) || 0);
  const cropMarks = cropMarksCheckbox.checked;
  const hole = holeCheckbox.checked;
  const holeGuide = holeGuideSelect.value;
  const cardsPerSheet = getSelectedCardsPerSheet();

  setControlsDisabled(true);
  printNotice.hidden = true;

  progressContainer.hidden = false;
  progressBar.value = 0;
  progressBar.max = loadedCards.length * 2;
  currentProgress = { key: 'progress.creating', done: 0, total: loadedCards.length * 2 };
  progressText.textContent = t(currentProgress.key, currentProgress);

  try {
    const renderFaceWithYield = async (text, faceOpts) => {
      // Yield to the event loop between faces so progress bar updates smoothly
      await new Promise((resolve) => setTimeout(resolve, 0));
      return renderFace(text, {
        format: 'png',
        errorNote: true,
        resolvedImages,
        zipIndex: currentZipIndex,
        ...faceOpts,
      });
    };

    const pdfBytes = await buildCardsPdf(loadedCards, renderFaceWithYield, {
      flip,
      backOffsetX,
      backOffsetY,
      cropMarks,
      hole,
      holeGuide,
      cardsPerSheet,
      onProgress: (done, total) => {
        progressBar.max = total;
        progressBar.value = done;
        currentProgress = { key: 'progress.creating', done, total };
        progressText.textContent = t(currentProgress.key, currentProgress);
      },
    });

    const filename = pdfFilenameFor(loadedFileName);
    const blob = new Blob([pdfBytes], { type: 'application/pdf' });
    triggerDownload(blob, filename);

    printNotice.hidden = false;
  } catch (err) {
    console.error('PDF generation error:', err);
    setAlerts({ error: { key: 'alert.pdfFailed' } });
  } finally {
    setControlsDisabled(false);
  }
}

/**
 * Generates and downloads the A4 cheat sheet PDF from loaded cards.
 * @param {Map<string, any> | null} [resolvedImages=null]
 */
async function generateCheatsheetPdf(resolvedImages = null) {
  if (loadedCards.length === 0) return;

  const columns = normalizeColumns(cheatsheetColumnsSelect?.value);
  const redSheet = Boolean(cheatsheetRedSheetCheckbox?.checked);
  const frontMonochrome = redSheet && Boolean(cheatsheetFrontMonoCheckbox?.checked);
  const baseTitle = String(loadedFileName ?? '')
    .trim()
    .replace(/\.(csv|tsv|txt|zip)$/i, '');
  const title = baseTitle || t('cheatsheetPdf.defaultTitle');

  setControlsDisabled(true);
  printNotice.hidden = true;

  progressContainer.hidden = false;
  progressBar.value = 0;
  progressBar.max = 1;
  currentProgress = { key: 'progress.creatingCheatsheet', done: 0, total: 1 };
  progressText.textContent = t(currentProgress.key, currentProgress);

  try {
    const pdfBytes = await buildCheatsheetPdf(loadedCards, {
      columns,
      redSheet,
      frontMonochrome,
      title,
      frontLabel: t('cheatsheetPdf.colFront'),
      backLabel: t('cheatsheetPdf.colBack'),
      redSheetBadge: t('cheatsheetPdf.redSheetBadge'),
      countLabel: t('cheatsheetPdf.itemCount', { count: loadedCards.length }),
      resolvedImages,
      zipIndex: currentZipIndex,
      onProgress: (done, total) => {
        progressBar.max = Math.max(1, total);
        progressBar.value = done;
        currentProgress = { key: 'progress.creatingCheatsheet', done, total };
        progressText.textContent = t(currentProgress.key, currentProgress);
      },
    });

    const filename = cheatsheetFilenameFor(loadedFileName);
    const blob = new Blob([pdfBytes], { type: 'application/pdf' });
    triggerDownload(blob, filename);
  } catch (err) {
    console.error('Cheat sheet PDF generation error:', err);
    setAlerts({ error: { key: 'alert.pdfFailed' } });
  } finally {
    setControlsDisabled(false);
  }
}

/**
 * Runs the requested PDF generator ('cards' or 'cheatsheet').
 * @param {'cards'|'cheatsheet'} action
 * @param {Map<string, any> | null} resolvedImages
 */
async function runGeneration(action, resolvedImages) {
  if (action === 'cheatsheet') {
    await generateCheatsheetPdf(resolvedImages);
  } else {
    await generatePdf(resolvedImages);
  }
}

/**
 * Handles Generate button click: prefetches images if present, checks all TeX & image errors,
 * opens confirmation dialog if any issues exist, or generates PDF immediately.
 * @param {'cards'|'cheatsheet'} [action='cards']
 */
async function handleGenerateClick(action = 'cards') {
  if (loadedCards.length === 0) return;
  pendingGenerateAction = action;

  const { urls } = collectCardsImages(loadedCards, { zipIndex: currentZipIndex });
  if (urls.length === 0) {
    prefetchedImagesMap = null;
    if (currentTexErrors.length > 0) {
      openConfirmDialog();
    } else {
      await runGeneration(action, null);
    }
    return;
  }

  setControlsDisabled(true);
  printNotice.hidden = true;
  progressContainer.hidden = false;
  progressBar.value = 0;
  progressBar.max = urls.length;
  currentProgress = { key: 'progress.fetchingImages', done: 0, total: urls.length };
  progressText.textContent = t(currentProgress.key, currentProgress);

  let resolvedMap;
  try {
    resolvedMap = await prefetchImages(urls, {
      zipIndex: currentZipIndex,
      onProgress: (done, total) => {
        progressBar.max = total;
        progressBar.value = done;
        currentProgress = { key: 'progress.fetchingImages', done, total };
        progressText.textContent = t(currentProgress.key, currentProgress);
      },
    });
  } catch (err) {
    console.error('Image prefetch error:', err);
    progressContainer.hidden = true;
    setControlsDisabled(false);
    setAlerts({ error: { key: 'alert.pdfFailed' } });
    return;
  }

  prefetchedImagesMap = resolvedMap;
  currentTexErrors = validateCardsContent(
    loadedCards,
    hasDetectedHeader,
    resolvedMap,
    currentZipIndex
  );
  setAlerts({
    infos: buildCsvInfos(
      currentCsvYenCount,
      currentExternalImageCount,
      currentZipImageStats
    ),
    warnings: currentTexErrors,
  });

  if (currentTexErrors.length > 0) {
    progressContainer.hidden = true;
    setControlsDisabled(false);
    openConfirmDialog();
  } else {
    await runGeneration(action, resolvedMap);
  }
}

// Generate PDF
generateBtn.addEventListener('click', () => {
  handleGenerateClick('cards');
});

if (generateCheatsheetBtn) {
  generateCheatsheetBtn.addEventListener('click', () => {
    handleGenerateClick('cheatsheet');
  });
}

// Confirmation Dialog events
dialogCancelBtn.addEventListener('click', () => {
  isProceedingWithGeneration = false;
  confirmDialog.close();
  browseBtn.focus();
});

dialogProceedBtn.addEventListener('click', () => {
  isProceedingWithGeneration = true;
  confirmDialog.close();
  runGeneration(pendingGenerateAction, prefetchedImagesMap);
});

confirmDialog.addEventListener('close', () => {
  if (!isProceedingWithGeneration) {
    browseBtn.focus();
  }
  isProceedingWithGeneration = false;
});

if (localeSelect) {
  localeSelect.addEventListener('change', (e) => {
    setLocale(e.target.value);
  });
}

// Locale change reaction
onLocaleChange(() => {
  if (localeSelect && localeSelect.value !== getLocale()) {
    localeSelect.value = getLocale();
  }
  applyTranslations();
  document.title = t('meta.title');

  initCardsPerSheetSelect();
  updateSummary();
  updateDuplexNotice();
  updateLargeFileWarning();
  renderCurrentAlerts();

  if (confirmDialog && confirmDialog.open) {
    renderConfirmDialogList();
  }

  if (currentProgress && !progressContainer.hidden) {
    progressText.textContent = t(currentProgress.key || 'progress.creating', currentProgress);
  }
});

// Single place startup initialization
function initApp() {
  const initialLocale = resolveInitialLocale();
  setLocale(initialLocale, { persist: false });
  initLocaleSelect();
  applyTranslations();
  document.title = t('meta.title');

  initCardsPerSheetSelect();
  loadSettings();
}

initApp();
