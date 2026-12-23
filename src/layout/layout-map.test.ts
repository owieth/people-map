import { describe, expect, it } from 'vitest';
import {
  addParentLink,
  addPartnerLink,
  addPerson,
  type MapDocument,
  parseMapDocument,
} from '@/model';
import { buildMap } from '@/model/testing';
import { deriveRelationshipLabels } from '@/relationships';
import { FIXTURES } from '@/sample/fixtures';
import { layoutMap } from './layout-map';
import {
  createRandomMap,
  findLooseEnds,
  findProblems,
  findWrongLines,
  shuffleMap,
} from './testing';
import { textMeasurer } from './text-measurer';

const SEEDS = Array.from({ length: 100 }, (_, seed) => seed);

function draw(document: MapDocument) {
  const labels = deriveRelationshipLabels(document);
  return layoutMap({ document, labels, measurer: textMeasurer });
}

describe.each(Object.entries(FIXTURES))('layoutMap on %s', (_, document) => {
  it('keeps every geometric promise', () => {
    const layout = draw(document);
    expect(findProblems({ document }, layout)).toEqual([]);
    expect(findLooseEnds(layout)).toEqual([]);
    expect(findWrongLines(document, layout)).toEqual([]);
  });

  it('does not depend on the stored order', () => {
    for (const seed of SEEDS.slice(0, 5)) {
      expect(draw(shuffleMap(document, seed))).toEqual(draw(document));
    }
  });
});

describe('layoutMap on random families', { timeout: 30_000 }, () => {
  it('starts from valid maps', () => {
    for (const seed of SEEDS) {
      const document = createRandomMap(seed);
      expect(parseMapDocument(document)).toMatchObject({ ok: true });
    }
  });

  it('keeps every geometric promise', () => {
    const problems = SEEDS.flatMap(seed => {
      const document = createRandomMap(seed);
      const layout = draw(document);
      return [
        ...findProblems({ document }, layout),
        ...findLooseEnds(layout),
        ...findWrongLines(document, layout),
      ].map(problem => `Seed ${seed}: ${problem}`);
    });
    expect(problems).toEqual([]);
  });

  it('does not depend on the stored order', () => {
    for (const seed of SEEDS.slice(0, 60)) {
      const document = createRandomMap(seed);
      expect(draw(shuffleMap(document, seed + 1)), `Seed ${seed}`).toEqual(
        draw(document)
      );
    }
  });
});

describe('layoutMap on a wide family', () => {
  it('stacks siblings next to the centre person', () => {
    const siblingIds = Array.from({ length: 9 }, (_, index) => `s${index}`);
    const document = buildMap(
      map => addPerson(map, { id: 'mother', name: 'Ruth Hale' }),
      ...['center', ...siblingIds].flatMap(childId => [
        (map: MapDocument) =>
          childId === 'center'
            ? map
            : addPerson(map, { id: childId, name: 'Nell Hale' }),
        (map: MapDocument) =>
          addParentLink(map, {
            id: `mother-${childId}`,
            parentId: 'mother',
            childId,
            type: 'biological',
          }),
      ])
    );
    const layout = draw({
      ...document,
      page: { ...document.page, paper: 'a4', orientation: 'portrait' },
    });
    expect(findProblems({ document }, layout)).toEqual([]);
    expect(findWrongLines(document, layout)).toEqual([]);

    const columns = Map.groupBy(
      layout.cards.filter(card => card.personId !== 'mother'),
      card => card.rect.x + card.rect.width / 2
    );
    const sizes = [...columns.values()].map(cards => cards.length);
    expect(Math.max(...sizes)).toBeGreaterThan(1);
    const center = layout.cards.find(card => card.isCenter);
    expect(
      [...columns.values()].find(cards => cards.some(card => card === center))
    ).toHaveLength(1);
  });
});

describe('layoutMap on an adopted child', () => {
  it('draws one line from a couple when only one of them adopted', () => {
    const document = buildMap(
      map => addPerson(map, { id: 'mother', name: 'Ruth Hale' }),
      map => addPerson(map, { id: 'father', name: 'Toby Hale' }),
      map =>
        addPartnerLink(map, {
          id: 'couple',
          personIds: ['mother', 'father'],
          type: 'married',
        }),
      map =>
        addParentLink(map, {
          id: 'birth',
          parentId: 'mother',
          childId: 'center',
          type: 'biological',
        }),
      map =>
        addParentLink(map, {
          id: 'adoption',
          parentId: 'father',
          childId: 'center',
          type: 'adoptive',
        })
    );
    const layout = draw(document);
    expect(findProblems({ document }, layout)).toEqual([]);
    expect(findWrongLines(document, layout)).toEqual([]);
    expect(
      layout.connectors
        .filter(({ kind }) => kind !== 'partner')
        .map(({ linkIds }) => linkIds.toSorted())
    ).toEqual([['adoption', 'birth']]);
  });
});
