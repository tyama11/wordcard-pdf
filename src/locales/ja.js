export default {
  // Meta
  'meta.title': '単語カードPDFメーカー｜CSVから両面印刷の単語帳を無料で作成',

  // Header
  'app.title': '単語カードPDFメーカー',
  'app.description': 'CSVファイルから両面印刷用の単語カードPDFを生成するWebツールです。',
  'header.privacy': 'CSVはブラウザ内で処理されます（※画像URL指定時のみ画像を取得します）',
  'header.localeSelectAria': '言語を選択',

  // AI Guide
  'ai.guide': 'AI向け指示書',
  'ai.heading': '単語帳やノートの写真から、AIでCSVを作れます',
  'ai.body': '写真や資料と下の依頼文をAIチャットに渡し、返ってきた内容を .csv で保存して（写真も載せる場合はZIPにまとめて）Step 1 で読み込んでください。',
  'ai.copy': '依頼文をコピー',
  'ai.copied': 'コピーしました',
  'ai.copyFailed': 'コピーできませんでした。下の依頼文を選択してコピーしてください',
  'ai.viewPrompt': '依頼文を見る',
  'ai.termsNote': '※ご利用のAIの利用規約を確認の上実行してください。',
  'ai.prompt': `添付した写真・資料から単語カードのデータを作成し、次の形式のCSVをコードブロックで出力してください。
- 1行目は「表,裏」というヘッダーにする
- 1行に1枚とし、1列目を表面（単語・問題）、2列目を裏面（意味・答え）にする
- カンマ・改行・ダブルクォートを含む項目は全体を "..." で囲み、項目内の " は "" と重ねる
- 数式はインラインを $...$、独立行を $$...$$、化学式・反応式は \\ce{...} の形式で書く
- 通常のドル記号（金額など）は \\$ と書く
- カードに画像を載せる場合は、ZIP同梱する写真ファイル名（例: apple.jpg）または画像URL（https://...）を書く（文字と混在させる場合は ![](ファイル名またはURL) も可）
- 読み取れない箇所は推測で埋めず、CSVの後に一覧で知らせる
- 画像がなく図が理解に役立つ項目では、資料に基づく SVG を作成し、images/diagram-01.svg のような名前で CSV と同じ ZIP に入れる。答えを示すラベルは必要に応じて裏面に置く。ファイルを作れない場合は SVG の完全なコードとファイル名を示す`,

  // Step 1
  'step1.title': 'Step 1: CSV（または写真入りZIP）を選ぶ',
  'step1.dropZoneAria': 'CSVまたはZIPファイルを選択またはドロップ',
  'step1.dropZoneText': 'ここにファイルをドラッグ＆ドロップ、または',
  'step1.browse': 'ファイルを選択',
  'step1.downloadSample': 'サンプルCSVをダウンロード',
  'step1.helpSummary': 'CSVの形式・書き方について',
  'step1.helpLine1': '1列目を<strong>表面（表）</strong>、2列目を<strong>裏面（裏）</strong>として読み込みます（3列目以降は無視されます）。',
  'step1.helpLine2': '1行目のヘッダーは自動検出されます（<code>表|裏</code>、<code>front|back</code>、<code>問題|答え</code> など）。',
  'step1.helpLine3': '文字コードは <strong>UTF-8</strong>（BOM付き/なし）および <strong>Shift_JIS</strong> に対応しています（自動判定）。',
  'step1.helpLine4': 'セル内に改行やカンマを含む場合は、RFC 4180 規格に従いダブルクォートで囲んでください。',
  'step1.helpLineZip': '<strong>写真を一緒に上げる（ZIP）</strong>: CSVと写真ファイルを1つの <code>.zip</code> にまとめて読み込むと、セルに写真名（例: <code>apple.jpg</code>）が入っている面にその写真が配置されます（文字と混在させる場合もそのまま写真名、または <code>![](apple.jpg)</code> と書けます）。',
  'step1.helpLine5': 'セルに画像URL（<code>https://...</code>）のみを入力するとカード全面に画像を配置し、文字や数式と混在させる場合は <code>![](画像URL)</code> で画像を埋め込めます。',
  'step1.helpLine6': '画像URLを指定した場合のみブラウザから画像を取得します。CORS制限により直接取得できない画像は、公開画像プロキシ（<code>wsrv.nl</code>）を経由して取得します。',

  // Summary
  'summary.cardCount': '{count}枚のカード（A4 {sheets}枚・両面）',

  // Step 2
  'step2.title': 'Step 2: 印刷設定',
  'settings.cardsPerSheet': '1ページあたりの枚数',
  'settings.cardsPerSheetOption': '{n}枚（{cols}列×{rows}行・{w}×{h}mm）',
  'settings.cardsPerSheetHelp': '枚数を変えるとカードの大きさも変わります。市販の10面名刺カード用紙に合わせる場合は、10枚を選んでください。',
  'settings.flip': 'とじ方',
  'settings.flipLong': '長辺とじ（推奨）',
  'settings.flipShort': '短辺とじ',
  'settings.offsetLegend': '裏面のずれ補正',
  'settings.offsetX': '裏面オフセット X',
  'settings.offsetY': '裏面オフセット Y',
  'settings.offsetHelp': '裏面を見たとき、+X は裏面を右へ、+Y は裏面を下へ移動します（-X は左へ、-Y は上へ移動）。',
  'settings.cropMarks': 'トンボ（裁断マーク）を印刷する',
  'settings.hole': '穴あけ位置をあける（左辺中央・直径6mm）',
  'settings.holeHelp': '文字が穴にかからないよう、穴側に余白をとります（裏面も穴の位置に合わせて自動調整）',
  'settings.holeGuide': '穴の目印',
  'settings.holeGuideNone': '印刷しない',
  'settings.holeGuideFirst': '各シートの左上のカードのみ',
  'settings.holeGuideAll': 'すべてのカード',
  'settings.calibrationBtn': '位置合わせシートをダウンロード',
  'settings.calibrationHelp': '両面印刷した位置合わせシートを光に透かし、表の十字が裏の目盛りのどこに見えるかを読み取ります。読み取った値を、今の補正値に足して入力してください（裏面を見て +X＝右、+Y＝下）。',

  // Step 3
  'step3.title': 'Step 3: PDFを作る',
  'step3.generate': 'PDFを作成してダウンロード',
  'step3.cheatsheetTitle': 'チートシートPDFを作る（A4一覧表）',
  'step3.cheatsheetDesc': '読み込んだデータを表・裏の一覧表にまとめてA4片面PDFでダウンロードできます。',
  'step3.generateCheatsheet': 'チートシートPDFを作成してダウンロード',

  // Cheat sheet PDF options & labels
  'cheatsheetPdf.columnsLabel': '段組レイアウト',
  'cheatsheetPdf.columns1': '1段組（ゆったり・長文や数式向け）',
  'cheatsheetPdf.columns2': '2段組（コンパクト・たくさん収める）',
  'cheatsheetPdf.redSheet': '赤シート対応モード（裏面の文字を赤色にする）',
  'cheatsheetPdf.redSheetHelp': '裏面（答え・意味）の文字や数式を赤色で印刷し、市販の赤シートで隠して暗記できます。',
  'cheatsheetPdf.frontMonochrome': '表面をモノクロにする（赤シート対応時）',
  'cheatsheetPdf.frontMonochromeHelp': '表面の写真や図を白黒で印刷し、赤い部分が赤シートで消えるのを防ぎます。',
  'cheatsheetPdf.defaultTitle': 'チートシート',
  'cheatsheetPdf.colFront': '表',
  'cheatsheetPdf.colBack': '裏',
  'cheatsheetPdf.redSheetBadge': '赤シート対応',
  'cheatsheetPdf.itemCount': '{count}件',

  // Progress
  'progress.creating': '{done} / {total} 面を作成中',
  'progress.creatingCheatsheet': '{done} / {total} ページを作成中',
  'progress.fetchingImages': '画像を読み込み中 ({done} / {total})',

  // Print Notice
  'printNotice.title': '印刷時の注意',
  'printNotice.paperSize': '<strong>用紙サイズ</strong>: A4',
  'printNotice.scale': '<strong>倍率設定</strong>: 「実際のサイズ」または「100%」を選択してください（「ページに合わせる / 用紙に合わせる」は必ずOFF）。',
  'printNotice.duplexLabel': '両面印刷',
  'print.duplexShort': '「両面印刷・短辺とじ」に設定してください。',
  'print.duplexLong': '「両面印刷・長辺とじ」に設定してください。',
  'printNotice.borderless': '<strong>フチなし印刷</strong>: 「フチなし印刷」はOFFにしてください（拡大されて位置がずれます）。',

  // Cheatsheet
  'cheatsheet.summary': '数式・化学式・画像の書き方（TeX・mhchem・画像URLチートシート）',
  'cheatsheet.intro': 'セル内のテキストに以下の記法を埋め込むことで、数式・化学式や画像をきれいに表示できます。',
  'cheatsheet.inlineMath': 'インライン数式: <code>$式$</code> または <code>\\(式\\)</code>',
  'cheatsheet.displayMath': '独立行数式（センタリング）: <code>$$式$$</code> または <code>\\[式\\]</code>',
  'cheatsheet.chemistry': '化学式・反応式: <code>\\ce{式}</code>（数式の外でもそのまま記述できます）',
  'cheatsheet.imageZip': 'ZIP同梱の写真: CSVと写真を <code>.zip</code> にまとめ、セルに写真名（<code>apple.jpg</code> など）を記述',
  'cheatsheet.imageStandalone': '画像のみ（カード全面）: セルに画像URL（<code>https://...</code>）のみを記述',
  'cheatsheet.imageMixed': 'テキストと画像の混在: <code>![](https://...)</code>（文字数に合わせて自動縮小）',
  'cheatsheet.dollar': '通常のドル記号（半角）: <code>\\$</code>',
  'cheatsheet.thSyntax': '書き方（例）',
  'cheatsheet.thDescription': '説明',
  'cheatsheet.descSuperscript': '上付き添字・累乗',
  'cheatsheet.descFraction': '分数',
  'cheatsheet.descSqrt': '平方根（ルート）',
  'cheatsheet.descDisplay': '独立行数式（センタリング表示）',
  'cheatsheet.descWater': '化学式（水）',
  'cheatsheet.descReaction': '化学反応式',
  'cheatsheet.descIon': 'イオン電荷',
  'cheatsheet.descEquilibrium': '平衡反応の矢印',
  'cheatsheet.descImageZip': 'ZIPに一緒に入れた写真をカード面に表示（文字との混在も可）',
  'cheatsheet.descImageUrl': '画像単体でカード枠内に最大化表示',
  'cheatsheet.descImageMd': 'テキストや数式と一緒に画像を表示',
  'cheatsheet.descDollar': '半角ドル記号の表示',

  // Confirm Dialog
  'dialog.defaultTitle': '数式の確認',
  'dialog.title': '数式の書き方に誤りが{count}件あります',
  'dialog.description': 'このまま作成すると、誤りのある部分は赤字で印刷され、カードの下に「⚠ 数式エラー」と表示されます。',
  'dialog.imageTitle': '画像の読み込み・記法に問題が{count}件あります',
  'dialog.imageDescription': 'このまま作成すると、読み込めない画像は赤字のURL等で印刷され、カードの下に「⚠ 画像エラー」と表示されます。',
  'dialog.mixedTitle': '数式または画像に問題が{count}件あります',
  'dialog.mixedDescription': 'このまま作成すると、問題のある箇所は赤字で印刷され、カードの下にエラー注記が表示されます。',
  'dialog.cancel': '戻って直す',
  'dialog.proceed': 'このまま作成する',
  'dialog.rowSide': '{row}行目・{side}：',

  // Alerts & Messages
  'alert.emptyCsv': 'CSVファイルに有効なデータが含まれていません。1行以上の単語ペアを入力してください。',
  'alert.readFailed': 'ファイルを読み込めませんでした。文字コード（UTF-8 または Shift_JIS）およびファイル形式をご確認ください。',
  'alert.zipNoCsv': 'ZIPファイル内にCSVファイル（.csv / .tsv / .txt）が見つかりませんでした。CSVと写真を一緒にZIPへ入れてください。',
  'alert.zipEncrypted': 'パスワード付きのZIPファイルには対応していません。パスワードなしで圧縮してください。',
  'alert.zipUnsupported': 'このZIPファイルの圧縮方式には対応していません。OS標準のZIP圧縮をご利用ください。',
  'alert.zipInvalid': 'ZIPファイルを読み込めませんでした。破損していないかご確認ください。',
  'alert.pdfFailed': 'PDFの作成中にエラーが発生しました。',
  'alert.largeFile': 'カード数が1,000枚を超えているため（{count}枚）、PDF生成に数分かかる場合があります。ブラウザを閉じずにお待ちください。',
  'alert.yenReplaced': '円記号（¥）をバックスラッシュ（\\）として読み替えました：{count}か所',
  'alert.zipImagesInfo': 'ZIP内の写真 {used}件（同梱 {total}件）をカードに配置します（ブラウザ内だけで処理されます）。',
  'alert.externalImagesInfo': '外部の画像URLが{count}件含まれています。PDF作成時に画像を取得します（直接取得できない画像は公開プロキシ wsrv.nl を経由します）。',
  'alert.texWarningTitle': '数式記法エラー: {count}件の無効なTeX記法が含まれていますが、PDFはそのまま生成されます。',
  'alert.imageWarningTitle': '画像エラー: {count}件の画像URLまたは記法に問題がありますが、PDFはそのまま生成できます。',
  'alert.mixedWarningTitle': '数式・画像エラー: {count}件の問題が含まれていますが、PDFはそのまま生成できます。',
  'alert.texWarningItem': '{row}行目・{side}：{source} — {explanation}',
  'alert.moreItems': 'ほか{count}件',

  // CSV sides
  'csv.sideFront': '表面',
  'csv.sideBack': '裏面',

  // Calibration sheet
  'calibration.frontTitle': '【位置合わせシートの印刷手順】',
  'calibration.frontLine1': '・用紙サイズ: A4（タテ）',
  'calibration.frontLine2': '・両面印刷: 必ず両面印刷にし、「{flip}」を選択',
  'calibration.frontLine3': '・印刷倍率: 「実際のサイズ」または「100%」（「用紙に合わせる」は必ずOFF）',
  'calibration.frontLine4': '・フチなし印刷: 必ずOFF（拡大されて位置がずれます）',
  'calibration.flipShort': '短辺とじ',
  'calibration.flipLong': '長辺とじ',
  'calibration.backTitle': '【位置合わせ（ズレ補正）の手順】',
  'calibration.backLine1': '1. 印刷後、この裏面を手前にして明るい光に透かします。',
  'calibration.backLine2': '2. 表面の十字線が、裏面の目盛り（+X/+Y）のどこに見えるかを読み取ります。',
  'calibration.backLine3': '3. 読み取った数値を、画面の現在の補正値（裏面オフセット）に足してください。',
  'calibration.backLine4': '   ・裏面を見て: +X は右へ、-X は左へ / +Y は下へ、-Y は上へ補正',

  // TeX errors
  'tex.error.missingArg': '{cmd} の { } の中身が足りません',
  'tex.error.missingCloseBrace': '閉じかっこ } が足りません',
  'tex.error.unbalancedBraces': 'かっこ { } の数が合っていません',
  'tex.error.undefinedCommand': '{cmd} という命令はありません（つづりを確認してください）',
  'tex.error.unclosedDelimiter': '{delim} が閉じられていません（数式は {open} と {close} ではさみます）',
  'tex.error.doubleScript': '^ や _ が続けて使われています。{ } でまとめてください',
  'tex.error.unknown': '数式の書き方に誤りがあります（{msg}）',
  'tex.errorNote': '⚠ 数式エラー：{error}{more}',
  'tex.moreErrors': ' ほか{count}件',

  // Image errors
  'image.error.unclosedSyntax': '画像の記法 ![](URL) の閉じかっこ ) が足りません',
  'image.error.emptyUrl': '画像のURLが空です（![](https://...) のようにURLを指定してください）',
  'image.error.unsupportedUrl': '対応していない画像URLです（https:// または http:// で始まるURLを指定してください）',
  'image.error.notAnImage': '画像ファイルではありません（Webページではなく画像自体のURLを指定してください）',
  'image.error.timeout': '画像の取得がタイムアウトしました（通信状況またはURLを確認してください）',
  'image.error.invalidDataUrl': '画像データ（data:image/...）を読み込めませんでした',
  'image.error.fetchFailed': '画像を取得できませんでした（URLのリンク切れやアクセス制限を確認してください）',
  'image.error.zipMissing': 'ZIP内に該当する画像ファイルが見つかりません（ファイル名を確認してください）',
  'image.error.localRequiresZip': 'ローカルの画像ファイルを使う場合は、CSVと画像を1つのZIPファイルにまとめて読み込んでください',
  'image.error.unsupportedFormat': 'このブラウザでは非対応の画像形式（HEICなど）です。JPEGまたはPNGに変換してください',
  'image.error.invalidZipImage': 'ZIP内の画像ファイルを読み込めませんでした（画像が破損していないか確認してください）',
  'image.errorNote': '⚠ 画像エラー：{error}{more}',
};
