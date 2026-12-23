import { describe, expect, it } from 'vitest';
import {
  addGroup,
  addMembership,
  addPerson,
  type DetailKey,
  type MapDocument,
  ORIENTATIONS,
  type PageSettings,
  PAPERS,
} from '@/model';
import { buildMap } from '@/model/testing';
import { deriveRelationshipLabels } from '@/relationships';
import { FIXTURES } from '@/sample/fixtures';
import { layoutMap } from './layout-map';
import { fitsPage, MIN_NAME_SIZE } from './page-size';
import { createRandomMap, findProblems, findWrongLines } from './testing';
import { textMeasurer } from './text-measurer';

const PAGES = PAPERS.flatMap(paper =>
  ORIENTATIONS.map(orientation => ({ paper, orientation }))
);

function draw(document: MapDocument, page: Partial<PageSettings> = {}) {
  return layoutMap({
    document,
    labels: deriveRelationshipLabels(document),
    measurer: textMeasurer,
    page: { ...document.page, ...page },
  });
}

/** One person and a group of friends with every detail. */
function createFriends(count: number): MapDocument {
  const ids = Array.from({ length: count }, (_, index) => `friend-${index}`);
  return buildMap(
    map => addGroup(map, { id: 'friends', name: 'Friends', type: 'friends' }),
    map => addGroup(map, { id: 'choir', name: 'Choir', type: 'club' }),
    ...ids.flatMap(id => [
      (map: MapDocument) =>
        addPerson(map, {
          id,
          name: 'Margaret Hale',
          nickname: 'Peggy',
          job: 'Teacher',
          workplace: 'Hill School',
          location: 'Bath',
          birthday: { month: 3, day: 14 },
        }),
      (map: MapDocument) => addMembership(map, id, 'friends'),
      (map: MapDocument) => addMembership(map, id, 'choir'),
    ])
  );
}

const ALL_DETAILS: readonly DetailKey[] = [
  'nickname',
  'job',
  'workplace',
  'location',
  'birthday',
  'groups',
];
const A4 = {
  paper: 'a4',
  orientation: 'landscape',
  visibleDetails: ALL_DETAILS,
} as const;

describe.each(PAGES)('on $paper $orientation', { timeout: 30_000 }, page => {
  it.each(Object.entries(FIXTURES))('draws %s cleanly', (_, document) => {
    const layout = draw(document, page);
    expect(findProblems({ document }, layout)).toEqual([]);
    expect(findWrongLines(document, layout)).toEqual([]);
    expect(layout.page).toMatchObject(page);
  });

  it('draws random maps cleanly', () => {
    for (let seed = 1000; seed < 1020; seed += 1) {
      const document = createRandomMap(seed);
      const layout = draw(document, page);
      expect(findProblems({ document }, layout), `Seed ${seed}`).toEqual([]);
    }
  });
});

describe('sixty people', () => {
  it('fit on A3 landscape with readable names and every detail', () => {
    const layout = draw(FIXTURES.sixtyPeople);
    expect(layout.page).toMatchObject({
      paper: 'a3',
      orientation: 'landscape',
    });
    expect(layout.cards).toHaveLength(60);
    expect(fitsPage(layout)).toBe(true);
    expect(layout.smallestNameSize).toBeGreaterThanOrEqual(MIN_NAME_SIZE);
    expect(layout.warnings).toEqual([]);
  });

  it('are drawn fast enough to update while typing', () => {
    draw(FIXTURES.sixtyPeople);
    const times = Array.from({ length: 20 }, () => {
      const start = performance.now();
      draw(FIXTURES.sixtyPeople);
      return performance.now() - start;
    });
    // About 20 ms on a laptop. The fastest run says the most on a busy computer.
    expect(Math.min(...times)).toBeLessThan(150);
  });
});

