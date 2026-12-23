import { describe, expect, it } from 'vitest';
import {
  type MapDocument,
  PARTNER_LINK_TYPES,
  type PartnerLinkType,
  type Person,
  updatePerson,
} from '@/model';
import { deepFreeze } from '@/model/testing';
import { defineMap } from '@/sample/define-map';
import { FIXTURES } from '@/sample/fixtures';
import { deriveRelationshipLabels } from '.';

type Family = Pick<
  Parameters<typeof defineMap>[0],
  'parents' | 'partners' | 'siblings'
> & {
  /** Ids, separated by spaces. Everyone else has no gender. */
  readonly female?: string;
  readonly male?: string;
  readonly deceased?: string;
};

/** "me" is in the middle. People exist as soon as a link or gender names them. */
function buildFamily(family: Family): MapDocument {
  const { parents = [], partners = [], siblings = [] } = family;
  const list = (ids = '') => ids.split(' ').filter(Boolean);
  const female = list(family.female);
  const male = list(family.male);
  const deceased = list(family.deceased);
  const ids = new Set([
    'me',
    ...[...parents, ...partners, ...siblings].flatMap(([a, b]) => [a, b]),
    ...female,
    ...male,
  ]);
  return deepFreeze(
    defineMap({
      id: 'family',
      title: 'Family',
      people: [...ids].map((id): Omit<Person, 'order'> => ({
        id,
        name: id,
        ...(female.includes(id) ? { gender: 'female' } : {}),
        ...(male.includes(id) ? { gender: 'male' } : {}),
        ...(deceased.includes(id) ? { deceased: true } : {}),
      })),
      parents,
      partners,
      siblings,
    })
  );
}

const labelsOf = (document: MapDocument) =>
  Object.fromEntries(deriveRelationshipLabels(document));

const MUM_AND_DAD = [
  ['mum', 'me'],
  ['dad', 'me'],
] as const;

