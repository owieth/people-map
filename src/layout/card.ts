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
import { keepsWordsWhole, splitGraphemes, wrapText } from './wrap-text';

const MAX_DETAIL_LINES = 2;
/** A name of more lines first gets a smaller size or a wider card. */
const COMFORTABLE_NAME_LINES = 3;
const NAME_SIZES = [1, 0.92, 0.85];
/** Less than the centre card, which stays the largest on the map. */
const CARD_WIDTHS = [1, 1.12, 1.25];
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
    const fit = { style, maxWidth: textWidth(width, scale), measurer };
    const lines = wrapText(name, { ...fit, maxLines });
    return {
      cardWidth: width,
      style,
      lines,
      isComfortable:
        lines.length <= COMFORTABLE_NAME_LINES && keepsWordsWhole(name, fit),
    };
  };
  if (maxNameLines !== undefined) {
    return attempt(cardWidth, nameSize, maxNameLines);
  }
  const sizes = NAME_SIZES.map(factor => nameSize * factor).filter(
    size => size === nameSize || size >= MIN_NAME_SIZE
  );
  const widths = CARD_WIDTHS.map(factor => cardWidth * factor);
  for (const width of widths) {
    for (const size of sizes) {
      const option = attempt(width, size, Infinity);
      if (option.isComfortable) return option;
    }
  }
  return attempt(Math.max(...widths), Math.min(...sizes), Infinity);
}

function textWidth(cardWidth: number, { cardPadding }: Scale): number {
  return cardWidth - 1.5 * cardPadding;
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
  const initialsStyle: TextStyle = {
    family: 'sans',
    weight: 600,
    size: portraitRadius * 0.7,
  };

  let y = cy + portraitRadius + cardPadding * 0.7;
  const lines = getTexts(content).flatMap(([role, text]): TextLine[] => {
    const style = role === 'name' ? nameStyle : textStyle;
    const wrapped =
      role === 'name'
        ? nameLines
        : wrapText(text, {
            style,
            maxWidth: textWidth(cardWidth, scale),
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
    isDeceased: person.deceased ?? false,
    portrait: {
      cx,
      cy,
      radius: portraitRadius,
      ...(person.photoId ? { photoId: person.photoId } : {}),
      initials: {
        role: 'initials',
        text: getInitials(person.name),
        x: cx,
        baseline: cy + initialsStyle.size * 0.34,
        anchor: 'middle',
        style: initialsStyle,
      },
    },
    lines,
  };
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
