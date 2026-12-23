import { describe, expect, it } from 'vitest';
import { type MapDocument, parseMapDocument } from '@/model';
import { FIXTURES } from '@/sample/fixtures';
import { layoutMap } from './layout-map';
import {
  createRandomMap,
  findLooseEnds,
  findProblems,
  shuffleMap,
} from './testing';
import { textMeasurer } from './text-measurer';

const SEEDS = Array.from({ length: 300 }, (_, seed) => seed);

function draw(document: MapDocument) {
  const labels = new Map(
    document.people
      .filter(({ id }) => id !== document.centerPersonId)
      .map(({ id }) => [id, 'Maternal grandmother'] as const)
  );
  return layoutMap({ document, labels, measurer: textMeasurer });
}

describe.each(Object.entries(FIXTURES))('layoutMap on %s', (_, document) => {
  it('keeps every geometric promise', () => {
    const layout = draw(document);
    expect(findProblems({ document }, layout)).toEqual([]);
    expect(findLooseEnds(layout)).toEqual([]);
  });

  it('does not depend on the stored order', () => {
    for (const seed of SEEDS.slice(0, 10)) {
      expect(draw(shuffleMap(document, seed))).toEqual(draw(document));
    }
  });
});

describe('layoutMap on random families', () => {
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
      ].map(problem => `Seed ${seed}: ${problem}`);
    });
    expect(problems).toEqual([]);
  });

  it('does not depend on the stored order', () => {
    for (const seed of SEEDS) {
      const document = createRandomMap(seed);
      expect(draw(shuffleMap(document, seed + 1)), `Seed ${seed}`).toEqual(
        draw(document)
      );
    }
  });
});