/** One relative "x" per row, then the label for female, male and unspecified. */
const WORDS: readonly [Family, female: string, male: string, none: string][] = [
  [{ parents: [['x', 'me']] }, 'Mother', 'Father', 'Parent'],
  [{ parents: [['x', 'me', 'unknown']] }, 'Mother', 'Father', 'Parent'],
  [
    { parents: [['x', 'me', 'adoptive']] },
    'Adoptive mother',
    'Adoptive father',
    'Adoptive parent',
  ],
  [
    { parents: [['x', 'me', 'step']] },
    'Stepmother',
    'Stepfather',
    'Step-parent',
  ],
  [{ parents: [['me', 'x']] }, 'Daughter', 'Son', 'Child'],
  [{ parents: [['me', 'x', 'adoptive']] }, 'Daughter', 'Son', 'Child'],
  [{ parents: [['me', 'x', 'step']] }, 'Stepdaughter', 'Stepson', 'Stepchild'],
  [{ siblings: [['me', 'x']] }, 'Sister', 'Brother', 'Sibling'],
  [
    {
      parents: [
        ['dad', 'me'],
        ['mum', 'me'],
        ['dad', 'x'],
        ['eva', 'x'],
      ],
    },
    'Half-sister',
    'Half-brother',
    'Half-sibling',
  ],
  [
    {
      parents: [
        ['dad', 'me'],
        ['eva', 'x'],
      ],
      partners: [['dad', 'eva', 'married']],
    },
    'Stepsister',
    'Stepbrother',
    'Step-sibling',
  ],
  [
    {
      parents: [
        ['mum', 'me'],
        ['x', 'mum'],
      ],
      female: 'mum',
    },
    'Maternal grandmother',
    'Maternal grandfather',
    'Maternal grandparent',
  ],
  [
    {
      parents: [
        ['dad', 'me'],
        ['x', 'dad'],
      ],
      male: 'dad',
    },
    'Paternal grandmother',
    'Paternal grandfather',
    'Paternal grandparent',
  ],
  [
    {
      parents: [
        ['parent', 'me'],
        ['x', 'parent'],
      ],
    },
    'Grandmother',
    'Grandfather',
    'Grandparent',
  ],
  [
    {
      parents: [
        ['me', 'kid'],
        ['kid', 'x'],
      ],
    },
    'Granddaughter',
    'Grandson',
    'Grandchild',
  ],
  [
    { parents: [['mum', 'me']], siblings: [['mum', 'x']] },
    'Aunt',
    'Uncle',
    'Aunt or uncle',
  ],
  [
    {
      parents: [
        ['mum', 'me'],
        ['aunt', 'x'],
      ],
      siblings: [['mum', 'aunt']],
    },
    'Cousin',
    'Cousin',
    'Cousin',
  ],
  [
    { parents: [['sis', 'x']], siblings: [['me', 'sis']] },
    'Niece',
    'Nephew',
    'Niece or nephew',
  ],
  [{ partners: [['me', 'x', 'partner']] }, 'Partner', 'Partner', 'Partner'],
  [{ partners: [['me', 'x', 'married']] }, 'Wife', 'Husband', 'Spouse'],
  [{ partners: [['me', 'x', 'widowed']] }, 'Wife', 'Husband', 'Spouse'],
  [
    { partners: [['me', 'x', 'separated']] },
    'Former partner',
    'Former partner',
    'Former partner',
  ],
  [
    { partners: [['me', 'x', 'divorced']] },
    'Former wife',
    'Former husband',
    'Former spouse',
  ],
  [
    { parents: [['x', 'wife']], partners: [['me', 'wife', 'married']] },
    'Mother-in-law',
    'Father-in-law',
    'Parent-in-law',
  ],
  [
    { siblings: [['x', 'wife']], partners: [['me', 'wife', 'married']] },
    'Sister-in-law',
    'Brother-in-law',
    'Sibling-in-law',
  ],
  [
    { siblings: [['me', 'sis']], partners: [['sis', 'x', 'married']] },
    'Sister-in-law',
    'Brother-in-law',
    'Sibling-in-law',
  ],
  [
    { parents: [['me', 'kid']], partners: [['kid', 'x', 'married']] },
    'Daughter-in-law',
    'Son-in-law',
    'Child-in-law',
  ],
];

describe('the word for each relationship', () => {
  it.each(WORDS)('%j', (family, female, male, none) => {
    const labelOfX = (extra: Family) =>
      labelsOf(buildFamily({ ...family, ...extra })).x;
    expect(labelOfX({ female: `${family.female ?? ''} x` })).toBe(female);
    expect(labelOfX({ male: `${family.male ?? ''} x` })).toBe(male);
    expect(labelOfX({})).toBe(none);
  });
});

