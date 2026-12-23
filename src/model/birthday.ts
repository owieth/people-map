import type { Birthday } from './types';

const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/** Without a year, 29 February counts as a real date. */
export function isRealBirthday({ year, month, day }: Birthday): boolean {
  if (![month, day, year ?? 1].every(Number.isInteger)) return false;
  if (year !== undefined && (year < 1 || year > 9999)) return false;
  const lastDay = DAYS_IN_MONTH[month - 1];
  if (lastDay === undefined || day < 1 || day > lastDay) return false;
  const isLeapDay = month === 2 && day === 29;
  return !isLeapDay || year === undefined || isLeapYear(year);
}
