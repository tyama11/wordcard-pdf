# wordcard-pdf AI guide

Use this guide to prepare input for the [Wordcard PDF maker](https://tyama11.github.io/wordcard-pdf/). Turn the material supplied by the user into a CSV with matching card fronts and backs.

## Input format

- Prefer UTF-8 CSV. Column 1 is the front and column 2 is the back. Use front,back or 表,裏 as the header. Further columns are ignored.
- Enclose fields containing commas, line breaks or double quotes in double quotes. Double any quote inside a field. One CSV record represents one card.
- Headerless CSV, TSV, TXT and Shift_JIS are also supported. Use UTF-8 CSV when unsure.
- Write math as $...$ or $$...$$ and chemistry as \ce{H2O}. Escape a literal dollar sign as \$.

~~~csv
front,back
apple,りんご
"Heart anatomy ![](images/heart.svg)","The left ventricle pumps blood to the body."
"$x^2$ の微分","$2x$"
~~~

## Source material and images

Preserve the order, language and front/back pairing of the supplied material. List unreadable passages after the CSV without guessing. If asked to create questions, follow the requested scope and difficulty.

Use images supplied by the user. When an item has no image and a diagram would help explain shape, position, structure or a graph, create an SVG. Base it on the source material. Mark schematic diagrams as such and avoid inventing values or structures. Put labels that reveal the answer on the back when the front asks a question.

Give each SVG a unique filename, a viewBox, a light background, dark lines and legible text at card size. Avoid external images and fonts. Write a path such as images/diagram-01.svg in a cell for an image alone. Use ![](images/diagram-01.svg) to mix an image with text.

Bundle the CSV and images in one ZIP. Include one CSV and make the paths in it match the files in the ZIP. Image URLs may be sent to their host or to wsrv.nl when the app retrieves images. Bundle images to avoid external image requests.

## Output

If file creation is available, provide the CSV or a ZIP containing the CSV and images. Otherwise, output the CSV in a code block and each complete SVG source in a separate code block with its filename. Explain the ZIP layout. Never link to files that were not created.

## Create and print the PDF

1. Choose the CSV or ZIP in Step 1 of the app.
2. In Step 2, choose the card count, binding edge, hole margin and crop marks for the paper. Use 10 cards per sheet for standard A4 10 panel business card stock (91 × 55 mm).
3. Create and download the PDF in Step 3.
4. Print on A4, double sided, with the same binding edge and at actual size or 100%. Turn off fit to page and borderless printing.

If the sides are misaligned, print the alignment sheet with the same settings. Add the measured displacement to the current back offset X/Y in millimeters. Positive X moves the back right and positive Y moves it down.

The app processes CSV and generates PDFs in the browser. Sending photos to an AI service shares them with that service. Follow the user's choice of service and sharing scope.

Full documentation https://github.com/tyama11/wordcard-pdf/blob/main/README.md
