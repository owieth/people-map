import { describe, expect, it } from 'vitest';
import {
  addGroup,
  addMembership,
  addParentLink,
  addPartnerLink,
  addPerson,
  type DetailKey,
  type MapDocument,
  ORIENTATIONS,
  type PageSettings,
  type Paper,
  PAPERS,
} from '@/model';
import { buildMap } from '@/model/testing';
import { deriveRelationshipLabels } from '@/relationships';
import { FIXTURES } from '@/sample/fixtures';
import { showsFullName } from './card';
import { layoutMap } from './layout-map';
import { fitsPage, MIN_NAME_SIZE } from './page-size';
import { createScale } from './scale';
import {
  createLongRow,
  createRandomMap,
  createWideFamily,
  findLooseEnds,
  findProblems,
  findWrongLines,
} from './testing';
import { textMeasurer } from './text-measurer';
import type { LayoutResult, Rect } from './types';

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

function createCrowd(count: number, name: string): MapDocument {
  return buildMap(
    map => addGroup(map, { id: 'choir', name: 'Choir', type: 'club' }),
    ...Array.from({ length: count }, (_, index) => `p${index}`).flatMap(id => [
      (map: MapDocument) => addPerson(map, { id, name }),
      (map: MapDocument) => addMembership(map, id, 'choir'),
    ])
  );
}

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

describe.each(PAGES)(
  'wide families on $paper $orientation',
  { timeout: 30_000 },
  page => {
    it('keep every promise and never have names below 7 pt', () => {
      let largeCount = 0;
      for (let seed = 0; seed < 40; seed += 1) {
        const document = createWideFamily(seed);
        const layout = draw(document, page);
        const problems = [
          ...findProblems({ document }, layout),
          ...findWrongLines(document, layout),
          ...findLooseEnds(layout),
        ];
        expect(problems, `Seed ${seed}`).toEqual([]);
        if (!fitsPage(layout)) largeCount += 1;
      }
      // Before siblings could share a column, 34 did not fit on A4 portrait.
      const isTight = page.paper === 'a4' && page.orientation === 'portrait';
      expect(largeCount).toBeLessThanOrEqual(isTight ? 1 : 0);
    });
  }
);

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

/** A person with a small family and groups of the given sizes. */
function createGroups(
  sizes: readonly number[],
  page: Partial<PageSettings> = {}
): MapDocument {
  return buildMap(
    map => ({ ...map, page: { ...map.page, visibleDetails: [], ...page } }),
    ...sizes.flatMap((size, group) => [
      (map: MapDocument) =>
        addGroup(map, { id: `g${group}`, name: 'Choir', type: 'club' }),
      ...Array.from(
        { length: size },
        (_, index) => `g${group}-${index}`
      ).flatMap(id => [
        (map: MapDocument) => addPerson(map, { id, name: 'Joan Pike' }),
        (map: MapDocument) => addMembership(map, id, `g${group}`),
      ]),
    ])
  );
}

