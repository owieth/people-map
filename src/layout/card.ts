import type { Birthday, DetailKey, Person } from '@/model';
import { moveRect } from './geometry';
import { MIN_NAME_SIZE } from './page-size';
import type { Scale } from './scale';
import type {
  CardLayout,
  Point,
  TextLine,
  TextMeasurer,
  TextRole,
  TextStyle,
} from './types';
import { measureLongestWord, splitGraphemes, wrapText } from './wrap-text';

const MAX_DETAIL_LINES = 2;
/** A name of more lines first gets a smaller size or a wider card. */
const COMFORTABLE_NAME_LINES = 3;
/** How much smaller than the other names a long one may be. */
const SMALLEST_NAME = 0.85;
const ROUNDING = 0.001;
/** Less than the centre card, which stays the largest on the map. */
const MAX_CARD_WIDTH = 1.25;
const LINE_HEIGHT = 1.2;

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export interface CardContent {
  readonly person: Person;
  readonly relationship?: string;
  readonly isCenter: boolean;
  /** Groups the position on the map does not show. */
  readonly otherGroups: readonly string[];
  readonly visibleDetails: ReadonlySet<DetailKey>;
}

interface CardOptions {
  readonly scale: Scale;
  readonly measurer: TextMeasurer;
  /** Cuts names after this many lines. Without it, every name is in full. */
  readonly maxNameLines?: number;
}

function formatBirthday({ day, month, year }: Birthday): string {
  const date = `${day} ${MONTHS[month - 1] ?? ''}`;
  return year === undefined ? date : `${date} ${year}`;
}

/** The first letters of the first and the last word. */
export function getInitials(name: string): string {
  const words = name.split(/\s+/).filter(word => /[\p{L}\p{N}]/u.test(word));
  const letters = words.map(
    word => splitGraphemes(word.replace(/^[^\p{L}\p{N}]+/u, ''))[0] ?? ''
  );
  const initials =
    letters.length > 1
      ? `${letters[0] ?? ''}${letters.at(-1) ?? ''}`
      : (letters[0] ?? splitGraphemes(name.trim())[0] ?? '');
  return initials.toUpperCase();
}

/** The text of a detail, or nothing when the person does not have it. */
export function getDetail(
  { person, otherGroups }: Pick<CardContent, 'person' | 'otherGroups'>,
  key: DetailKey
): string | undefined {
  switch (key) {
    case 'nickname':
      return person.nickname?.trim()
        ? `“${person.nickname.trim()}”`
        : undefined;
    case 'birthday':
      return person.birthday && formatBirthday(person.birthday);
    case 'groups':
      return otherGroups.length > 0
        ? `Also in ${otherGroups.join(', ')}`
        : undefined;
    default:
      return person[key]?.trim() || undefined;
  }
}

function getTexts(
  content: CardContent
): readonly (readonly [TextRole, string])[] {
  const detail = (key: DetailKey): readonly [TextRole, string][] => {
    const text = content.visibleDetails.has(key) && getDetail(content, key);
    return text ? [[key, text]] : [];
  };
  return [
    ['name', content.person.name],
    ...detail('nickname'),
    ...(content.relationship?.trim()
      ? [['relationship', content.relationship] as const]
      : []),
    ...detail('job'),
    ...detail('workplace'),
    ...detail('location'),
    ...detail('birthday'),
    ...detail('groups'),
  ];
}

interface NameLayout {
  readonly cardWidth: number;
  readonly style: TextStyle;
  readonly lines: readonly string[];
}

/**
 * Prefers more lines, then a slightly smaller name, then a wider card. Breaks
 * inside a word only when the widest card is still too narrow for it.
 */