/** Whole families. Everyone who is not in the last column must have no label. */
const FAMILIES: readonly [string, Family, Readonly<Record<string, string>>][] =
  [
    [
      'one known parent each never proves "half"',
      {
        parents: [
          ['mum', 'me'],
          ['mum', 'sis'],
        ],
        female: 'mum sis',
      },
      { mum: 'Mother', sis: 'Sister' },
    ],
    [
      'one known parent on one side never proves "half"',
      { parents: [...MUM_AND_DAD, ['mum', 'bro']], male: 'dad bro' },
      { mum: 'Parent', dad: 'Father', bro: 'Brother' },
    ],
    [
      'a child of my mother and my stepfather is a half-sibling',
      {
        parents: [
          ['mum', 'me'],
          ['mum', 'lotta'],
          ['sten', 'lotta'],
        ],
        partners: [['mum', 'sten', 'partner']],
      },
      { mum: 'Parent', sten: 'Step-parent', lotta: 'Half-sibling' },
    ],
    [
      'after a divorce he is no stepfather, and nothing proves "half"',
      {
        parents: [
          ['mum', 'me'],
          ['mum', 'lotta'],
          ['sten', 'lotta'],
        ],
        partners: [['mum', 'sten', 'divorced']],
      },
      { mum: 'Parent', lotta: 'Sibling' },
    ],
    [
      'a sister the stepfather adopted can share both parents by birth',
      {
        parents: [
          ['mum', 'me'],
          ['mum', 'lotta'],
          ['sten', 'lotta', 'adoptive'],
        ],
        partners: [['mum', 'sten', 'married']],
        female: 'lotta',
      },
      { mum: 'Parent', sten: 'Step-parent', lotta: 'Sister' },
    ],
    [
      'a sister my mother and stepfather adopted is a half-sister',
      {
        parents: [
          ['mum', 'me'],
          ['mum', 'lotta', 'adoptive'],
          ['sten', 'lotta', 'adoptive'],
        ],
        partners: [['mum', 'sten', 'married']],
        female: 'lotta',
      },
      { mum: 'Parent', sten: 'Step-parent', lotta: 'Half-sister' },
    ],
    [
      'a step link proves "half" also after a divorce',
      {
        parents: [
          ['mum', 'me'],
          ['sten', 'me', 'step'],
          ['mum', 'lotta'],
          ['sten', 'lotta', 'unknown'],
        ],
        partners: [['mum', 'sten', 'divorced']],
      },
      { mum: 'Parent', sten: 'Step-parent', lotta: 'Half-sibling' },
    ],
    [
      'two shared parents make full siblings',
      { parents: [...MUM_AND_DAD, ['mum', 'bro'], ['dad', 'bro']] },
      { mum: 'Parent', dad: 'Parent', bro: 'Sibling' },
    ],
    [
      'shared parents decide over a sibling link',
      {
        parents: [...MUM_AND_DAD, ['mum', 'bro'], ['tom', 'bro']],
        siblings: [['me', 'bro']],
        male: 'bro',
      },
      { mum: 'Parent', dad: 'Parent', bro: 'Half-brother' },
    ],
    [
      'a sibling adopted by the same parents is a full sibling',
      {
        parents: [
          ...MUM_AND_DAD,
          ['mum', 'sis', 'adoptive'],
          ['dad', 'sis', 'adoptive'],
        ],
        female: 'sis',
      },
      { mum: 'Parent', dad: 'Parent', sis: 'Sister' },
    ],
    [
      'an adoptive father does not prove who the father by birth is',
      {
        parents: [
          ['mum', 'me'],
          ['stepdad', 'me', 'adoptive'],
          ['mum', 'sis'],
          ['dad', 'sis'],
        ],
        female: 'mum sis',
        male: 'stepdad dad',
      },
      { mum: 'Mother', stepdad: 'Adoptive father', sis: 'Sister' },
    ],
    [
      'two mothers: a half-sister of one of them',
      {
        parents: [
          ['anna', 'me'],
          ['beth', 'me', 'unknown'],
          ['anna', 'sis'],
          ['tom', 'sis'],
        ],
        female: 'anna beth sis',
      },
      { anna: 'Mother', beth: 'Mother', sis: 'Half-sister' },
    ],
    [
      'a sister adopted by the father only is a half-sister',
      {
        parents: [...MUM_AND_DAD, ['ada', 'sis'], ['dad', 'sis', 'adoptive']],
        female: 'sis',
      },
      { mum: 'Parent', dad: 'Parent', sis: 'Half-sister' },
    ],
    [
      'linked siblings with the same stepfather are still full siblings',
      {
        parents: [
          ['stepdad', 'me', 'step'],
          ['stepdad', 'sis', 'step'],
        ],
        siblings: [['me', 'sis']],
        female: 'sis',
        male: 'stepdad',
      },
      { stepdad: 'Stepfather', sis: 'Sister' },
    ],
    [
      'a step link makes the children of the stepfather step-siblings',
      {
        parents: [
          ['mum', 'me'],
          ['tom', 'me', 'step'],
          ['tom', 'kim'],
        ],
        female: 'kim',
      },
      { mum: 'Parent', tom: 'Step-parent', kim: 'Stepsister' },
    ],
    [
      'remarried parents: the new partners are step-parents, the old ones are not',
      {
        parents: [
          ...MUM_AND_DAD,
          ['eva', 'half'],
          ['dad', 'half'],
          ['eva', 'kim'],
          ['neil', 'kim'],
        ],
        partners: [
          ['mum', 'dad', 'divorced'],
          ['dad', 'eva', 'married'],
          ['eva', 'neil', 'divorced'],
          ['mum', 'tom', 'partner'],
          ['mum', 'max', 'separated'],
        ],
        female: 'mum eva half',
        male: 'dad neil kim tom max',
      },
      {
        mum: 'Mother',
        dad: 'Father',
        eva: 'Stepmother',
        tom: 'Stepfather',
        half: 'Half-sister',
        kim: 'Stepbrother',
      },
    ],
    [
      'the late first wife of a father who married again is no stepmother',
      {
        parents: [...MUM_AND_DAD, ['ada', 'bro'], ['dad', 'bro']],
        partners: [
          ['dad', 'ada', 'widowed'],
          ['mum', 'dad', 'married'],
        ],
        female: 'mum ada',
        male: 'dad bro',
        deceased: 'ada',
      },
      { mum: 'Mother', dad: 'Father', bro: 'Half-brother' },
    ],
    [
      'both parents and the later wife of the father have died',
      {
        parents: [...MUM_AND_DAD, ['eva', 'kim']],
        partners: [
          ['mum', 'dad', 'widowed'],
          ['dad', 'eva', 'widowed'],
        ],
        female: 'mum eva kim',
        male: 'dad',
        deceased: 'mum dad eva',
      },
      { mum: 'Mother', dad: 'Father', eva: 'Stepmother', kim: 'Stepsister' },
    ],
    [
      'a widowed mother and her new husband, the brother of the father',
      {
        parents: [...MUM_AND_DAD, ['uncle', 'cousin']],
        partners: [
          ['mum', 'dad', 'widowed'],
          ['mum', 'uncle', 'married'],
        ],
        siblings: [['dad', 'uncle']],
        female: 'mum cousin',
        male: 'dad uncle',
        deceased: 'dad',
      },
      {
        mum: 'Mother',
        dad: 'Father',
        uncle: 'Stepfather',
        cousin: 'Stepsister',
      },
    ],
    [
      'two mothers: grandparents name the parent',
      {
        parents: [
          ['anna', 'me'],
          ['beth', 'me', 'adoptive'],
          ['rose', 'anna'],
          ['carl', 'beth'],
          ['kim', 'beth'],
        ],
        partners: [['anna', 'beth', 'married']],
        female: 'anna beth rose',
        male: 'carl',
      },
      {
        anna: 'Mother',
        beth: 'Adoptive mother',
        rose: 'Grandmother, via anna',
        carl: 'Grandfather, via beth',
        kim: 'Grandparent, via beth',
      },
    ],
    [
      'two fathers and a mother: only her side has a plain word',
      {
        parents: [
          ['anna', 'me'],
          ['ben', 'me'],
          ['carl', 'me', 'adoptive'],
          ['rose', 'anna'],
          ['ivy', 'ben'],
        ],
        female: 'anna rose ivy',
        male: 'ben carl',
      },
      {
        anna: 'Mother',
        ben: 'Father',
        carl: 'Adoptive father',
        rose: 'Maternal grandmother',
        ivy: 'Grandmother, via ben',
      },
    ],
    [
      'a grandparent on both sides has no side',
      {
        parents: [...MUM_AND_DAD, ['ivy', 'mum'], ['ivy', 'dad']],
        female: 'mum ivy',
        male: 'dad',
      },
      { mum: 'Mother', dad: 'Father', ivy: 'Grandmother' },
    ],
    [
      'the parents and new partners of step-parents are not relatives by blood',
      {
        parents: [
          ['dad', 'me'],
          ['gran', 'eva'],
          ['gran', 'zoe'],
          ['zoe', 'kid'],
        ],
        partners: [['dad', 'eva', 'married']],
        female: 'eva gran zoe',
        male: 'dad',
      },
      { dad: 'Father', eva: 'Stepmother' },
    ],
    [
      'aunts and uncles by marriage, their former partners and unmarried partners',
      {
        parents: [
          ['mum', 'me'],
          ['gran', 'mum'],
          ['gran', 'aunt'],
          ['gran', 'uncle'],
          ['uncle', 'kid'],
          ['ex', 'kid'],
        ],
        partners: [
          ['aunt', 'husband', 'married'],
          ['uncle', 'ex', 'divorced'],
          ['uncle', 'girlfriend', 'partner'],
        ],
        female: 'mum gran aunt ex girlfriend',
        male: 'uncle husband',
      },
      {
        mum: 'Mother',
        gran: 'Maternal grandmother',
        aunt: 'Aunt',
        uncle: 'Uncle',
        husband: 'Uncle',
        girlfriend: 'Uncle’s partner',
        kid: 'Cousin',
      },
    ],
    [
      'the family of a wife',
      {
        parents: [
          ['pa', 'wife'],
          ['ma', 'wife', 'adoptive'],
          ['pa', 'sil'],
          ['sil', 'kid'],
          ['wife', 'hers'],
          ['me', 'ours'],
          ['wife', 'ours'],
        ],
        partners: [
          ['me', 'wife', 'married'],
          ['sil', 'joe', 'married'],
        ],
        female: 'wife ma sil kid ours',
        male: 'pa hers joe',
      },
      {
        wife: 'Wife',
        pa: 'Father-in-law',
        ma: 'Mother-in-law',
        sil: 'Sister-in-law',
        joe: 'Brother-in-law',
        kid: 'Niece',
        hers: 'Stepson',
        ours: 'Daughter',
      },
    ],
    [
      'the family of an unmarried partner is not "in-law"',
      {
        parents: [
          ['ma', 'kim'],
          ['ma', 'bro'],
          ['bro', 'kid'],
          ['kim', 'child'],
        ],
        partners: [['me', 'kim', 'partner']],
        female: 'ma',
        male: 'bro kid',
      },
      {
        kim: 'Partner',
        ma: 'Partner’s mother',
        bro: 'Partner’s brother',
        kid: 'Partner’s nephew',
        child: 'Stepchild',
      },
    ],
    [
      'the family of a former wife has no label, a shared child does',
      {
        parents: [
          ['ma', 'ex'],
          ['ma', 'sis'],
          ['ex', 'kid'],
          ['me', 'kid'],
          ['ex', 'later'],
        ],
        partners: [
          ['me', 'ex', 'divorced'],
          ['ex', 'tom', 'married'],
        ],
        female: 'ex kid',
      },
      { ex: 'Former wife', kid: 'Daughter' },
    ],
    [
      'in-laws stay in-laws when a husband has died',
      {
        parents: [['ma', 'him']],
        partners: [['me', 'him', 'widowed']],
        female: 'ma',
        male: 'him',
        deceased: 'him',
      },
      { him: 'Husband', ma: 'Mother-in-law' },
    ],
    [
      'partners of siblings and children',
      {
        parents: [
          ['me', 'son'],
          ['me', 'girl'],
          ['son', 'grandkid'],
        ],
        partners: [
          ['sis', 'joe', 'partner'],
          ['sis', 'old', 'divorced'],
          ['son', 'amy', 'partner'],
          ['girl', 'lee', 'married'],
        ],
        siblings: [['me', 'sis']],
        female: 'sis girl amy',
        male: 'son joe old lee',
      },
      {
        sis: 'Sister',
        joe: 'Sister’s partner',
        son: 'Son',
        girl: 'Daughter',
        amy: 'Son’s partner',
        lee: 'Son-in-law',
        grandkid: 'Grandchild',
      },
    ],
    [
      'the closest relationship wins: a wife who is also a cousin',
      {
        parents: [
          ['mum', 'me'],
          ['aunt', 'wife'],
        ],
        partners: [['me', 'wife', 'married']],
        siblings: [['mum', 'aunt']],
        female: 'mum aunt wife',
      },
      { mum: 'Mother', aunt: 'Aunt', wife: 'Wife' },
    ],
    [
      'an adoptive parent who is also a grandparent',
      {
        parents: [
          ['mum', 'me'],
          ['gran', 'mum'],
          ['gran', 'me', 'adoptive'],
        ],
        female: 'mum gran',
      },
      { mum: 'Mother', gran: 'Adoptive mother' },
    ],
  ];

