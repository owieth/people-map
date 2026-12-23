import { describe, expect, it } from 'vitest';
import {
  addParentLink,
  addPartnerLink,
  addPerson,
  addSiblingLink,
  createFamilyIndex,
  type Gender,
  type MapDocument,
  type ParentLinkType,
  type PartnerLinkType,
} from '@/model';
import { buildMap } from '@/model/testing';
import { connectFamily } from './connections';
import { createFamilyTree } from './family-tree';

const add = (id: string, gender?: Gender) => (map: MapDocument) =>
  addPerson(map, { id, name: id, ...(gender ? { gender } : {}) });
const parent =
  (parentId: string, childId: string, type: ParentLinkType = 'biological') =>
  (map: MapDocument) =>
    addParentLink(map, {
      id: `${parentId}-${childId}`,
      parentId,
      childId,
      type,
    });
const pair =
  (a: string, b: string, type: PartnerLinkType = 'married') =>
  (map: MapDocument) =>
    addPartnerLink(map, { id: `${a}-${b}`, personIds: [a, b], type });
const siblings = (a: string, b: string) => (map: MapDocument) =>
  addSiblingLink(map, { id: `${a}-${b}`, personIds: [a, b] });

function read(document: MapDocument) {
  const family = createFamilyIndex(document);
  const tree = createFamilyTree(document, family);
  return {
    rows: tree.rows.map(row => row.map(({ person }) => person.id).join(' ')),
    moreFamily: tree.moreFamily.map(({ id }) => id).join(' '),
    lines: connectFamily(document, family, tree).map(
      ({ kind, stroke, route, sources, targets }) =>
        `${kind} ${stroke} ${route}: ${sources
          .map(source => source.join('='))
          .join(' ')} > ${targets.join(' ')}`
    ),
  };
}

const couple = [
  add('mother', 'female'),
  add('father', 'male'),
  parent('mother', 'center'),
  parent('father', 'center'),
];

