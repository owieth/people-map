import type { TextMeasurer, TextStyle } from './types';

const ELLIPSIS = '…';
const GRAPHEME = /\p{RI}{2}|[^](?:\p{M}|\p{Emoji_Modifier}|\u200d[^])*/gu;

/** Characters as people see them, without needing the browser's language data. */
export function splitGraphemes(text: string): readonly string[] {
  return text.match(GRAPHEME) ?? [];
}

/** Breaks after spaces, hyphens and slashes. The parts keep their spaces. */
function splitWords(text: string): readonly string[] {
  return text.match(/[^\s/-]*[/-]+|[^\s/-]+\s*|\s+/g) ?? [];
}

interface Fit {
  readonly style: TextStyle;
  readonly maxWidth: number;
  readonly measurer: TextMeasurer;
}

function fits(text: string, { style, maxWidth, measurer }: Fit): boolean {
  return measurer.width(text.trimEnd(), style) <= maxWidth;
}

/** The longest start of a word that fits, but at least one character. */
function splitLongWord(word: string, fit: Fit): readonly [string, string] {
  const graphemes = splitGraphemes(word);
  let length = 1;
  while (
    length < graphemes.length &&
    fits(graphemes.slice(0, length + 1).join(''), fit)
  ) {
    length += 1;
  }
  return [
    graphemes.slice(0, length).join(''),
    graphemes.slice(length).join(''),
  ];
}

/** The room a text needs so that no word has to be broken. */
export function measureLongestWord(
  text: string,
  { style, measurer }: Pick<Fit, 'style' | 'measurer'>
): number {
  return Math.max(
    0,
    ...splitWords(text).map(word => measurer.width(word.trimEnd(), style))
  );
}

function shorten(text: string, fit: Fit): string {
  const graphemes = [...splitGraphemes(text)];
  while (
    graphemes.length > 0 &&
    !fits(graphemes.join('').trimEnd() + ELLIPSIS, fit)
  ) {
    graphemes.pop();
  }
  return graphemes.join('').trimEnd() + ELLIPSIS;
}

/** Wraps text to the width. What does not fit in the last line ends with "…". */
export function wrapText(
  text: string,
  options: Fit & { readonly maxLines: number }
): readonly string[] {
  const lines: string[] = [];
  const words = [...splitWords(text.trim().replace(/\s+/g, ' '))].reverse();
  let line = '';
  for (let word = words.pop(); word !== undefined; word = words.pop()) {
    if (fits(line + word, options)) {
      line += word;
      continue;
    }
    if (lines.length === options.maxLines - 1) {
      const rest = line + word + words.reverse().join('');
      return [...lines, shorten(rest, options)];
    }
    if (line) {
      lines.push(line.trimEnd());
      line = '';
      words.push(word);
    } else {
      const [start, rest] = splitLongWord(word, options);
      lines.push(start);
      if (rest) words.push(rest);
    }
  }
  return line ? [...lines, line.trimEnd()] : lines;
}
