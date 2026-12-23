import localFont from 'next/font/local';

// The family names are fixed so that the map's SVG can refer to them by name.
export const mapSans = localFont({
  src: [
    { path: './fonts/SourceSans3-Regular.ttf.woff2', weight: '400' },
    { path: './fonts/SourceSans3-Semibold.ttf.woff2', weight: '600' },
  ],
  variable: '--font-map-sans',
  // Preloading covers both weights, and browsers warn when a page uses only one.
  preload: false,
  declarations: [{ prop: 'font-family', value: 'mapSans' }],
});

export const mapSerif = localFont({
  src: [
    { path: './fonts/SourceSerif4SmText-Semibold.ttf.woff2', weight: '600' },
  ],
  variable: '--font-map-serif',
  adjustFontFallback: 'Times New Roman',
  declarations: [{ prop: 'font-family', value: 'mapSerif' }],
});
