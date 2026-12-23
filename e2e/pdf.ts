import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';

const POINTS_PER_MM = 72 / 25.4;

export interface PdfPage {
  readonly widthMm: number;
  readonly heightMm: number;
  readonly text: string;
  /** Every piece of text with its place, in points from the top left corner. */
  readonly pieces: readonly {
    readonly text: string;
    readonly x: number;
    readonly baseline: number;
    readonly size: number;
  }[];
  /** Names of the embedded fonts that draw text, without the subset prefix. */
  readonly fonts: readonly string[];
  /** Pictures drawn, counted each time. */
  readonly imageCount: number;
}

export async function readPdf(data: Buffer): Promise<readonly PdfPage[]> {
  const task = getDocument({
    data: new Uint8Array(data),
    // Without this, font names are left out.
    fontExtraProperties: true,
  });
  const pdf = await task.promise;
  const pages: PdfPage[] = [];
  for (let number = 1; number <= pdf.numPages; number += 1) {
    const page = await pdf.getPage(number);
    const { width, height } = page.getViewport({ scale: 1 });
    const { fnArray, argsArray } = await page.getOperatorList();
    const fonts = new Set<string>();
    let imageCount = 0;
    fnArray.forEach((operation, index) => {
      if (operation === OPS.setFont) {
        const font = page.commonObjs.get(argsArray[index][0]);
        if (!font.missingFile) fonts.add(font.name.replace(/^[A-Z]{6}\+/, ''));
      }
      if (operation === OPS.paintImageXObject) imageCount += 1;
    });
    const { items } = await page.getTextContent();
    pages.push({
      widthMm: width / POINTS_PER_MM,
      heightMm: height / POINTS_PER_MM,
      pieces: items.flatMap(item =>
        'str' in item && item.str.trim()
          ? {
              text: item.str,
              x: item.transform[4],
              baseline: height - item.transform[5],
              size: Math.hypot(item.transform[2], item.transform[3]),
            }
          : []
      ),
      text: items.map(item => ('str' in item ? item.str : '')).join(' '),
      fonts: [...fonts].sort(),
      imageCount,
    });
  }
  await task.destroy();
  return pages;
}
