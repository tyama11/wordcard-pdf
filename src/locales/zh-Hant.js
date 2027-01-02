export default {
  // Meta
  'meta.title': '單字卡 PDF 產生器｜免費將 CSV 製作成雙面列印單字卡',

  // Header
  'app.title': '單字卡 PDF 產生器',
  'app.description': '將 CSV 檔案轉換為雙面列印單字卡 PDF 的線上工具。',
  'header.privacy': 'CSV 於瀏覽器本機處理（※ 僅在指定圖片 URL 時連線取得圖片）',
  'header.localeSelectAria': '選擇語言',

  // AI Guide
  'ai.guide': 'AI 指南',
  'ai.heading': '用單字本或筆記照片，讓 AI 幫你產生 CSV',
  'ai.body': '將照片或資料與下方的提示詞傳給 AI 聊天機器人，把回傳內容存成 .csv 檔案（若要附帶照片請一併壓縮為 .zip）後，於 Step 1 匯入即可。',
  'ai.copy': '複製提示詞',
  'ai.copied': '已複製',
  'ai.copyFailed': '無法複製，請手動選取下方提示詞並複製',
  'ai.viewPrompt': '查看提示詞',
  'ai.termsNote': '※請先確認並遵守所使用之 AI 服務的使用條款。',
  'ai.prompt': `請根據所附照片或資料製作單字卡內容，並以程式碼區塊輸出符合下列格式的 CSV：
- 第 1 行的標題欄位必須正好是「front,back」
- 每 1 行代表 1 張卡片，第 1 欄為正面（單字／題目），第 2 欄為背面（釋義／答案）
- 卡片文字請保留原資料中所記載的語言，不要自行翻譯
- 若內容包含逗號、換行或雙引號，請將該欄位用 "..." 包裹，且欄位內的 " 請寫成 ""
- 行內數學式請用 $...$，獨立行數學式請用 $$...$$，化學式與反應式請用 \\ce{...}
- 一般半形錢字號（如金額）請寫成 \\$
- 若要在卡面放入圖片，請填寫同捆於 ZIP 中的照片檔名（例如 apple.jpg）或圖片 URL（https://...）；與文字混排時亦可使用 ![](檔名或URL)
- 無法辨識的部分請勿自行猜測，請在 CSV 區塊後方條列說明
- 若沒有圖片且圖解有助於理解，請根據原資料建立 SVG，使用 images/diagram-01.svg 等唯一檔案路徑，與 CSV 一起打包成 ZIP。無法建立檔案時，請提供完整 SVG 程式碼和檔名`,

  // Step 1
  'step1.title': 'Step 1: 選擇 CSV（或含照片的 ZIP）',
  'step1.dropZoneAria': '選取或拖曳 CSV 或 ZIP 檔案至此',
  'step1.dropZoneText': '將檔案拖曳至此處，或',
  'step1.browse': '瀏覽檔案',
  'step1.downloadSample': '下載範例 CSV',
  'step1.helpSummary': '關於 CSV 格式與編寫說明',
  'step1.helpLine1': '系統會將第 1 欄讀取為<strong>正面</strong>、第 2 欄讀取為<strong>背面</strong>（第 3 欄以後將會忽略）。',
  'step1.helpLine2': '系統會自動辨識第 1 行的標題名稱（如 <code>front,back</code>、<code>表|裏</code>、<code>問題|答え</code> 等）。',
  'step1.helpLine3': '編碼支援 <strong>UTF-8</strong>（含/不含 BOM）與 <strong>Shift_JIS</strong>（自動判定）。',
  'step1.helpLine4': '儲存格內若包含換行或逗號，請遵循 RFC 4180 標準以雙引號括起。',
  'step1.helpLineZip': '<strong>將照片一併打包上傳（ZIP）</strong>: 將 CSV 與照片檔案壓縮成一個 <code>.zip</code> 匯入後，只要儲存格內含有照片檔名（例如 <code>apple.jpg</code>，單獨填寫或與文字混排／<code>![](apple.jpg)</code> 皆可），該卡面就會自動放入該張照片。',
  'step1.helpLine5': '儲存格內僅輸入圖片 URL（<code>https://...</code>）時會將圖片最大化配置於卡面；若要與文字或數學式混排，請使用 <code>![](圖片URL)</code>。',
  'step1.helpLine6': '僅在指定圖片 URL 時才會由瀏覽器取得圖片；因 CORS 限制無法直接取得的圖片，將透過公開圖片代理（<code>wsrv.nl</code>）取得。',

  // Summary
  'summary.cardCount': '共 {count} 張卡片（A4 共 {sheets} 頁・雙面）',

  // Step 2
  'step2.title': 'Step 2: 列印設定',
  'settings.cardsPerSheet': '每頁卡片數量',
  'settings.cardsPerSheetOption': '{n} 張（{cols} 欄 × {rows} 列・{w} × {h} mm）',
  'settings.cardsPerSheetHelp': '調整每頁張數會連帶改變卡片大小。若使用市售 10 模名片卡紙，請選擇 10 張。',
  'settings.flip': '翻頁裝訂方式',
  'settings.flipLong': '長邊裝訂（推薦）',
  'settings.flipShort': '短邊裝訂',
  'settings.offsetLegend': '背面位置偏移校正',
  'settings.offsetX': '背面水平偏移 (X)',
  'settings.offsetY': '背面垂直偏移 (Y)',
  'settings.offsetHelp': '檢視背面時，+X 會將背面內容向右移、+Y 向下移（-X 向左移、-Y 向上移）。',
  'settings.cropMarks': '列印裁切標記（裁切線）',
  'settings.hole': '預留打孔空間（左側中央・直徑 6mm）',
  'settings.holeHelp': '打孔側會自動保留邊距，避免文字被裁切或遮擋（背面位置亦會自動對應調整）',
  'settings.holeGuide': '打孔記號',
  'settings.holeGuideNone': '不列印記號',
  'settings.holeGuideFirst': '僅每張紙左上角的卡片',
  'settings.holeGuideAll': '所有卡片',
  'settings.calibrationBtn': '下載校正對齊試印表',
  'settings.calibrationHelp': '將雙面列印出的校正表對著光線透視，觀察正面十字落在背面刻度的位置。將讀取到的數值加到目前的校正值中即可（檢視背面時：+X＝向右，+Y＝向下）。',

  // Step 3
  'step3.title': 'Step 3: 產生 PDF',
  'step3.generate': '產生並下載 PDF',
  'step3.cheatsheetTitle': '產生速查表 PDF（A4 一覽表）',
  'step3.cheatsheetDesc': '將匯入的資料彙整為正反面對照的 A4 單面速查表 PDF 下載。',
  'step3.generateCheatsheet': '產生並下載速查表 PDF',

  // Cheat sheet PDF options & labels
  'cheatsheetPdf.columnsLabel': '分欄版面',
  'cheatsheetPdf.columns1': '1 欄（寬鬆，適合長文或公式）',
  'cheatsheetPdf.columns2': '2 欄（精簡，每頁容納更多）',
  'cheatsheetPdf.redSheet': '紅片記憶模式（背面文字印成紅色）',
  'cheatsheetPdf.redSheetHelp': '將背面（答案／釋義）的文字與公式印成紅色，可搭配紅色透明記憶片遮蓋背誦。',
  'cheatsheetPdf.frontMonochrome': '將正面轉為黑白（紅片模式時）',
  'cheatsheetPdf.frontMonochromeHelp': '將正面的照片與圖片以黑白灰階列印，避免正面中的紅色部分在紅片下消失。',
  'cheatsheetPdf.defaultTitle': '速查表',
  'cheatsheetPdf.colFront': '正面',
  'cheatsheetPdf.colBack': '背面',
  'cheatsheetPdf.redSheetBadge': '紅片模式',
  'cheatsheetPdf.itemCount': '{count} 筆',

  // Progress
  'progress.creating': '正在建立第 {done} / {total} 面',
  'progress.creatingCheatsheet': '正在建立第 {done} / {total} 頁',
  'progress.fetchingImages': '正在載入圖片 ({done} / {total})',

  // Print Notice
  'printNotice.title': '列印注意事項',
  'printNotice.paperSize': '<strong>紙張尺寸</strong>: A4',
  'printNotice.scale': '<strong>列印比例</strong>: 請選擇「實際大小」或「100%」（務必關閉「配合紙張大小／適合頁面」）。',
  'printNotice.duplexLabel': '雙面列印',
  'print.duplexShort': '請在印表機設定中選擇「雙面列印・短邊裝訂」。',
  'print.duplexLong': '請在印表機設定中選擇「雙面列印・長邊裝訂」。',
  'printNotice.borderless': '<strong>無邊界列印</strong>: 請務必關閉「無邊界列印」（否則會因影像放大導致正反面對不齊）。',

  // Cheatsheet
  'cheatsheet.summary': '數學式、化學式與圖片語法說明（TeX・mhchem・圖片 URL 速查表）',
  'cheatsheet.intro': '在儲存格文字中加入以下語法，即可排版顯示精美的數學式、化學式或圖片。',
  'cheatsheet.inlineMath': '行內數學式: <code>$式子$</code> 或 <code>\\(式子\\)</code>',
  'cheatsheet.displayMath': '獨立行數學式（置中）: <code>$$式子$$</code> 或 <code>\\[式子\\]</code>',
  'cheatsheet.chemistry': '化學式／反應式: <code>\\ce{式子}</code>（在數學式外亦可直接使用）',
  'cheatsheet.imageZip': 'ZIP 同捆照片: 將 CSV 與照片壓縮為 <code>.zip</code>，於儲存格填寫照片檔名（如 <code>apple.jpg</code>）',
  'cheatsheet.imageStandalone': '僅顯示圖片（滿版）: 在儲存格內僅輸入圖片 URL（<code>https://...</code>）',
  'cheatsheet.imageMixed': '文字與圖片混排: <code>![](https://...)</code>（依字數自動縮放）',
  'cheatsheet.dollar': '半形錢字號: <code>\\$</code>',
  'cheatsheet.thSyntax': '語法（範例）',
  'cheatsheet.thDescription': '說明',
  'cheatsheet.descSuperscript': '上標／次方',
  'cheatsheet.descFraction': '分數',
  'cheatsheet.descSqrt': '平方根（根號）',
  'cheatsheet.descDisplay': '獨立行數學式（置中顯示）',
  'cheatsheet.descWater': '化學式（水分子）',
  'cheatsheet.descReaction': '化學反應式',
  'cheatsheet.descIon': '離子電荷',
  'cheatsheet.descEquilibrium': '平衡反應箭頭',
  'cheatsheet.descImageZip': '顯示一併放入 ZIP 內的照片（支援單圖或與文字混排）',
  'cheatsheet.descImageUrl': '單張圖片於卡片框內最大化顯示',
  'cheatsheet.descImageMd': '圖片與文字或數學式一同顯示',
  'cheatsheet.descDollar': '顯示半形錢字號',

  // Confirm Dialog
  'dialog.defaultTitle': '確認數學式語法',
  'dialog.title': '發現 {count} 處數學式語法錯誤',
  'dialog.description': '若直接產生，錯誤的部分將以紅字印出，卡片下方亦會標示「⚠ 數學式錯誤」。',
  'dialog.imageTitle': '發現 {count} 處圖片載入或語法問題',
  'dialog.imageDescription': '若直接產生，無法讀取的圖片將以紅字 URL 印出，卡片下方亦會標示「⚠ 圖片錯誤」。',
  'dialog.mixedTitle': '發現 {count} 處數學式或圖片問題',
  'dialog.mixedDescription': '若直接產生，有問題的部分將以紅字印出，卡片下方亦會顯示錯誤提示。',
  'dialog.cancel': '返回修改',
  'dialog.proceed': '略過並繼續產生',
  'dialog.rowSide': '第 {row} 列・{side}：',

  // Alerts & Messages
  'alert.emptyCsv': 'CSV 檔案中未包含有效資料。請至少輸入 1 組單字資料。',
  'alert.readFailed': '無法讀取檔案。請確認檔案編碼（UTF-8 或 Shift_JIS）及格式是否正確。',
  'alert.zipNoCsv': 'ZIP 檔案內找不到 CSV 檔案（.csv / .tsv / .txt）。請將 CSV 與照片一起壓縮至 ZIP 中。',
  'alert.zipEncrypted': '不支援受密碼保護的 ZIP 檔案，請以無密碼方式壓縮。',
  'alert.zipUnsupported': '不支援此 ZIP 檔案的壓縮方式，請使用系統內建的標準 ZIP 壓縮。',
  'alert.zipInvalid': '無法讀取 ZIP 檔案，請確認壓縮檔是否損毀。',
  'alert.pdfFailed': '產生 PDF 時發生錯誤。',
  'alert.largeFile': '卡片數量超過 1,000 張（共 {count} 張），產生 PDF 可能需要數分鐘。請不要關閉瀏覽器並耐心等候。',
  'alert.yenReplaced': '已自動將日圓符號（¥）替換為反斜線（\\）：共 {count} 處',
  'alert.zipImagesInfo': '將配置 ZIP 檔案內的 {used} 張照片（共隨附 {total} 張，全程於瀏覽器本機處理）。',
  'alert.externalImagesInfo': '包含 {count} 個外部圖片 URL。產生 PDF 時將取得圖片（受 CORS 限制的圖片會透過公開代理 wsrv.nl 取得）。',
  'alert.texWarningTitle': '數學式語法警告: 包含 {count} 處無效的 TeX 語法，但仍會繼續產生 PDF。',
  'alert.imageWarningTitle': '圖片警告: 包含 {count} 處圖片 URL 或語法問題，但仍可繼續產生 PDF。',
  'alert.mixedWarningTitle': '數學式與圖片警告: 包含 {count} 處問題，但仍可繼續產生 PDF。',
  'alert.texWarningItem': '第 {row} 列・{side}：{source} — {explanation}',
  'alert.moreItems': '以及其他 {count} 項',

  // CSV sides
  'csv.sideFront': '正面',
  'csv.sideBack': '背面',

  // Calibration sheet
  'calibration.frontTitle': '【校正對齊試印表 列印說明】',
  'calibration.frontLine1': '・紙張尺寸: A4（縱向／直向）',
  'calibration.frontLine2': '・雙面列印: 請務必開啟雙面列印，並選擇「{flip}」',
  'calibration.frontLine3': '・列印比例: 「實際大小」或「100%」（切勿勾選「配合紙張大小」）',
  'calibration.frontLine4': '・無邊界列印: 請務必關閉（否則影像放大會導致位置偏移）',
  'calibration.flipShort': '短邊裝訂',
  'calibration.flipLong': '長邊裝訂',
  'calibration.backTitle': '【校正對齊（偏移補正）操作步驟】',
  'calibration.backLine1': '1. 列印後，背面朝向自己並對著光源透光檢視。',
  'calibration.backLine2': '2. 觀察正面十字線落在背面刻度（+X/+Y）的哪個數值上。',
  'calibration.backLine3': '3. 將讀取的數值累加到畫面中的目前設定值（背面偏移補正）。',
  'calibration.backLine4': '   ・檢視背面時: +X 向右補正、-X 向左補正 / +Y 向下補正、-Y 向上補正',

  // TeX errors
  'tex.error.missingArg': '{cmd} 的 { } 缺少必要內容',
  'tex.error.missingCloseBrace': '缺少結尾大括號 }',
  'tex.error.unbalancedBraces': '大括號 { } 數量不對稱',
  'tex.error.undefinedCommand': '未定義的指令 {cmd}（請檢查拼字是否正確）',
  'tex.error.unclosedDelimiter': '{delim} 未正確封閉（數學式前後需以 {open} 與 {close} 包裹）',
  'tex.error.doubleScript': '^ 或 _ 連續使用，請使用 { } 包裹',
  'tex.error.unknown': '數學式語法有誤（{msg}）',
  'tex.errorNote': '⚠ 數學式錯誤：{error}{more}',
  'tex.moreErrors': ' 以及其他 {count} 項',

  // Image errors
  'image.error.unclosedSyntax': '圖片語法 ![](URL) 缺少結尾括號 )',
  'image.error.emptyUrl': '圖片 URL 為空（請如 ![](https://...) 指定圖片 URL）',
  'image.error.unsupportedUrl': '不支援的圖片 URL（請指定以 https:// 或 http:// 開頭的 URL）',
  'image.error.notAnImage': '該 URL 並非圖片檔案（請指定圖片本身的 URL，而非網頁網址）',
  'image.error.timeout': '取得圖片逾時（請確認網路連線或 URL）',
  'image.error.invalidDataUrl': '無法讀取圖片資料（data:image/...）',
  'image.error.fetchFailed': '無法取得圖片（請確認連結是否失效或受存取限制）',
  'image.error.zipMissing': 'ZIP 檔案內找不到對應的圖片檔案（請確認檔名是否正確）',
  'image.error.localRequiresZip': '若要使用本機圖片檔案，請將 CSV 與圖片一起壓縮成單一 ZIP 檔案後再匯入',
  'image.error.unsupportedFormat': '此瀏覽器不支援該圖片格式（如 HEIC），請轉換為 JPEG 或 PNG',
  'image.error.invalidZipImage': '無法讀取 ZIP 檔案內的圖片（請確認圖片是否損毀）',
  'image.errorNote': '⚠ 圖片錯誤：{error}{more}',
};