describe('whole families', () => {
  it.each(FAMILIES)('%s', (_, family, expected) => {
    expect(labelsOf(buildFamily(family))).toEqual(expected);
  });

  it('labels the sample map', () => {
    expect(labelsOf(FIXTURES.sample)).toEqual({
      arthur: 'Paternal grandfather',
      edith: 'Paternal grandmother',
      harold: 'Maternal grandfather',
      margaret: 'Maternal grandmother',
      peter: 'Father',
      susan: 'Mother',
      diane: 'Stepmother',
      hannah: 'Sister',
      oliver: 'Half-brother',
      robert: 'Uncle',
      daniel: 'Husband',
      george: 'Father-in-law',
      helen: 'Mother-in-law',
      lucy: 'Sister-in-law',
      mia: 'Daughter',
      theo: 'Son',
    });
  });
});

describe('custom labels', () => {
  const custom = (id: string) =>
    updatePerson(FIXTURES.sample, id, { customLabel: 'My rock' });

  it.each(['susan', 'grace', 'clara'])('win for %s', id => {
    const labels = deriveRelationshipLabels(custom(id));
    expect(labels.get(id)).toBe('My rock');
  });

  it('do not change the label of anyone else', () => {
    const { susan, ...others } = labelsOf(custom('susan'));
    const { susan: derived, ...unchanged } = labelsOf(FIXTURES.sample);
    expect([susan, derived]).toEqual(['My rock', 'Mother']);
    expect(others).toEqual(unchanged);
  });
});

