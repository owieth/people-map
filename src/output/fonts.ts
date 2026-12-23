/** The families `MapSvg` asks for first. */
const MAP_FONTS = new Set(['mapSans', 'mapSerif']);

async function toDataUrl(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`The font ${url} did not load.`);
  const content = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(content);
  });
}

function findFontFaces(): readonly CSSFontFaceRule[] {
  return [...document.styleSheets]
    .flatMap(sheet => [...sheet.cssRules])
    .filter(rule => rule instanceof CSSFontFaceRule)
    .filter(({ style }) =>
      MAP_FONTS.has(style.getPropertyValue('font-family').replace(/["']/g, ''))
    );
}

/**
 * The page's own font rules with the font files inside, because an image cannot
 * load anything.
 */
export async function createFontStyles(): Promise<string> {
  const faces = findFontFaces();
  if (faces.length === 0) throw new Error('The page has no map fonts.');
  const rules = faces.map(async ({ style, parentStyleSheet }) => {
    const [, path = ''] =
      /url\(["']?([^"')]+)/.exec(style.getPropertyValue('src')) ?? [];
    const url = new URL(path, parentStyleSheet?.href ?? document.baseURI);
    return `@font-face{font-family:${style.getPropertyValue('font-family')};font-weight:${style.getPropertyValue('font-weight')};src:url(${await toDataUrl(url.href)})}`;
  });
  return (await Promise.all(rules)).join('');
}
