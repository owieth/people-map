import { describe, expect, it } from 'vitest';
import { DETAIL_KEYS, type DetailKey, type Person } from '@/model';
import { createCard, getInitials } from './card';
import { createScale } from './scale';
import { textMeasurer } from './text-measurer';

const person: Person = {
  id: 'p',
  name: 'Margaret Hale',
  order: 0,
  nickname: 'Peggy',
  job: 'Teacher',
  workplace: 'Hill School',
  location: 'Bath',
  birthday: { month: 2, day: 29 },
  photoId: 'photo',
  deceased: true,
};

function draw(visibleDetails: readonly DetailKey[], changes?: Partial<Person>) {
  return createCard(
    {
      person: { ...person, ...changes },
      relationship: 'Aunt',
      isCenter: false,
      otherGroups: ['Choir', 'Work'],
      visibleDetails: new Set(visibleDetails),
    },
    { scale: createScale(10), measurer: textMeasurer }
  );
}

describe('createCard', () => {
  it('lists name, relationship and the visible details from top to bottom', () => {
    const card = draw(DETAIL_KEYS);
    expect(card.lines.map(({ role, text }) => `${role}: ${text}`)).toEqual([
      'name: Margaret Hale',
      'nickname: “Peggy”',
      'relationship: Aunt',
      'job: Teacher',
      'workplace: Hill School',
      'location: Bath',
      'birthday: 29 February',
      'groups: Also in Choir, Work',
    ]);
    const baselines = card.lines.map(({ baseline }) => baseline);
    expect(baselines).toEqual(baselines.toSorted((a, b) => a - b));
    expect(card).toMatchObject({
      isDeceased: true,
      portrait: { photoId: 'photo' },
    });
  });

  it('leaves out hidden and empty details', () => {
    expect(draw([]).lines).toHaveLength(2);
    expect(draw(['job'], { job: ' ' }).lines).toHaveLength(2);
    expect(draw([]).rect.height).toBeLessThan(draw(['job']).rect.height);
  });

  it('keeps the full name when the line is shortened', () => {
    const name = 'Wolfeschlegelsteinhausenbergerdorff '.repeat(5).trim();
    const card = draw([], { name });
    expect(card.name).toBe(name);
    expect(card.lines.filter(({ role }) => role === 'name')).toHaveLength(2);
    expect(card.lines[1]?.text).toMatch(/…$/);
  });

  it.each([
    ['Margaret Hale', 'MH'],
    ['Joan van der Berg', 'JB'],
    ['Cher', 'C'],
    ['élodie (Lo) “Bee”', 'ÉB'],
    ['李小龙', '李'],
    ['?!', '?'],
  ])('takes the initials of %s', (name, initials) => {
    expect(getInitials(name)).toBe(initials);
  });
});
