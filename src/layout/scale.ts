/** Every length of the drawing at one name size, so the whole map scales together. */
export interface Scale {
  readonly nameSize: number;
  readonly textSize: number;
  readonly cardWidth: number;
  readonly cardPadding: number;
  readonly portraitRadius: number;
  /** Between two cards in a row. */
  readonly cardGap: number;
  /** Between two branches of the tree, and between the tree and the clusters. */
  readonly blockGap: number;
  /** Between a row of cards and the nearest horizontal line. */
  readonly lineClearance: number;
  /** Between two parallel lines. */
  readonly lineSpacing: number;
}

/** How much larger the centre person's card is drawn. */
export const CENTER_FACTOR = 1.3;

const MIN_TEXT_SIZE = 6;

export function createScale(nameSize: number): Scale {
  return {
    nameSize,
    textSize: Math.max(MIN_TEXT_SIZE, nameSize * 0.8),
    cardWidth: nameSize * 8.4 + 8,
    cardPadding: nameSize * 0.55,
    portraitRadius: nameSize * 1.8,
    cardGap: nameSize * 1.3,
    blockGap: nameSize * 2.2,
    lineClearance: nameSize * 0.85,
    lineSpacing: nameSize * 0.65,
  };
}

/** The scale for the centre person's card. */
export function enlargeCard(scale: Scale): Scale {
  return {
    ...scale,
    nameSize: scale.nameSize * CENTER_FACTOR,
    textSize: scale.textSize * 1.1,
    cardWidth: scale.cardWidth * CENTER_FACTOR,
    cardPadding: scale.cardPadding * CENTER_FACTOR,
    portraitRadius: scale.portraitRadius * 1.45,
  };
}
