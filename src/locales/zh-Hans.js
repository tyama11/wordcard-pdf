export default {
  // Meta
  'meta.title': '单词卡 PDF 生成器｜免费从 CSV 制作双面打印单词卡',

  // Header
  'app.title': '单词卡 PDF 生成器',
  'app.description': '一款从 CSV 文件生成双面打印单词卡 PDF 的网页工具。',
  'header.privacy': 'CSV 在浏览器本地处理（※ 仅在包含图片 URL 时联网获取图片）',
  'header.localeSelectAria': '选择语言',

  // AI Guide
  'ai.guide': 'AI 指南',
  'ai.heading': '用 AI 从单词书或笔记照片生成 CSV',
  'ai.body': '把照片或资料与下方的提示词发给 AI 对话助手，将返回的内容保存为 .csv 文件（如需附带照片请一起打包为 .zip），并在 Step 1 中导入。',
  'ai.copy': '复制提示词',
  'ai.copied': '已复制',
  'ai.copyFailed': '复制失败，请手动选择下方提示词进行复制',
  'ai.viewPrompt': '查看提示词',
  'ai.termsNote': '※ 请在确认所使用 AI 的服务条款后再行使用。',
  'ai.prompt': `请根据所附照片或资料制作单词卡数据，并以代码块形式输出符合以下格式的 CSV：
- 第 1 行表头必须严格为「front,back」
- 每行一张卡片，第 1 列为正面（单词或题目），第 2 列为反面（释义或答案）
- 保持卡片内容为原资料中所写的语言不变
- 若单元格内包含逗号、换行或双引号，需用 "..." 将整项包裹；项内的双引号用连续两个双引号 "" 转义表示
- 行内数学公式使用 $...$，独立行数学公式使用 $$...$$，化学式与反应式使用 \\ce{...}
- 普通美元符号（如金额）请写作 \\$
- 如需在卡面插入图片，请填写同捆在 ZIP 中的照片文件名（如 apple.jpg）或图片 URL（https://...）；与文字混排时也可使用 ![](文件名或URL)
- 无法看清的部分切勿自行猜测补充，请在 CSV 代码块下方集中列出说明
- 如果没有图片且图解有助于理解，请根据原资料创建 SVG，使用 images/diagram-01.svg 等唯一文件路径，与 CSV 一起打包成 ZIP。无法创建文件时，请提供完整 SVG 代码和文件名`,

  // Step 1
  'step1.title': 'Step 1: 选择 CSV（或含照片的 ZIP）',
  'step1.dropZoneAria': '选择或拖拽上传 CSV 或 ZIP 文件',
  'step1.dropZoneText': '将文件拖拽到此处，或者',
  'step1.browse': '选择文件',
  'step1.downloadSample': '下载示例 CSV',
  'step1.helpSummary': '关于 CSV 格式与编写说明',
  'step1.helpLine1': '将第 1 列读取为<strong>正面</strong>，第 2 列读取为<strong>反面</strong>（第 3 列及之后的内容将被忽略）。',
  'step1.helpLine2': '首行表头会自动识别（如 <code>front,back</code> 等）。',
  'step1.helpLine3': '字符编码支持 <strong>UTF-8</strong>（带/不带 BOM）与 <strong>Shift_JIS</strong>（自动检测）。',
  'step1.helpLine4': '若单元格内含有换行或逗号，请遵循 RFC 4180 标准用双引号将其包裹。',
  'step1.helpLineZip': '<strong>将照片打包一起上传（ZIP）</strong>: 将 CSV 与照片文件打包为一个 <code>.zip</code> 上传后，只要单元格中含有照片文件名（如 <code>apple.jpg</code>，单独填写或与文字混排 / <code>![](apple.jpg)</code> 均可），对应卡面就会放入该照片。',
  'step1.helpLine5': '单元格内仅填写图片 URL（<code>https://...</code>）时图片将铺满卡片；与文字或公式混排时请使用 <code>![](图片URL)</code>。',
  'step1.helpLine6': '仅在指定图片 URL 时由浏览器获取图片；因 CORS 限制无法直连的图片将通过公开图片代理（<code>wsrv.nl</code>）获取。',

  // Summary
  'summary.cardCount': '{count} 张卡片（A4 共 {sheets} 页・双面）',

  // Step 2
  'step2.title': 'Step 2: 打印设置',
  'settings.cardsPerSheet': '每页卡片张数',
  'settings.cardsPerSheetOption': '{n} 张（{cols} 列 × {rows} 行・{w} × {h} mm）',
  'settings.cardsPerSheetHelp': '更改每页张数会调整卡片尺寸。若配合市售的 10 面名片打印纸使用，请选择 10 张。',
  'settings.flip': '装订方式',
  'settings.flipLong': '长边翻转（推荐）',
  'settings.flipShort': '短边翻转',
  'settings.offsetLegend': '反面对齐微调',
  'settings.offsetX': '反面水平偏移 X',
  'settings.offsetY': '反面垂直偏移 Y',
  'settings.offsetHelp': '以卡片反面为基准：+X 向右移，+Y 向下移（-X 向左移，-Y 向上移）。',
  'settings.cropMarks': '打印裁切标记（角线）',
  'settings.hole': '预留打孔位置（左侧居中・直径 6mm）',
  'settings.holeHelp': '打孔侧会自动留出边距以防文字被遮挡（反面也会自动对称调整）',
  'settings.holeGuide': '打孔参考标记',
  'settings.holeGuideNone': '不打印',
  'settings.holeGuideFirst': '仅每页左上角卡片',
  'settings.holeGuideAll': '所有卡片',
  'settings.calibrationBtn': '下载校准测试页',
  'settings.calibrationHelp': '将双面打印好的校准测试页对着光线透光观察，查看正面的十字线落在此面（反面）刻度的哪个坐标。将读取到的数值累加到当前偏移量中（面朝反面：+X 向右，+Y 向下）。',

  // Step 3
  'step3.title': 'Step 3: 生成 PDF',
  'step3.generate': '生成并下载 PDF',
  'step3.cheatsheetTitle': '生成速查表 PDF（A4 一览表）',
  'step3.cheatsheetDesc': '将导入的数据汇总为正反面对照的 A4 单面速查表 PDF 下载。',
  'step3.generateCheatsheet': '生成并下载速查表 PDF',

  // Cheat sheet PDF options & labels
  'cheatsheetPdf.columnsLabel': '分栏布局',
  'cheatsheetPdf.columns1': '1 栏（宽松，适合长文或公式）',
  'cheatsheetPdf.columns2': '2 栏（紧凑，每页容纳更多）',
  'cheatsheetPdf.redSheet': '红膜记忆模式（反面文字印成红色）',
  'cheatsheetPdf.redSheetHelp': '将反面（答案/释义）的文字与公式印为红色，可配合红色透明记忆膜遮挡背诵。',
  'cheatsheetPdf.frontMonochrome': '将正面转为黑白（红膜模式时）',
  'cheatsheetPdf.frontMonochromeHelp': '将正面的照片和图片以黑白灰度打印，防止正面中的红色部分被红膜遮挡消失。',
  'cheatsheetPdf.defaultTitle': '速查表',
  'cheatsheetPdf.colFront': '正面',
  'cheatsheetPdf.colBack': '反面',
  'cheatsheetPdf.redSheetBadge': '红膜模式',
  'cheatsheetPdf.itemCount': '{count} 条',

  // Progress
  'progress.creating': '正在生成第 {done} / {total} 页',
  'progress.creatingCheatsheet': '正在生成第 {done} / {total} 页',
  'progress.fetchingImages': '正在加载图片 ({done} / {total})',

  // Print Notice
  'printNotice.title': '打印注意事项',
  'printNotice.paperSize': '<strong>纸张大小</strong>: A4',
  'printNotice.scale': '<strong>打印缩放</strong>: 请选择「实际大小」或「100%」（切勿勾选「适合纸张大小 / 缩放到可打印区域」）。',
  'printNotice.duplexLabel': '双面打印',
  'print.duplexShort': '请设置为「双面打印・短边翻转」。',
  'print.duplexLong': '请设置为「双面打印・长边翻转」。',
  'printNotice.borderless': '<strong>无边距打印</strong>: 请务必关闭「无边距打印」（开启会导致图像被放大偏移）。',

  // Cheatsheet
  'cheatsheet.summary': '数学公式、化学式与图片编写方法（TeX / mhchem / 图片 URL 速查表）',
  'cheatsheet.intro': '在单元格文本中嵌入以下语法，即可美观地排版显示数学公式、化学式和图片。',
  'cheatsheet.inlineMath': '行内公式: <code>$公式$</code> 或 <code>\\(公式\\)</code>',
  'cheatsheet.displayMath': '独立行公式（居中）: <code>$$公式$$</code> 或 <code>\\[公式\\]</code>',
  'cheatsheet.chemistry': '化学式与方程式: <code>\\ce{公式}</code>（在公式环境外也可直接书写）',
  'cheatsheet.imageZip': 'ZIP 同捆照片: 将 CSV 与照片打包为 <code>.zip</code>，在单元格中填写照片文件名（如 <code>apple.jpg</code>）',
  'cheatsheet.imageStandalone': '仅显示图片（满卡）: 单元格内仅填写图片 URL（<code>https://...</code>）',
  'cheatsheet.imageMixed': '文字与图片混排: <code>![](https://...)</code>（随字数自动缩放）',
  'cheatsheet.dollar': '普通半角美元符号: <code>\\$</code>',
  'cheatsheet.thSyntax': '语法示例',
  'cheatsheet.thDescription': '说明',
  'cheatsheet.descSuperscript': '上标与乘方',
  'cheatsheet.descFraction': '分数',
  'cheatsheet.descSqrt': '平方根（根号）',
  'cheatsheet.descDisplay': '独立行公式（居中显示）',
  'cheatsheet.descWater': '化学式（水）',
  'cheatsheet.descReaction': '化学反应方程式',
  'cheatsheet.descIon': '离子电荷',
  'cheatsheet.descEquilibrium': '化学平衡可逆箭头',
  'cheatsheet.descImageZip': '显示 ZIP 包内的同名照片（支持单图或与文字混排）',
  'cheatsheet.descImageUrl': '单张图片在卡片内最大化显示',
  'cheatsheet.descImageMd': '图片与文字或公式同卡混排',
  'cheatsheet.descDollar': '显示半角美元符号',

  // Confirm Dialog
  'dialog.defaultTitle': '公式检查',
  'dialog.title': '发现 {count} 处公式语法错误',
  'dialog.description': '如果直接生成，有错误的部分将以红字打印，并在卡片下方标注「⚠ 公式错误」。',
  'dialog.imageTitle': '发现 {count} 处图片加载或语法问题',
  'dialog.imageDescription': '如果直接生成，无法读取的图片将以红色 URL 打印，并在卡片下方标注「⚠ 图片错误」。',
  'dialog.mixedTitle': '发现 {count} 处公式或图片问题',
  'dialog.mixedDescription': '如果直接生成，有问题的内容将以红字打印，并在卡片下方显示错误提示。',
  'dialog.cancel': '返回修改',
  'dialog.proceed': '仍然生成',
  'dialog.rowSide': '第 {row} 行・{side}：',

  // Alerts & Messages
  'alert.emptyCsv': 'CSV 文件中没有有效数据。请至少输入一行单词对。',
  'alert.readFailed': '无法读取文件。请检查字符编码（UTF-8 或 Shift_JIS）及文件格式。',
  'alert.zipNoCsv': 'ZIP 压缩包内未找到 CSV 文件（.csv / .tsv / .txt）。请将 CSV 与照片一起打包。',
  'alert.zipEncrypted': '不支持带密码的 ZIP 文件，请使用无密码压缩。',
  'alert.zipUnsupported': '不支持该 ZIP 文件的压缩方式，请使用系统默认的 ZIP 压缩。',
  'alert.zipInvalid': '无法读取 ZIP 文件，请确认压缩包未损坏。',
  'alert.pdfFailed': '生成 PDF 时发生错误。',
  'alert.largeFile': '卡片数量超过 1,000 张（共 {count} 张），生成 PDF 可能需要几分钟。请不要关闭浏览器并耐心等待。',
  'alert.yenReplaced': '已将日元符号（¥）转换为反斜杠（\\）：共 {count} 处',
  'alert.zipImagesInfo': '将使用 ZIP 包内的 {used} 张照片（共包含 {total} 张，全程仅在浏览器本地处理）。',
  'alert.externalImagesInfo': '包含 {count} 个外部图片 URL。生成 PDF 时将获取图片（受 CORS 限制的图片将通过公开代理 wsrv.nl 获取）。',
  'alert.texWarningTitle': '公式语法警告: 包含 {count} 处无效 TeX 语法，但仍将继续生成 PDF。',
  'alert.imageWarningTitle': '图片警告: 包含 {count} 处图片 URL 或语法问题，但仍可继续生成 PDF。',
  'alert.mixedWarningTitle': '公式与图片警告: 包含 {count} 处问题，但仍可继续生成 PDF。',
  'alert.texWarningItem': '第 {row} 行・{side}：{source} — {explanation}',
  'alert.moreItems': '以及其他 {count} 项',

  // CSV sides
  'csv.sideFront': '正面',
  'csv.sideBack': '反面',

  // Calibration sheet
  'calibration.frontTitle': '【校准测试页打印说明】',
  'calibration.frontLine1': '・纸张大小: A4（纵向）',
  'calibration.frontLine2': '・双面打印: 必须开启双面打印，并选择「{flip}」',
  'calibration.frontLine3': '・打印缩放: 「实际大小」或「100%」（切勿选择「适合纸张大小」）',
  'calibration.frontLine4': '・无边距打印: 务必关闭（开启会导致图像被放大偏移）',
  'calibration.flipShort': '短边翻转',
  'calibration.flipLong': '长边翻转',
  'calibration.backTitle': '【对齐与偏移校准步骤】',
  'calibration.backLine1': '1. 打印完成后，将此反面朝向自己，对着光线透光观察。',
  'calibration.backLine2': '2. 查看正面的十字线落在此面刻度（+X/+Y）的哪个坐标位置。',
  'calibration.backLine3': '3. 将读取出的数值累加填入屏幕上的当前偏移微调项中。',
  'calibration.backLine4': '   ・面朝反面观察：+X 向右微调，-X 向左微调 / +Y 向下微调，-Y 向上微调',

  // TeX errors
  'tex.error.missingArg': '{cmd} 缺少 { } 内的必要参数',
  'tex.error.missingCloseBrace': '缺少右花括号 }',
  'tex.error.unbalancedBraces': '花括号 { } 未正确闭合或配对',
  'tex.error.undefinedCommand': '未知的命令 {cmd}（请检查拼写）',
  'tex.error.unclosedDelimiter': '{delim} 未闭合（公式需包裹在 {open} 与 {close} 之间）',
  'tex.error.doubleScript': '^ 或 _ 连续使用，请使用 { } 将其组合',
  'tex.error.unknown': '公式书写格式有误（{msg}）',
  'tex.errorNote': '⚠ 公式错误：{error}{more}',
  'tex.moreErrors': ' 及其余 {count} 处',

  // Image errors
  'image.error.unclosedSyntax': '图片语法 ![](URL) 缺少右括号 )',
  'image.error.emptyUrl': '图片 URL 为空（请按 ![](https://...) 格式填写 URL）',
  'image.error.unsupportedUrl': '不支持的图片 URL（请使用以 https:// 或 http:// 开头的 URL）',
  'image.error.notAnImage': '该 URL 不是图片文件（请填写图片本身的直链 URL，而非网页地址）',
  'image.error.timeout': '获取图片超时（请检查网络连接或 URL）',
  'image.error.invalidDataUrl': '无法读取图片数据（data:image/...）',
  'image.error.fetchFailed': '无法获取图片（请检查 URL 是否失效或受访问限制）',
  'image.error.zipMissing': 'ZIP 包内未找到对应的图片文件（请检查文件名是否正确）',
  'image.error.localRequiresZip': '若要使用本地图片文件，请将 CSV 与图片一起打包为一个 ZIP 文件后导入',
  'image.error.unsupportedFormat': '当前浏览器不支持该图片格式（如 HEIC），请转换为 JPEG 或 PNG',
  'image.error.invalidZipImage': '无法读取 ZIP 包内的图片文件（请检查图片是否损坏）',
  'image.errorNote': '⚠ 图片错误：{error}{more}',
};