describe('groups', () => {
  it('keeps relatives in the tree and everyone else in their primary group', () => {
    const { clusters, cards, connectors } = draw(FIXTURES.relativeColleague);
    expect(
      clusters.map(({ id, name, personIds }) => [id, name, personIds]).sort()
    ).toEqual([
      ['group:choir', 'Choir', ['colleague']],
      ['more-family', 'More family', ['uncle', 'cousin']],
    ]);
    const groupsOn = (id: string) =>
      cards
        .find(card => card.personId === id)
        ?.lines.filter(({ role }) => role === 'groups')
        .map(({ text }) => text)
        .join(' ');
    expect(groupsOn('colleague')).toBe('Also in Hale’s Bakery');
    expect(groupsOn('sister')).toBe('Also in Hale’s Bakery, Choir');
    expect(groupsOn('father')).toBe('');
    const outsiders = clusters.flatMap(({ personIds }) => personIds);
    expect(
      connectors.filter(({ linkIds }) =>
        linkIds.some(link => outsiders.some(id => link.includes(id)))
      )
    ).toEqual([]);
  });

  it('shows the whole name of a group with one person', () => {
    const document = buildMap(
      map =>
        addGroup(map, { id: 'g', name: 'University friends', type: 'friends' }),
      map => addPerson(map, { id: 'p', name: 'Joan Pike' }),
      map => addMembership(map, 'p', 'g')
    );
    expect(draw(document).clusters[0]?.title.text).toBe('University friends');
  });
});

describe('fitting', () => {
  it('uses larger names when there is room', () => {
    expect(draw(createFriends(3), A4)).toMatchObject({
      smallestNameSize: 14,
      warnings: [],
    });
  });

  it('shrinks names, then drops details in a fixed order, then warns', () => {
    const order = [
      'birthday',
      'groups',
      'location',
      'workplace',
      'job',
      'nickname',
    ];
    let previousSize = Infinity;
    const seen = new Set<string>();
    for (let count = 5; count <= 150; count += 5) {
      const layout = draw(createFriends(count), A4);
      expect(layout.smallestNameSize).toBeLessThanOrEqual(previousSize);
      expect(layout.smallestNameSize).toBeGreaterThanOrEqual(MIN_NAME_SIZE);
      previousSize = layout.smallestNameSize;

      const dropped = layout.warnings.flatMap(warning =>
        warning.code === 'details-dropped' ? warning.details : []
      );
      expect(dropped).toEqual(order.slice(0, dropped.length));
      if (layout.smallestNameSize > 9) expect(dropped).toEqual([]);
      const shown = new Set(
        layout.cards.flatMap(({ lines }) => lines.map(({ role }) => role))
      );
      for (const detail of dropped) expect(shown.has(detail)).toBe(false);

      seen.add(fitsPage(layout) ? `fits without ${dropped.length}` : 'too big');
    }
    expect(seen).toContain('fits without 0');
    expect(seen).toContain('too big');
    expect(seen.size).toBeGreaterThan(3);
  });

  it('says what can still help', () => {
    const suggestionsFor = (count: number, page: PageSettings) =>
      draw(createFriends(count), page).warnings.map(
        ({ code, suggestions }) => [code, suggestions] as const
      );
    expect(suggestionsFor(150, A4)).toEqual([
      ['does-not-fit', ['use-a3']],
      ['details-dropped', ['use-a3']],
    ]);
    expect(suggestionsFor(400, { ...A4, paper: 'a3' })).toEqual([
      ['does-not-fit', []],
      ['details-dropped', []],
    ]);
    const [[code, suggestions] = []] = suggestionsFor(32, A4);
    expect(code).toBe('details-dropped');
    expect(suggestions).toEqual(['use-a3', 'hide-details']);
  });

  it('suggests landscape first when that alone is enough', () => {
    const document = FIXTURES.sixtyPeople;
    const portrait = draw(document, {
      paper: 'a4',
      orientation: 'portrait',
      visibleDetails: [],
    });
    const landscape = draw(document, {
      paper: 'a4',
      orientation: 'landscape',
      visibleDetails: [],
    });
    expect(landscape.warnings).toEqual([]);
    expect(portrait.warnings).toEqual([
      { code: 'does-not-fit', suggestions: ['use-landscape', 'use-a3'] },
    ]);
  });

  it('never reports details nobody has or the user has hidden', () => {
    const people = Array.from({ length: 150 }, (_, index) => `p${index}`);
    const document = buildMap(
      ...people.map(
        id => (map: MapDocument) => addPerson(map, { id, name: 'Joan Pike' })
      )
    );
    expect(draw(document, A4).warnings.map(({ code }) => code)).toEqual([
      'does-not-fit',
    ]);
    expect(
      draw(createFriends(150), { ...A4, visibleDetails: ['job'] }).warnings
    ).toContainEqual({
      code: 'details-dropped',
      details: ['job'],
      suggestions: ['use-a3'],
    });
  });
});