describe('the order links are stored in', () => {
  const documents: [string, MapDocument][] = [
    ...FAMILIES.map(([name, family]): [string, MapDocument] => [
      name,
      buildFamily(family),
    ]),
    ...WORDS.map(([family]): [string, MapDocument] => [
      JSON.stringify(family),
      buildFamily(family),
    ]),
    ...Object.entries(FIXTURES),
  ];

  it.each(documents)('does not matter: %s', (_, document) => {
    const rotate = <T>(list: readonly T[], by: number) => [
      ...list.slice(by),
      ...list.slice(0, by),
    ];
    const swap = <T extends { personIds: readonly [string, string] }>(
      link: T
    ): T => ({ ...link, personIds: [link.personIds[1], link.personIds[0]] });
    const expected = labelsOf(document);
    const size = Math.max(
      document.parentLinks.length,
      document.partnerLinks.length
    );
    for (let by = 0; by <= size; by++) {
      const shuffled: MapDocument = {
        ...document,
        people: rotate(document.people, by).toReversed(),
        parentLinks: rotate(document.parentLinks, by).toReversed(),
        partnerLinks: rotate(document.partnerLinks, by).map(swap),
        siblingLinks: document.siblingLinks.toReversed().map(swap),
      };
      expect(labelsOf(shuffled)).toEqual(expected);
    }
  });
});

it('only calls current partners of a parent a step-parent', () => {
  const stepParentLabel = (type: PartnerLinkType) =>
    labelsOf(
      buildFamily({
        parents: [['dad', 'me']],
        partners: [['dad', 'eva', type]],
        female: 'eva',
      })
    ).eva;
  expect(PARTNER_LINK_TYPES.map(type => [type, stepParentLabel(type)])).toEqual(
    [
      ['partner', 'Stepmother'],
      ['married', 'Stepmother'],
      ['separated', undefined],
      ['divorced', undefined],
      ['widowed', 'Stepmother'],
    ]
  );
});