describe('arranging groups', () => {
  it('puts two equal groups on opposite sides of the centre person', () => {
    const { bounds, cards, clusters } = draw(createGroups([4, 4]));
    const center = cards.find(({ isCenter }) => isCenter)?.rect;
    const middle = (rect?: Rect) => (rect ? rect.x + rect.width / 2 : 0);
    const [left, right] = clusters
      .map(({ rect }) => middle(rect))
      .toSorted((a, b) => a - b);
    expect(left).toBeLessThan(middle(center));
    expect(right).toBeGreaterThan(middle(center));
    expect(middle(center)).toBeCloseTo(middle(bounds), 1);
  });

  it('fits six groups that only fit out of order', () => {
    const parent = (parentId: string, childId: string) => (map: MapDocument) =>
      addParentLink(map, {
        id: `${parentId}-${childId}`,
        parentId,
        childId,
        type: 'biological',
      });
    const couple = (first: string, second: string) => (map: MapDocument) =>
      addPartnerLink(map, {
        id: `${first}-${second}`,
        personIds: [first, second],
        type: 'married',
      });
    const relatives = [
      'spouse',
      'mother',
      'father',
      'sister',
      'brother',
      'kid',
    ];
    const steps = [
      ...relatives.map(
        id => (map: MapDocument) => addPerson(map, { id, name: 'Nell Hale' })
      ),
      couple('center', 'spouse'),
      couple('mother', 'father'),
      ...['center', 'sister', 'brother'].flatMap(child => [
        parent('mother', child),
        parent('father', child),
      ]),
      parent('center', 'kid'),
      parent('spouse', 'kid'),
    ];
    const document = steps.reduce(
      (map, step) => step(map),
      createGroups([5, 30, 8, 15, 3, 3])
    );
    const layout = draw(document, { paper: 'a4', orientation: 'landscape' });
    expect(fitsPage(layout)).toBe(true);
  });

  it('stays fast with one large and many small groups', () => {
    const document = createGroups([300, ...Array<number>(100).fill(1)]);
    const start = performance.now();
    draw(document, { paper: 'a4', orientation: 'portrait' });
    // About 0.3 s on a laptop; minutes when every size is tried everywhere.
    expect(performance.now() - start).toBeLessThan(10_000);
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

  it.each(PAGES)('shows long names in full on $paper $orientation', page => {
    const document = buildMap(
      map => addPerson(map, { id: 'a', name: 'Christopher Montgomery-Jones' }),
      map => addPerson(map, { id: 'b', name: 'Maria del Carmen Hernández' }),
      map =>
        addPerson(map, { id: 'c', name: 'Alexandra Papadopoulou-Richardson' }),
      map =>
        addParentLink(map, {
          id: 'ac',
          parentId: 'a',
          childId: 'center',
          type: 'biological',
        }),
      map =>
        addParentLink(map, {
          id: 'bc',
          parentId: 'b',
          childId: 'center',
          type: 'biological',
        })
    );
    const layout = draw(document, page);
    expect(layout.cards.every(showsFullName)).toBe(true);
    expect(layout.smallestNameSize).toBe(page.paper === 'a4' ? 14 : 18);
  });

  it('cuts names only when the map would not fit otherwise', () => {
    const name = 'Alexandra Catherine Papadopoulou-Montgomery-Richardson';
    const outcomes = new Set<string>();
    for (let count = 20; count <= 110; count += 5) {
      const document = createCrowd(count, name);
      const layout = draw(document, A4);
      expect(findProblems({ document }, layout)).toEqual([]);
      const names = layout.cards.every(showsFullName) ? 'full' : 'cut';
      outcomes.add(`${names}, ${fitsPage(layout) ? 'fits' : 'too big'}`);
      if (names === 'cut') {
        expect(layout.warnings).toMatchObject([
          {
            code: 'names-cut',
            suggestions: expect.arrayContaining(['use-a3']),
          },
        ]);
      }
    }
    expect([...outcomes]).toEqual(['full, fits', 'cut, fits', 'full, too big']);
  });

  it.each(ORIENTATIONS)(
    'never makes names worse for fewer people on A4 %s',
    orientation => {
      const name = 'Anna Winterbournewick';
      const sizes: number[] = [];
      const cutCounts: number[] = [];
      for (let count = 45; count <= 64; count += 1) {
        const layout = draw(createCrowd(count, name), { ...A4, orientation });
        sizes.push(fitsPage(layout) ? layout.smallestNameSize : 0);
        cutCounts.push(
          layout.cards.filter(card => !showsFullName(card)).length
        );
      }
      expect(sizes).toEqual(sizes.toSorted((a, b) => b - a));
      expect(cutCounts).toEqual(cutCounts.map(() => 0));
    }
  );

  it('says what can still help', () => {
    const suggestionsFor = (count: number, page: PageSettings) =>
      draw(createFriends(count), page).warnings.map(
        ({ code, suggestions }) => [code, suggestions] as const
      );
    expect(suggestionsFor(150, A4)).toEqual([
      ['does-not-fit', ['use-a3', 'use-portrait']],
      // A3 has no room for details either.
      ['details-dropped', []],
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
    const document = createLongRow(8);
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

  it('only suggests what helps', () => {
    const seen = new Set<string>();
    const documents = [
      ...[1, 2, 4, 8].map(seed => createRandomMap(seed)),
      ...[25, 61].map(createWideFamily),
    ];
    for (const document of documents) {
      for (const orientation of ORIENTATIONS) {
        const page = { ...A4, orientation };
        const layout = draw(document, page);
        const problemWith = (code: string, result: LayoutResult) =>
          result.warnings.reduce((worst, warning) => {
            if (warning.code !== code) return worst;
            if (warning.code === 'details-dropped')
              return warning.details.length;
            if (warning.code === 'names-cut')
              return result.cards.filter(card => !showsFullName(card)).length;
            const { bounds, page: paper } = result;
            return Math.max(
              bounds.width / (paper.width - 2 * paper.margin),
              bounds.height / (paper.height - 2 * paper.margin)
            );
          }, 0);
        for (const warning of layout.warnings) {
          const before = problemWith(warning.code, layout);
          for (const suggestion of warning.suggestions) {
            seen.add(`${warning.code} ${suggestion}`);
            const changes: Partial<PageSettings> =
              suggestion === 'use-a3'
                ? { paper: 'a3' }
                : suggestion === 'use-landscape'
                  ? { orientation: 'landscape' }
                  : suggestion === 'use-portrait'
                    ? { orientation: 'portrait' }
                    : {
                        visibleDetails:
                          warning.code === 'details-dropped'
                            ? warning.details
                            : [],
                      };
            const after = draw(document, { ...page, ...changes });
            expect(
              problemWith(warning.code, after),
              `${document.title}: ${warning.code}, ${suggestion}`
            ).toBeLessThan(before);
          }
        }
      }
    }
    expect([...seen].sort()).toEqual([
      'details-dropped hide-details',
      'details-dropped use-a3',
      'details-dropped use-landscape',
      'details-dropped use-portrait',
      'does-not-fit use-a3',
      'does-not-fit use-landscape',
      'names-cut use-a3',
    ]);
  });

  it('brings details back when smaller names made room for them', () => {
    const layout = draw(createWideFamily(9), {
      paper: 'a4',
      orientation: 'portrait',
    });
    expect(layout.smallestNameSize).toBeLessThan(9);
    expect(layout.warnings).toEqual([]);
  });

  it('keeps details rather than sharing columns for larger names', () => {
    const page = { paper: 'a3', orientation: 'portrait' } as const;
    expect(draw(createWideFamily(25), page).warnings).toEqual([]);
  });

  it('suggests portrait when it is the better page', () => {
    const landscape = draw(FIXTURES.sample, A4);
    expect(landscape.warnings).toMatchObject([
      { suggestions: ['use-portrait', 'use-a3', 'hide-details'] },
    ]);
    const portrait = draw(FIXTURES.sample, { ...A4, orientation: 'portrait' });
    expect(portrait.warnings).toEqual([]);
  });

  it('prefers siblings side by side over the largest names', () => {
    const { cards } = draw(FIXTURES.linkedSiblings, {
      paper: 'a4',
      orientation: 'landscape',
    });
    const topOf = (id: string) =>
      cards.find(({ personId }) => personId === id)?.rect.y;
    expect(topOf('sister')).toBe(topOf('brother'));
  });

  it('uses the largest names of each paper', () => {
    const sizeOn = (paper: Paper) =>
      draw(FIXTURES.onePerson, { paper }).smallestNameSize;
    expect([sizeOn('a4'), sizeOn('a3')]).toEqual([14, 18]);
  });

  it('spreads a small map out', () => {
    const { cards, smallestNameSize } = draw(createFriends(4), A4);
    const [one, two] = cards
      .filter(({ isCenter }) => !isCenter)
      .toSorted((a, b) => a.rect.y - b.rect.y || a.rect.x - b.rect.x);
    const gap =
      (two?.rect.x ?? 0) - (one?.rect.x ?? 0) - (one?.rect.width ?? 0);
    expect(gap).toBeGreaterThan(createScale(smallestNameSize).cardGap * 1.4);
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
      suggestions: [],
    });
  });
});
