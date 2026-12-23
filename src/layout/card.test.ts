import { describe, expect, it } from 'vitest';
import { DETAIL_KEYS, type DetailKey, type Person } from '@/model';
import { createCard, getInitials } from './card';
import { MIN_NAME_SIZE } from './page-size';
import { createScale } from './scale';
import { textMeasurer } from './text-measurer';
import type { CardLayout } from './types';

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

function getNameLines({ lines }: CardLayout) {
  return lines.filter(({ role }) => role === 'name');
}

function draw(
  visibleDetails: readonly DetailKey[],
  changes?: Partial<Person>,
  maxNameLines?: number
) {
  return createCard(
    {
      person: { ...person, ...changes },
      relationship: 'Aunt',
      isCenter: false,
      otherGroups: ['Choir', 'Work'],
      visibleDetails: new Set(visibleDetails),
    },
    { scale: createScale(10), measurer: textMeasurer, maxNameLines }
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

  it.each([
    ['Christopher Montgomery-Jones', ['Christopher', 'Montgomery-', 'Jones']],
    ['Maria del Carmen Hernández', ['Maria del', 'Carmen', 'Hernández']],
    [
      'Alexandra Papadopoulou-Richardson',
      ['Alexandra', 'Papadopoulou-', 'Richardson'],
    ],
  ])('shows %s in full, broken only between words', (name, lines) => {
    expect(getNameLines(draw([], { name })).map(({ text }) => text)).toEqual(
      lines
    );
  });

  it('makes a long word smaller, then the card wider, before breaking it', () => {
    const normal = draw([]);
    const smaller = draw([], { name: 'Winterbournewick' });
    expect(getNameLines(smaller)).toHaveLength(1);
    expect(getNameLines(smaller)[0]?.style.size).toBeLessThan(10);
    expect(smaller.rect.width).toBe(normal.rect.width);

    const wider = draw([], { name: 'Winterbournehampton' });
    expect(getNameLines(wider)).toHaveLength(1);
    expect(wider.rect.width).toBeGreaterThan(normal.rect.width);

    const name = 'Winterbournehamptonshire'.repeat(3);
    const broken = getNameLines(draw([], { name }));
    expect(broken.map(({ text }) => text).join('')).toBe(name);
  });

  it('never makes a name smaller than the limit', () => {
    const card = createCard(
      {
        person: { ...person, name: 'Winterbournehamptonshire' },
        isCenter: false,
        otherGroups: [],
        visibleDetails: new Set(),
      },
      { scale: createScale(MIN_NAME_SIZE), measurer: textMeasurer }
    );
    for (const { style } of getNameLines(card)) {
      expect(style.size).toBe(MIN_NAME_SIZE);
    }
  });

  it('cuts a name only when asked to, and keeps it for screen readers', () => {
    const name = 'Christopher Montgomery-Jones';
    const card = draw([], { name }, 2);
    expect(card.name).toBe(name);
    expect(getNameLines(card)).toHaveLength(2);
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
