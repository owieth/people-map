// Draws the avatars of the sample map and saves them as WebP files next to this
// script. Run `node src/sample/avatars/generate.mjs` after changing a drawing.
import { writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const SIZE = 512;
const INK = '#2b2723';

const SKIN = {
  porcelain: '#f3d9c5',
  light: '#ecc9ae',
  warm: '#dcae8a',
  tan: '#c48f68',
  brown: '#99684a',
  deep: '#70493a',
};
const HAIR = {
  black: '#2f2a2a',
  dark: '#4b362c',
  brown: '#74523b',
  auburn: '#9a5638',
  blond: '#cfa766',
  grey: '#a39d95',
  silver: '#d3cec5',
};
const BACKDROP = {
  sage: '#b9c7b5',
  sand: '#e2d2b1',
  rose: '#dfbdb0',
  mist: '#b7c6cf',
  clay: '#d3a78c',
  lilac: '#c8becb',
  moss: '#a3b09a',
  straw: '#e4cd94',
};

const path = (d, fill) => `<path d="${d}" fill="${fill}"/>`;
const circle = (cx, cy, r, fill) =>
  `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}"/>`;
const stroke = (d, color, width) =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;

const CROWN = 'M63 92 C58 52 80 36 101 36 C124 36 142 52 137 92';

/** Each style draws what is behind the head and what is in front of it. */
const HAIR_STYLES = {
  short: color => ({
    front: path(
      `${CROWN} C133 84 132 74 126 66 C110 70 88 69 76 64 C69 72 67 82 63 92Z`,
      color
    ),
  }),
  sidePart: color => ({
    front: path(
      `${CROWN} C134 82 131 73 124 68 C108 68 92 62 84 53 C81 66 69 72 63 92Z`,
      color
    ),
  }),
  quiff: color => ({
    front: path(
      'M64 92 C60 70 62 56 72 50 C74 34 96 28 114 32 C134 34 142 54 136 92 C133 82 131 74 127 67 C112 60 92 60 75 68 C69 75 67 82 64 92Z',
      color
    ),
  }),
  cropped: color => ({
    front: path(
      'M65 86 C62 54 82 42 100 42 C119 42 138 54 135 86 C132 74 128 66 121 62 C107 58 92 58 79 62 C72 66 68 74 65 86Z',
      color
    ),
  }),
  receding: color => ({
    front:
      path('M64 98 C60 80 62 64 72 56 C72 68 70 82 68 98Z', color) +
      path('M136 98 C140 80 138 64 128 56 C128 68 130 82 132 98Z', color),
  }),
  wavesShort: color => ({
    back: [
      [68, 66, 15],
      [64, 84, 13],
      [66, 101, 11],
      [132, 66, 15],
      [136, 84, 13],
      [134, 101, 11],
    ]
      .map(([x, y, r]) => circle(x, y, r, color))
      .join(''),
    front: [
      [78, 54, 15],
      [94, 47, 15],
      [110, 47, 15],
      [124, 55, 14],
    ]
      .map(([x, y, r]) => circle(x, y, r, color))
      .join(''),
  }),
  curls: color => ({
    back: [
      [64, 74, 19],
      [58, 96, 18],
      [60, 118, 16],
      [136, 74, 19],
      [142, 96, 18],
      [140, 118, 16],
      [100, 50, 26],
    ]
      .map(([x, y, r]) => circle(x, y, r, color))
      .join(''),
    front: [
      [76, 58, 14],
      [91, 49, 15],
      [108, 48, 15],
      [124, 57, 14],
    ]
      .map(([x, y, r]) => circle(x, y, r, color))
      .join(''),
  }),
  round: color => ({
    back: circle(100, 76, 51, color),
    front: path(
      'M66 84 C68 60 84 54 100 54 C116 54 132 60 134 84 C140 60 126 40 100 40 C74 40 60 60 66 84Z',
      color
    ),
  }),
  bob: color => ({
    back: path(
      'M56 122 C50 62 66 34 100 34 C134 34 150 62 144 122 C134 128 124 126 118 120 L82 120 C76 126 66 128 56 122Z',
      color
    ),
    front: path(
      'M64 92 C62 56 80 44 100 44 C120 44 138 56 136 92 C134 84 132 78 129 73 C110 76 90 76 71 73 C68 78 66 84 64 92Z',
      color
    ),
  }),
  longSide: color => ({
    back: path(
      'M52 160 C58 130 50 100 56 74 C62 46 80 34 101 34 C124 34 140 48 144 76 C149 102 142 132 148 160 C130 168 70 168 52 160Z',
      color
    ),
    front: path(
      'M63 98 C58 58 78 40 101 40 C126 40 142 58 137 98 C132 82 118 72 88 54 C84 70 70 78 63 98Z',
      color
    ),
  }),
  longCenter: color => ({
    back: path(
      'M54 156 C50 120 50 92 57 70 C64 46 80 34 100 34 C120 34 136 46 143 70 C150 92 150 120 146 156 C130 164 70 164 54 156Z',
      color
    ),
    front: path(
      'M64 104 C58 62 76 42 100 42 C124 42 142 62 136 104 C133 84 118 68 100 52 C82 68 67 84 64 104Z',
      color
    ),
  }),
  bun: color => ({
    back: circle(100, 30, 17, color),
    front: path(`${CROWN} C132 78 120 64 100 60 C80 64 68 78 63 92Z`, color),
  }),
  ponytail: color => ({
    back: path(
      'M126 50 C156 48 164 78 156 104 C152 120 156 130 160 136 C142 138 132 122 136 100 C139 84 136 70 126 62Z',
      color
    ),
    front: path(`${CROWN} C134 78 122 68 92 58 C84 70 70 76 63 92Z`, color),
  }),
  pixie: color => ({
    front: path(
      'M62 104 C56 58 74 36 102 36 C130 36 144 60 138 102 C134 94 133 86 131 78 C114 78 96 72 88 62 C86 76 72 80 68 84 C67 92 65 98 62 104Z',
      color
    ),
  }),
  pigtails: color => ({
    back:
      path('M62 74 C38 72 30 96 36 122 C48 124 60 108 64 92Z', color) +
      path('M138 74 C162 72 170 96 164 122 C152 124 140 108 136 92Z', color),
    front: path(
      'M64 94 C60 56 78 42 100 42 C122 42 140 56 136 94 C134 84 131 78 128 74 C112 78 88 78 72 74 C69 78 66 84 64 94Z',
      color
    ),
  }),
  tousled: color => ({
    front: path(
      'M63 94 C57 70 60 58 68 52 C68 44 78 38 86 40 C94 32 108 32 114 38 C124 36 134 44 134 54 C142 62 142 76 137 94 C134 84 131 78 127 74 L116 68 L108 76 L98 67 L88 76 L78 69 C70 76 66 84 63 94Z',
      color
    ),
  }),
};

const NECKLINES = {
  crew: color => stroke('M79 153 C86 166 114 166 121 153', color, 5),
  collar: () =>
    path('M80 149 L100 168 L86 180 L72 155Z', '#f6f0e4') +
    path('M120 149 L100 168 L114 180 L128 155Z', '#f6f0e4'),
  vNeck: (_, skin) => path('M81 148 L100 176 L119 148Z', skin),
  turtleneck: color =>
    `<rect x="81" y="138" width="38" height="22" rx="7" fill="${color}"/>`,
};

const EXTRAS = {
  glasses: () =>
    [85, 115]
      .map(
        x =>
          `<circle cx="${x}" cy="94" r="11" fill="#ffffff" fill-opacity="0.25" stroke="${INK}" stroke-width="3"/>`
      )
      .join('') + stroke('M96 93 C98 91 102 91 104 93', INK, 3),
  beard: ({ hair }) =>
    path(
      'M66 96 C67 128 80 143 100 143 C120 143 133 128 134 96 C130 108 124 112 116 111 C106 107 94 107 84 111 C76 112 70 108 66 96Z',
      hair
    ),
  moustache: ({ hair }) =>
    path(
      'M83 116 C88 106 96 107 100 110 C104 107 112 106 117 116 C110 117 104 116 100 114 C96 116 90 117 83 116Z',
      hair
    ),
  earrings: () =>
    circle(65, 110, 3.6, '#e9c46a') + circle(135, 110, 3.6, '#e9c46a'),
  freckles: () =>
    [
      [79, 105],
      [85, 108],
      [115, 108],
      [121, 105],
    ]
      .map(([x, y]) => circle(x, y, 1.5, '#b9805c'))
      .join(''),
};

function drawAvatar({
  backdrop,
  skin,
  hair,
  style,
  top,
  trim,
  neckline,
  extras = [],
  isChild,
}) {
  const skinColor = SKIN[skin];
  const hairColor = HAIR[hair];
  const { back = '', front = '' } = HAIR_STYLES[style](hairColor);
  const has = extra => extras.includes(extra);
  const extra = name => (has(name) ? EXTRAS[name]({ hair: hairColor }) : '');
  const brow = skin === 'deep' || hair === 'black' ? INK : HAIR.dark;
  const mouth = has('beard')
    ? stroke('M91 121 C95 126 105 126 109 121', '#f3dccb', 3.4)
    : stroke(
        'M89 118 C94 125 106 125 111 118',
        skin === 'deep' ? '#e3a995' : skin === 'brown' ? '#5a2a22' : '#7d3f34',
        3.4
      );
  // A child is the same drawing with a smaller body and a lower, rounder head.
  const head = isChild ? 'translate(4 14) scale(0.96)' : 'translate(0 4)';
  const body = isChild ? 'translate(17 38) scale(0.83)' : 'translate(0 4)';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="${SIZE}" height="${SIZE}">
    <rect width="200" height="200" fill="${BACKDROP[backdrop]}"/>
    <g transform="translate(-12 -15) scale(1.12)">
    <g transform="${head}">${back}</g>
    <g transform="${body}">
      ${path('M20 230 C20 176 48 158 80 152 L120 152 C152 158 180 176 180 230Z', top)}
      ${path('M85 120 L115 120 L116 151 C110 163 90 163 84 151Z', skinColor)}
      ${path('M85 128 C92 142 108 142 115 128 L115.5 138 C108 150 92 150 84.5 138Z', 'rgb(43 39 35 / 0.12)')}
      ${NECKLINES[neckline](trim ?? top, skinColor)}
    </g>
    <g transform="${head}">
      ${circle(65, 98, 7.5, skinColor)}${circle(135, 98, 7.5, skinColor)}
      ${path('M66 84 C66 56 80 46 100 46 C120 46 134 56 134 84 C134 118 122 138 100 138 C78 138 66 118 66 84Z', skinColor)}
      ${extra('beard')}
      ${front}
      ${stroke('M78 83 C82 80 88 80 91 82', brow, 3)}${stroke('M109 82 C112 80 118 80 122 83', brow, 3)}
      ${circle(85, 94, 3.6, INK)}${circle(115, 94, 3.6, INK)}
      ${stroke('M100 97 C98 103 97 106 101 107', 'rgb(43 39 35 / 0.35)', 2.6)}
      ${extra('freckles')}${extra('moustache')}${mouth}${extra('glasses')}${extra('earrings')}
    </g>
    </g>
  </svg>`;
}

const AVATARS = {
  clara: {
    backdrop: 'sage',
    skin: 'light',
    hair: 'auburn',
    style: 'longSide',
    top: '#47665a',
    neckline: 'vNeck',
    extras: ['freckles'],
  },
  arthur: {
    backdrop: 'sand',
    skin: 'light',
    hair: 'silver',
    style: 'receding',
    top: '#6f6a5e',
    neckline: 'collar',
    extras: ['moustache', 'glasses'],
  },
  edith: {
    backdrop: 'lilac',
    skin: 'porcelain',
    hair: 'silver',
    style: 'wavesShort',
    top: '#8b6b7b',
    neckline: 'crew',
    trim: '#f1e6da',
    extras: ['earrings'],
  },
  harold: {
    backdrop: 'mist',
    skin: 'warm',
    hair: 'grey',
    style: 'sidePart',
    top: '#4f6477',
    neckline: 'collar',
    extras: ['beard'],
  },
  margaret: {
    backdrop: 'rose',
    skin: 'light',
    hair: 'grey',
    style: 'bun',
    top: '#a35f4c',
    neckline: 'crew',
    trim: '#c98a74',
    extras: ['glasses'],
  },
  peter: {
    backdrop: 'moss',
    skin: 'light',
    hair: 'grey',
    style: 'short',
    top: '#3f5470',
    neckline: 'collar',
    extras: ['glasses'],
  },
  susan: {
    backdrop: 'straw',
    skin: 'light',
    hair: 'auburn',
    style: 'bob',
    top: '#5b7a74',
    neckline: 'vNeck',
    extras: ['earrings'],
  },
  diane: {
    backdrop: 'mist',
    skin: 'warm',
    hair: 'blond',
    style: 'longCenter',
    top: '#9c5b52',
    neckline: 'crew',
    trim: '#7f463f',
  },
  hannah: {
    backdrop: 'clay',
    skin: 'light',
    hair: 'brown',
    style: 'ponytail',
    top: '#efe3cd',
    trim: '#cdbb9b',
    neckline: 'crew',
    extras: ['freckles'],
  },
  oliver: {
    backdrop: 'sage',
    skin: 'warm',
    hair: 'blond',
    style: 'tousled',
    top: '#b5703f',
    neckline: 'crew',
    trim: '#8f5630',
  },
  robert: {
    backdrop: 'sand',
    skin: 'warm',
    hair: 'dark',
    style: 'receding',
    top: '#586b4e',
    neckline: 'turtleneck',
    extras: ['beard'],
  },
  daniel: {
    backdrop: 'straw',
    skin: 'brown',
    hair: 'black',
    style: 'cropped',
    top: '#36566b',
    neckline: 'crew',
    trim: '#29434f',
    extras: ['beard'],
  },
  george: {
    backdrop: 'sage',
    skin: 'brown',
    hair: 'silver',
    style: 'cropped',
    top: '#7a4d42',
    neckline: 'collar',
    extras: ['moustache'],
  },
  helen: {
    backdrop: 'clay',
    skin: 'deep',
    hair: 'grey',
    style: 'round',
    top: '#e6d3a8',
    trim: '#c5ac75',
    neckline: 'crew',
    extras: ['earrings'],
  },
  lucy: {
    backdrop: 'rose',
    skin: 'brown',
    hair: 'black',
    style: 'curls',
    top: '#55786c',
    neckline: 'vNeck',
    extras: ['earrings'],
  },
  mia: {
    backdrop: 'mist',
    skin: 'tan',
    hair: 'dark',
    style: 'pigtails',
    top: '#d59b52',
    trim: '#b67d38',
    neckline: 'crew',
    isChild: true,
  },
  theo: {
    backdrop: 'straw',
    skin: 'tan',
    hair: 'black',
    style: 'round',
    top: '#6d8a92',
    trim: '#54707a',
    neckline: 'crew',
    isChild: true,
  },
  grace: {
    backdrop: 'lilac',
    skin: 'deep',
    hair: 'black',
    style: 'bun',
    top: '#c98b4b',
    neckline: 'vNeck',
    extras: ['earrings'],
  },
  james: {
    backdrop: 'moss',
    skin: 'porcelain',
    hair: 'auburn',
    style: 'quiff',
    top: '#4c4f63',
    neckline: 'crew',
    trim: '#363948',
    extras: ['beard'],
  },
  ella: {
    backdrop: 'sand',
    skin: 'porcelain',
    hair: 'black',
    style: 'bob',
    top: '#9a4f48',
    neckline: 'turtleneck',
    extras: ['glasses'],
  },
  julia: {
    backdrop: 'sage',
    skin: 'warm',
    hair: 'dark',
    style: 'pixie',
    top: '#7c6a8a',
    neckline: 'crew',
    trim: '#5f5069',
  },
  ben: {
    backdrop: 'clay',
    skin: 'tan',
    hair: 'dark',
    style: 'wavesShort',
    top: '#f0e6d2',
    trim: '#cbbd9f',
    neckline: 'crew',
    extras: ['moustache'],
  },
  laura: {
    backdrop: 'rose',
    skin: 'porcelain',
    hair: 'blond',
    style: 'ponytail',
    top: '#48596f',
    neckline: 'collar',
    extras: ['glasses'],
  },
  kate: {
    backdrop: 'mist',
    skin: 'tan',
    hair: 'black',
    style: 'longCenter',
    top: '#7a8a5f',
    neckline: 'vNeck',
  },
};

const browser = await chromium.launch();
const page = await browser.newPage();
for (const [name, description] of Object.entries(AVATARS)) {
  const dataUrl = await page.evaluate(
    async ([svg, size]) => {
      const image = new Image();
      image.src = `data:image/svg+xml,${encodeURIComponent(svg)}`;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      canvas
        .getContext('2d', { alpha: false })
        .drawImage(image, 0, 0, size, size);
      return canvas.toDataURL('image/webp', 0.9);
    },
    [drawAvatar(description), SIZE]
  );
  const file = new URL(`./${name}.webp`, import.meta.url);
  await writeFile(file, Buffer.from(dataUrl.split(',')[1], 'base64'));
}
await browser.close();