function layoutName(
  name: string,
  { scale, measurer, maxNameLines }: CardOptions
): NameLayout {
  const { cardWidth, nameSize } = scale;
  const attempt = (width: number, size: number, maxLines: number) => {
    const style: TextStyle = { family: 'serif', weight: 600, size };
    const maxWidth = width - textMargin(scale);
    const lines = wrapText(name, { style, maxWidth, maxLines, measurer });
    const longestWord = measureLongestWord(name, { style, measurer });
    return {
      cardWidth: width,
      style,
      lines,
      longestWord,
      isComfortable:
        lines.length <= COMFORTABLE_NAME_LINES && longestWord <= maxWidth,
    };
  };
  if (maxNameLines !== undefined) {
    return attempt(cardWidth, nameSize, maxNameLines);
  }
  const smallest = Math.min(
    nameSize,
    Math.max(MIN_NAME_SIZE, nameSize * SMALLEST_NAME)
  );
  const sizes = [nameSize, (nameSize + smallest) / 2, smallest];
  for (const size of sizes) {
    const option = attempt(cardWidth, size, Infinity);
    if (option.isComfortable) return option;
  }
  const widest = cardWidth * MAX_CARD_WIDTH;
  const { longestWord } = attempt(widest, smallest, Infinity);
  const wideEnough = Math.max(
    cardWidth,
    Math.min(widest, longestWord + textMargin(scale) + ROUNDING)
  );
  const option = attempt(wideEnough, smallest, Infinity);
  return option.isComfortable ? option : attempt(widest, smallest, Infinity);
}

/** The space beside the text of a card, on both sides together. */
function textMargin({ cardPadding }: Scale): number {
  return 1.5 * cardPadding;
}

/** A card at the origin, as large as its text needs. */
export function createCard(
  content: CardContent,
  options: CardOptions
): CardLayout {
  const { scale, measurer } = options;
  const { person, relationship, isCenter } = content;
  const { cardPadding, portraitRadius } = scale;
  const {
    cardWidth,
    style: nameStyle,
    lines: nameLines,
  } = layoutName(person.name, options);
  const cx = cardWidth / 2;
  const cy = cardPadding + portraitRadius;
  const textStyle: TextStyle = {
    family: 'sans',
    weight: 400,
    size: scale.textSize,
  };
  const isDeceased = person.deceased ?? false;
  const initialsStyle: TextStyle = {
    family: 'sans',
    weight: 600,
    size: portraitRadius * (isDeceased ? 0.6 : 0.7),
  };
  // Away from the mourning band in the lower right corner.
  const initialsShift = isDeceased ? -portraitRadius * 0.08 : 0;

  let y = cy + portraitRadius + cardPadding * 0.7;
  const lines = getTexts(content).flatMap(([role, text]): TextLine[] => {
    const style = role === 'name' ? nameStyle : textStyle;
    const wrapped =
      role === 'name'
        ? nameLines
        : wrapText(text, {
            style,
            maxWidth: cardWidth - textMargin(scale),
            maxLines: MAX_DETAIL_LINES,
            measurer,
          });
    return wrapped.map(part => {
      const lineHeight = style.size * LINE_HEIGHT;
      const height = measurer.ascent(style) + measurer.descent(style);
      const baseline = y + (lineHeight - height) / 2 + measurer.ascent(style);
      y += lineHeight;
      return { role, text: part, x: cx, baseline, anchor: 'middle', style };
    });
  });

  return {
    personId: person.id,
    name: person.name,
    ...(relationship ? { relationship } : {}),
    rect: { x: 0, y: 0, width: cardWidth, height: y + cardPadding * 0.8 },
    isCenter,
    isDeceased,
    portrait: {
      cx,
      cy,
      radius: portraitRadius,
      ...(person.photoId ? { photoId: person.photoId } : {}),
      initials: {
        role: 'initials',
        text: getInitials(person.name),
        x: cx + initialsShift,
        baseline: cy + initialsStyle.size * 0.34 + initialsShift,
        anchor: 'middle',
        style: initialsStyle,
      },
    },
    lines,
  };
}

export function showsFullName({ name, lines }: CardLayout): boolean {
  const shown = lines
    .filter(({ role }) => role === 'name')
    .map(({ text }) => text)
    .join('');
  return shown.replace(/\s/g, '') === name.replace(/\s/g, '');
}

function moveLine(line: TextLine, by: Point): TextLine {
  return { ...line, x: line.x + by.x, baseline: line.baseline + by.y };
}

export function moveCard(card: CardLayout, by: Point): CardLayout {
  const { portrait } = card;
  return {
    ...card,
    rect: moveRect(card.rect, by),
    portrait: {
      ...portrait,
      cx: portrait.cx + by.x,
      cy: portrait.cy + by.y,
      initials: moveLine(portrait.initials, by),
    },
    lines: card.lines.map(line => moveLine(line, by)),
  };
}

/** Cards of one row share a height, so their portraits line up. */
export function setCardHeight(card: CardLayout, height: number): CardLayout {
  return { ...card, rect: { ...card.rect, height } };
}
