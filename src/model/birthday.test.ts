import { describe, expect, it } from 'vitest';
import { isRealBirthday } from '.';

describe('isRealBirthday', () => {
  it.each([
    { month: 2, day: 29 },
    { year: 2024, month: 2, day: 29 },
    { year: 2000, month: 2, day: 29 },
    { year: 1950, month: 12, day: 31 },
    { month: 1, day: 1 },
  ])('accepts $year-$month-$day', birthday => {
    expect(isRealBirthday(birthday)).toBe(true);
  });

  it.each([
    { year: 2023, month: 2, day: 29 },
    { year: 1900, month: 2, day: 29 },
    { month: 2, day: 30 },
    { month: 4, day: 31 },
    { month: 13, day: 1 },
    { month: 0, day: 1 },
    { month: 1, day: 0 },
    { month: 1, day: 1.5 },
    { year: 0, month: 1, day: 1 },
    { year: 10_000, month: 1, day: 1 },
  ])('rejects $year-$month-$day', birthday => {
    expect(isRealBirthday(birthday)).toBe(false);
  });
});
