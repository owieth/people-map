import { type Birthday, isRealBirthday } from '@/model';

/** The three fields as typed. */
export interface BirthdayDraft {
  readonly day: string;
  /** 1 to 12, or empty. */
  readonly month: string;
  readonly year: string;
}

export type BirthdayResult =
  | { readonly ok: true; readonly birthday: Birthday | undefined }
  | { readonly ok: false; readonly problem: string };

export function toDraft(birthday: Birthday | undefined): BirthdayDraft {
  return {
    day: birthday ? String(birthday.day) : '',
    month: birthday ? String(birthday.month) : '',
    year: birthday?.year === undefined ? '' : String(birthday.year),
  };
}

export function readDraft(draft: BirthdayDraft): BirthdayResult {
  const day = draft.day.trim();
  const year = draft.year.trim();
  if (!day && !draft.month && !year) return { ok: true, birthday: undefined };
  if (!day || !draft.month) {
    return {
      ok: false,
      problem: 'A birthday needs a day and a month. The year is optional.',
    };
  }
  if (year && !/^\d{4}$/.test(year))
    return { ok: false, problem: 'Write the year with four digits.' };
  const birthday = {
    day: /^\d+$/.test(day) ? Number(day) : NaN,
    month: Number(draft.month),
    ...(year && { year: Number(year) }),
  };
  return isRealBirthday(birthday)
    ? { ok: true, birthday }
    : { ok: false, problem: 'This date does not exist.' };
}