describe('createFamilyTree', () => {
  it('places a person without relatives', () => {
    expect(read(buildMap())).toEqual({
      rows: ['', '', 'center', ''],
      moreFamily: '',
      lines: [],
    });
  });

  it("puts the father's side on the left and the mother's on the right", () => {
    const { rows, lines } = read(
      buildMap(
        ...couple,
        pair('mother', 'father'),
        add('maternal-gran', 'female'),
        add('maternal-gramps', 'male'),
        add('paternal-gran', 'female'),
        parent('maternal-gran', 'mother'),
        parent('maternal-gramps', 'mother'),
        parent('paternal-gran', 'father')
      )
    );
    expect(rows).toEqual([
      'paternal-gran maternal-gramps maternal-gran',
      'father mother',
      'center',
      '',
    ]);
    expect(lines).toContain('parent solid gap: father=mother > center');
    expect(lines).toContain(
      'parent solid gap: maternal-gramps maternal-gran > mother'
    );
  });

  it('puts new partners of divorced parents on the outside', () => {
    const { rows, lines } = read(
      buildMap(
        ...couple,
        pair('mother', 'father', 'divorced'),
        add('stepmother'),
        add('stepfather'),
        pair('father', 'stepmother'),
        pair('stepfather', 'mother', 'partner'),
        parent('stepmother', 'center', 'step'),
        add('half'),
        add('step'),
        add('full'),
        parent('mother', 'half'),
        parent('stepfather', 'half'),
        parent('stepmother', 'step'),
        parent('mother', 'full'),
        parent('father', 'full')
      )
    );
    expect(rows).toEqual([
      '',
      'stepmother father mother stepfather',
      'step full center half',
      '',
    ]);
    expect(lines).toEqual([
      'parent dashed gap: stepmother > center',
      'parent solid gap: father=mother > full center',
      'parent solid gap: mother=stepfather > half',
      'parent solid gap: stepmother > step',
      'partner solid row: stepmother father > ',
      'partner dashed row: father mother > ',
      'partner solid row: mother stepfather > ',
    ]);
  });

  it('keeps two mothers in their own order', () => {
    const { rows } = read(
      buildMap(
        add('anna', 'female'),
        add('berta', 'female'),
        parent('berta', 'center'),
        parent('anna', 'center')
      )
    );
    expect(rows[1]).toBe('anna berta');
  });

  it('draws a single known parent', () => {
    const { rows, lines } = read(
      buildMap(add('mother', 'female'), parent('mother', 'center'))
    );
    expect(rows[1]).toBe('mother');
    expect(lines).toEqual(['parent solid gap: mother > center']);
  });

  it("puts the partner's family on the partner's side", () => {
    const { rows, moreFamily, lines } = read(
      buildMap(
        ...couple,
        add('brother'),
        parent('mother', 'brother'),
        parent('father', 'brother'),
        add('partner'),
        pair('center', 'partner'),
        add('in-law-mother', 'female'),
        add('in-law-father', 'male'),
        add('in-law-sister'),
        parent('in-law-mother', 'partner'),
        parent('in-law-father', 'partner'),
        parent('in-law-mother', 'in-law-sister'),
        parent('in-law-father', 'in-law-sister'),
        add('in-law-gran'),
        parent('in-law-gran', 'in-law-mother'),
        add('child'),
        add('stepchild'),
        parent('center', 'child'),
        parent('partner', 'child'),
        parent('partner', 'stepchild')
      )
    );
    expect(rows).toEqual([
      '',
      'father mother in-law-father in-law-mother',
      'brother center partner in-law-sister',
      'child stepchild',
    ]);
    expect(moreFamily).toBe('in-law-gran');
    expect(lines).toContain('parent solid gap: center=partner > child');
    expect(lines).toContain('parent solid gap: partner > stepchild');
  });

  it('puts former partners on the other side, without their families', () => {
    const { rows, moreFamily } = read(
      buildMap(
        add('ex'),
        add('ex-mother'),
        add('partner'),
        parent('ex-mother', 'ex'),
        pair('center', 'ex', 'divorced'),
        pair('center', 'partner')
      )
    );
    expect(rows[2]).toBe('ex center partner');
    expect(moreFamily).toBe('ex-mother');
  });

  it('keeps all former partners away from the current one', () => {
    const { rows } = read(
      buildMap(
        add('ex1'),
        add('ex2'),
        add('partner'),
        add('in-law'),
        pair('center', 'ex1', 'divorced'),
        pair('center', 'ex2', 'separated'),
        pair('center', 'partner'),
        siblings('partner', 'in-law')
      )
    );
    expect(rows[2]).toBe('ex2 ex1 center partner in-law');
  });

  it('prefers the current partner to one who died', () => {
    const { rows, moreFamily } = read(
      buildMap(
        add('late'),
        add('late-mother'),
        add('partner'),
        add('partner-mother'),
        parent('late-mother', 'late'),
        parent('partner-mother', 'partner'),
        pair('center', 'late', 'widowed'),
        pair('center', 'partner')
      )
    );
    expect(rows[2]).toBe('late center partner');
    expect(rows[1]).toBe('partner-mother');
    expect(moreFamily).toBe('late-mother');
  });

  it('keeps adoptive parents together, next to a birth mother', () => {
    for (const ids of [
      ['adoptive-father', 'adoptive-mother'],
      ['adoptive-mother', 'adoptive-father'],
    ]) {
      const { rows } = read(
        buildMap(
          ...ids.map(id =>
            add(id, id === 'adoptive-father' ? 'male' : 'female')
          ),
          add('birth-mother', 'female'),
          parent('birth-mother', 'center'),
          parent('adoptive-father', 'center', 'adoptive'),
          parent('adoptive-mother', 'center', 'adoptive'),
          pair('adoptive-father', 'adoptive-mother')
        )
      );
      expect(rows[1]).toBe('birth-mother adoptive-father adoptive-mother');
    }
  });

  it('puts a new partner who adopted the child on the outside', () => {
    const { rows } = read(
      buildMap(
        ...couple,
        add('wife', 'female'),
        parent('wife', 'center', 'adoptive'),
        pair('father', 'mother', 'divorced'),
        pair('father', 'wife')
      )
    );
    expect(rows[1]).toBe('wife father mother');
  });

  it('joins birth and adopted children of a couple with one line', () => {
    const { lines } = read(
      buildMap(
        add('partner'),
        pair('center', 'partner'),
        add('daughter'),
        parent('center', 'daughter'),
        parent('partner', 'daughter'),
        add('son'),
        parent('center', 'son', 'adoptive'),
        parent('partner', 'son', 'adoptive')
      )
    );
    expect(lines).toContain('parent solid gap: center=partner > daughter son');
  });

  it('draws no sibling line between half-siblings with a shared parent', () => {
    const { lines } = read(
      buildMap(
        ...couple,
        add('half'),
        parent('father', 'half'),
        siblings('half', 'center')
      )
    );
    expect(lines).toEqual([
      'parent solid gap: father > half',
      'parent solid gap: father mother > center',
    ]);
  });

  it('puts other relatives in "More family" and leaves out everyone else', () => {
    const { rows, moreFamily } = read(
      buildMap(
        ...couple,
        add('gran'),
        parent('gran', 'mother'),
        add('uncle'),
        parent('gran', 'uncle'),
        add('cousin'),
        parent('uncle', 'cousin'),
        add('child'),
        parent('center', 'child'),
        add('grandchild'),
        parent('child', 'grandchild'),
        add('friend'),
        add('wife-of-friend'),
        pair('friend', 'wife-of-friend')
      )
    );
    expect(rows.join(' ')).not.toMatch(/uncle|cousin|grandchild|friend/);
    expect(moreFamily).toBe('uncle cousin grandchild');
  });

  it('joins linked siblings once, however many links they have', () => {
    const trio = [
      add('one'),
      add('two'),
      siblings('one', 'center'),
      siblings('two', 'one'),
      siblings('two', 'center'),
    ];
    expect(read(buildMap(...trio))).toMatchObject({
      rows: ['', '', 'one center two', ''],
      lines: ['sibling solid gap:  > one center two'],
    });
    const { lines } = read(
      buildMap(
        ...trio,
        add('mother'),
        parent('mother', 'center'),
        parent('mother', 'one'),
        parent('mother', 'two')
      )
    );
    expect(lines).toEqual(['parent solid gap: mother > one center two']);
  });
});
