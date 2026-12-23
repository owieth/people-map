import { describe, expect, it } from 'vitest';
import { textMeasurer } from './text-measurer';
import { wrapText } from './wrap-text';

const style = { family: 'sans', weight: 400, size: 10 } as const;

function wrap(text: string, maxWidth: number, maxLines = 2) {
  const lines = wrapText(text, {
    style,
    maxWidth,
    maxLines,
    measurer: textMeasurer,
  });
  for (const line of lines) {
    expect(textMeasurer.width(line, style)).toBeLessThanOrEqual(maxWidth);
  }
  return lines;
}

describe('wrapText', () => {
  it('keeps short text on one line', () => {
    expect(wrap('Teacher', 100)).toEqual(['Teacher']);
    expect(wrap('  Two   words ', 100)).toEqual(['Two words']);
  });

  it('breaks after spaces, hyphens and slashes', () => {
    expect(wrap('Maternal grandmother', 60)).toEqual([
      'Maternal',
      'grandmother',
    ]);
    expect(wrap('Winterbourne-Fairweather', 70)).toEqual([
      'Winterbourne-',
      'Fairweather',
    ]);
    expect(wrap('Researcher/Lecturer', 60)).toEqual([
      'Researcher/',
      'Lecturer',
    ]);
  });

  it('breaks a word that is too long for a line', () => {
    const lines = wrap('Abcdefghijklmnopqrstuvwxyz', 60, 9);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.join('')).toBe('Abcdefghijklmnopqrstuvwxyz');
  });

  it('shortens what is left in the last line', () => {
    const lines = wrap('One two three four five six seven eight nine', 50);
    expect(lines).toHaveLength(2);
    expect(lines[1]).toMatch(/\S…$/);
  });

  it('never splits an accent or a combined emoji from its character', () => {
    const family = '👩‍👩‍👧';
    for (const line of wrap(family.repeat(6), 65, 9)) {
      expect(line.replaceAll(family, '')).toBe('');
    }
    for (const line of wrap('e\u0301'.repeat(30), 30, 9)) {
      expect(line.startsWith('e')).toBe(true);
    }
  });
});
