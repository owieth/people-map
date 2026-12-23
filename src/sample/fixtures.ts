import { LIMITS, type MapDocument, type Person } from '@/model';
import { defineMap } from './define-map';
import { createSampleMap } from './sample-map';

type NewPerson = Omit<Person, 'order'>;
type DetailedPerson = readonly [
  id: string,
  name: string,
  gender?: 'female' | 'male',
  /** Replaces the photo, job and workplace. */
  details?: Partial<NewPerson>,
];

const onePerson = defineMap({
  id: 'one-person',
  title: 'One person',
  people: [{ id: 'center', name: 'Robin Hale' }],
});

/** One known parent on each side of every relation, so "half" cannot be proven. */
const oneKnownParent = defineMap({
  id: 'one-known-parent',
  title: 'One known parent',
  people: [
    { id: 'center', name: 'Robin Hale' },
    { id: 'mother', name: 'Ruth Hale', gender: 'female' },
    { id: 'grandmother', name: 'Ivy Hale', gender: 'female' },
    { id: 'sister', name: 'Nell Hale', gender: 'female' },
    { id: 'child', name: 'Toby Hale' },
  ],
  parents: [
    ['grandmother', 'mother'],
    ['mother', 'center'],
    ['mother', 'sister'],
    ['center', 'child'],
  ],
});

/**
 * Both parents divorced and married again: half- and step-siblings on both sides.
 * Only the stepfather has a step link; the stepmother follows from the marriage.
 */
const remarriedParents = defineMap({
  id: 'remarried-parents',
  title: 'Remarried parents',
  people: [
    { id: 'center', name: 'Robin Hale' },
    { id: 'father', name: 'Martin Hale', gender: 'male' },
    { id: 'mother', name: 'Ruth Pike', gender: 'female' },
    { id: 'stepmother', name: 'Joan Hale', gender: 'female' },
    { id: 'stepfather', name: 'Colin Pike', gender: 'male' },
    { id: 'stepmother-ex', name: 'Neil Avery', gender: 'male' },
    { id: 'sister', name: 'Nell Hale', gender: 'female' },
    { id: 'half-brother', name: 'Toby Hale', gender: 'male' },
    { id: 'half-sister', name: 'Iris Pike', gender: 'female' },
    { id: 'stepbrother', name: 'Adam Avery', gender: 'male' },
    { id: 'stepsister', name: 'Vera Pike', gender: 'female' },
    { id: 'paternal-grandfather', name: 'Walter Hale', gender: 'male' },
    { id: 'paternal-grandmother', name: 'Ivy Hale', gender: 'female' },
    { id: 'maternal-grandfather', name: 'Frank Osborn', gender: 'male' },
    { id: 'maternal-grandmother', name: 'Nora Osborn', gender: 'female' },
  ],
  parents: [
    ['paternal-grandfather', 'father'],
    ['paternal-grandmother', 'father'],
    ['maternal-grandfather', 'mother'],
    ['maternal-grandmother', 'mother'],
    ['father', 'center'],
    ['mother', 'center'],
    ['father', 'sister'],
    ['mother', 'sister'],
    ['father', 'half-brother'],
    ['stepmother', 'half-brother'],
    ['mother', 'half-sister'],
    ['stepfather', 'half-sister'],
    ['stepmother', 'stepbrother'],
    ['stepmother-ex', 'stepbrother'],
    ['stepfather', 'stepsister'],
    ['stepfather', 'center', 'step'],
  ],
  partners: [
    ['father', 'mother', 'divorced'],
    ['father', 'stepmother', 'married'],
    ['mother', 'stepfather', 'married'],
    ['stepmother', 'stepmother-ex', 'divorced'],
    ['paternal-grandfather', 'paternal-grandmother', 'married'],
    ['maternal-grandfather', 'maternal-grandmother', 'married'],
  ],
});

/** Four generations, a friend and a colleague share one name, as do two groups. */
const duplicateNames = defineMap({
  id: 'duplicate-names',
  title: 'Duplicate names',
  people: [
    { id: 'center', name: 'John Hale', gender: 'male' },
    { id: 'father', name: 'John Hale', gender: 'male' },
    { id: 'grandfather', name: 'John Hale', gender: 'male' },
    { id: 'son', name: 'John Hale', gender: 'male' },
    { id: 'friend', name: 'John Hale', gender: 'male' },
    { id: 'colleague', name: 'John Hale', job: 'Accountant' },
  ],
  parents: [
    ['grandfather', 'father'],
    ['father', 'center'],
    ['center', 'son'],
  ],
  groups: [
    { id: 'friends', name: 'Friends', type: 'friends', members: ['friend'] },
    { id: 'work', name: 'Friends', type: 'work', members: ['colleague'] },
  ],
});

/**
 * The sister, the partner and a cousin also work with the person in the middle.
 * The first group of the colleague is not their primary one.
 */
const relativeColleague = defineMap({
  id: 'relative-colleague',
  title: 'Relatives who are colleagues',
  people: [
    { id: 'center', name: 'Robin Hale', job: 'Baker' },
    { id: 'father', name: 'Martin Hale', gender: 'male', job: 'Baker' },
    { id: 'uncle', name: 'Simon Hale', gender: 'male' },
    { id: 'grandmother', name: 'Ivy Hale', gender: 'female' },
    { id: 'sister', name: 'Nell Hale', gender: 'female', job: 'Baker' },
    { id: 'cousin', name: 'Adam Hale', gender: 'male', job: 'Driver' },
    { id: 'partner', name: 'Sam Ortley', job: 'Bookkeeper' },
    { id: 'colleague', name: 'Joan Pike', job: 'Shop manager' },
  ],
  parents: [
    ['grandmother', 'father'],
    ['grandmother', 'uncle'],
    ['father', 'center'],
    ['father', 'sister'],
    ['uncle', 'cousin'],
  ],
  partners: [['center', 'partner', 'partner']],
  groups: [
    {
      id: 'bakery',
      name: 'Hale’s Bakery',
      type: 'work',
      members: ['sister', 'cousin', 'partner', 'colleague'],
    },
    {
      id: 'choir',
      name: 'Choir',
      type: 'club',
      members: ['colleague', 'sister'],
    },
  ],
  primaryGroups: { colleague: 'choir' },
});

const deceasedPeople = defineMap({
  id: 'deceased-people',
  title: 'People who have died',
  people: [
    { id: 'center', name: 'Robin Hale' },
    {
      id: 'father',
      name: 'Martin Hale',
      gender: 'male',
      deceased: true,
      birthday: { year: 1948, month: 2, day: 29 },
      photoId: 'sample-arthur',
    },
    { id: 'mother', name: 'Ruth Hale', gender: 'female' },
    {
      id: 'grandfather',
      name: 'Walter Hale',
      gender: 'male',
      deceased: true,
    },
    { id: 'grandmother', name: 'Ivy Hale', gender: 'female', deceased: true },
    { id: 'partner', name: 'Sam Ortley', deceased: true },
    { id: 'sibling', name: 'Nell Hale', deceased: true },
    { id: 'friend', name: 'Joan Pike', deceased: true },
  ],
  parents: [
    ['grandfather', 'father'],
    ['grandmother', 'father'],
    ['father', 'center'],
    ['mother', 'center'],
    ['father', 'sibling'],
    ['mother', 'sibling'],
  ],
  partners: [
    ['grandfather', 'grandmother', 'married'],
    ['father', 'mother', 'widowed'],
    ['center', 'partner', 'widowed'],
  ],
  groups: [
    { id: 'friends', name: 'Friends', type: 'friends', members: ['friend'] },
  ],
});

/** Siblings without known parents, a former partner and a parent link of unknown type. */
const linkedSiblings = defineMap({
  id: 'linked-siblings',
  title: 'Siblings without known parents',
  people: [
    { id: 'center', name: 'Robin Hale' },
    { id: 'sister', name: 'Nell Hale', gender: 'female' },
    { id: 'brother', name: 'Toby Hale', gender: 'male' },
    { id: 'former-partner', name: 'Joan Pike', gender: 'female' },
    { id: 'partner', name: 'Sam Ortley' },
    { id: 'partner-sibling', name: 'Tess Ortley' },
    { id: 'child', name: 'Iris Pike', gender: 'female' },
  ],
  parents: [
    ['former-partner', 'child'],
    ['center', 'child', 'unknown'],
  ],
  partners: [
    ['center', 'former-partner', 'separated'],
    ['center', 'partner', 'partner'],
  ],
  siblings: [
    ['center', 'sister'],
    ['center', 'brother'],
    ['sister', 'brother'],
    ['partner', 'partner-sibling'],
  ],
});

/**
 * Letters the app's fonts do not contain. The browser falls back to a system font,
 * so exact widths differ between computers.
 */
const otherScripts = defineMap({
  id: 'other-scripts',
  title: 'Other scripts',
  people: [
    { id: 'center', name: 'ใจดี มีความสุข' },
    { id: 'mother', name: '山川 花子', gender: 'female' },
    { id: 'friend', name: 'نور الصباح' },
    { id: 'other', name: 'Robin 🌿' },
  ],
  parents: [['mother', 'center']],
  groups: [
    { id: 'friends', name: 'เพื่อน', type: 'friends', members: ['friend'] },
  ],
});

const LONG_WORD = 'Winterbottomshirehamptonfordinghamworthington';

/** Long names with and without places to break, up to the longest the model allows. */
const longNames = defineMap({
  id: 'long-names',
  title: 'A map with a title that is itself too long for a narrow window',
  people: [
    {
      id: 'center',
      name: 'Alexandria Wilhelmina Featherstonehaugh-Cholmondeley',
      nickname: 'Alexandria-Wilhelmina the Younger',
      job: 'Deputy Assistant Director of Regional Infrastructure Planning',
      workplace: 'The Royal Society for the Preservation of Very Long Names',
      location: 'Llanfairpwllgwyngyllgogerychwyrndrobwllllantysiliogogogoch',
    },
    { id: 'father', name: LONG_WORD, gender: 'male' },
    {
      id: 'mother',
      name: 'Maria del Carmen Fernandez de la Cruz y Santa Lucia del Monte',
      gender: 'female',
    },
    {
      id: 'grandmother',
      name: 'Name '.repeat(LIMITS.shortText / 5).trim(),
      gender: 'female',
    },
    { id: 'grandfather', name: 'W'.repeat(LIMITS.shortText), gender: 'male' },
    { id: 'sibling', name: 'Featherstonehaugh-Cholmondeley-Marjoribanks' },
    {
      id: 'partner',
      name: 'Ng O',
      customLabel: 'Partner in life, in business and on every long walk',
    },
    { id: 'child', name: 'Maximiliana-Josephine Hale' },
    { id: 'friend', name: 'Bartholomew Montgomery-Thistlewood-Ainsley III' },
  ],
  parents: [
    ['grandfather', 'mother'],
    ['grandmother', 'mother'],
    ['father', 'center'],
    ['mother', 'center'],
    ['father', 'sibling'],
    ['mother', 'sibling'],
    ['center', 'child'],
    ['partner', 'child'],
  ],
  partners: [
    ['father', 'mother', 'married'],
    ['center', 'partner', 'married'],
  ],
  groups: [
    {
      id: 'club',
      name: 'Friends of the Northern Counties Narrow Gauge Railway Association',
      type: 'club',
      members: ['friend', 'sibling'],
    },
    {
      id: 'other',
      name: LONG_WORD,
      type: 'other',
      members: ['friend'],
    },
  ],
});

const JOBS = [
  'Teacher',
  'Software developer',
  'Nurse',
  'Electrician',
  'Project manager',
  'Graphic designer',
  'Accountant',
];
const WORKPLACES = ['City Hospital', 'Northfield School', 'Alder & Sons'];
const LOCATIONS = ['Bristol', 'Newcastle upon Tyne', 'Leeds', 'Cardiff'];
const FACES = {
  female: ['clara', 'grace', 'laura', 'kate', 'susan', 'ella', 'lucy'],
  male: ['james', 'ben', 'daniel', 'robert', 'peter', 'oliver'],
};

/** Adds details by position. About half of the people have a photo. */
function withDetails(
  [id, name, gender, details]: DetailedPerson,
  index: number
): NewPerson {
  const faces = gender ? FACES[gender] : [];
  const hasPhoto = !details && faces.length > 0 && index % 3 > 0;
  return {
    id,
    name,
    location: LOCATIONS[index % LOCATIONS.length],
    ...(gender ? { gender } : {}),
    ...(hasPhoto ? { photoId: `sample-${faces[index % faces.length]}` } : {}),
    ...(index % 5 ? {} : { birthday: { month: (index % 12) + 1, day: 12 } }),
    ...(details ?? {
      job: JOBS[index % JOBS.length],
      ...(index % 2
        ? { workplace: WORKPLACES[index % WORKPLACES.length] }
        : {}),
    }),
  };
}

function numbered(prefix: string, count: number): readonly string[] {
  return Array.from({ length: count }, (_, index) => `${prefix}-${index + 1}`);
}

const SIXTY_PEOPLE: readonly DetailedPerson[] = [
  ['center', 'Robin Hale'],
  [
    'grandfather-1',
    'Walter Hale',
    'male',
    { photoId: 'sample-arthur', deceased: true },
  ],
  ['grandmother-1', 'Ivy Hale', 'female', { photoId: 'sample-edith' }],
  ['grandfather-2', 'Frank Osborn', 'male', { photoId: 'sample-harold' }],
  ['grandmother-2', 'Nora Osborn', 'female', { photoId: 'sample-margaret' }],
  ['father', 'Martin Hale', 'male'],
  ['mother', 'Ruth Hale', 'female'],
  ['sister', 'Nell Hale', 'female'],
  ['brother', 'Toby Hale', 'male'],
  ['sibling', 'Alex Hale'],
  ['partner', 'Sam Ortley'],
  ['partner-father', 'Victor Ortley', 'male'],
  ['partner-mother', 'Celia Ortley', 'female'],
  ['partner-sister', 'Tess Ortley', 'female'],
  ['partner-brother', 'Hugh Ortley', 'male'],
  ['daughter', 'Poppy Hale', 'female', { photoId: 'sample-mia' }],
  ['son', 'Jack Hale', 'male', {}],
  ['child', 'Charlie Hale', undefined, {}],
  ['uncle', 'Simon Hale', 'male'],
  ['aunt', 'Beth Osborn', 'female'],
  ['cousin-1', 'Adam Hale', 'male'],
  ['cousin-2', 'Vera Hale', 'female'],
  ['cousin-3', 'Rory Osborn'],
  ['niece', 'Lottie Hale', 'female', {}],
  ['nephew', 'Finn Hale', 'male', { photoId: 'sample-theo' }],
  ['sister-partner', 'Miles Barrow', 'male'],
  ['school-1', 'Amelia Stone', 'female'],
  ['school-2', 'Lewis Fairfax', 'male'],
  ['school-3', 'Rosie Kendall', 'female'],
  ['school-4', 'Owen Blake', 'male'],
  ['school-5', 'Phoebe Langley', 'female'],
  ['school-6', 'Isaac Thorne', 'male'],
  ['school-7', 'Megan Ashby', 'female'],
  ['work-1', 'Philippa Westbrook', 'female'],
  ['work-2', 'Dennis Crowe', 'male'],
  ['work-3', 'Anita Sharpe', 'female'],
  ['work-4', 'Gordon Millbank', 'male'],
  ['work-5', 'Tamsin Rowe', 'female'],
  ['work-6', 'Christopher Hathaway', 'male'],
  ['work-7', 'Leah Winters', 'female'],
  ['work-8', 'Howard Finch', 'male'],
  ['work-9', 'Imogen Pratt', 'female'],
  ['club-1', 'Russell Dean', 'male'],
  ['club-2', 'Cora Millward', 'female'],
  ['club-3', 'Stephen Garland', 'male'],
  ['club-4', 'Freya Norwood', 'female'],
  ['club-5', 'Alan Birch', 'male'],
  ['club-6', 'Denise Harrow', 'female'],
  ['street-1', 'Edwin Shaw', 'male'],
  ['street-2', 'Paula Greaves', 'female'],
  ['street-3', 'Marcus Tilley', 'male'],
  ['street-4', 'Yvonne Clarke', 'female'],
  ['street-5', 'Reginald Moss', 'male'],
  ['band-1', 'Jasper Quinn', 'male'],
  ['band-2', 'Bridget Vaughan', 'female'],
  ['band-3', 'Desmond Lark', 'male'],
  ['band-4', 'Esme Hollis', 'female'],
  ['band-5', 'Patrick Rudd', 'male'],
  ['other-1', 'Dr Judith Penrose', 'female'],
  ['other-2', 'Mr Bellamy', 'male'],
];

/** 26 people in the family, 32 in five groups and 2 without a group. */
const sixtyPeople = defineMap({
  id: 'sixty-people',
  title: 'Sixty people',
  page: { paper: 'a3', orientation: 'landscape' },
  people: SIXTY_PEOPLE.map(withDetails),
  parents: [
    ['grandfather-1', 'father'],
    ['grandmother-1', 'father'],
    ['grandfather-1', 'uncle'],
    ['grandmother-1', 'uncle'],
    ['grandfather-2', 'mother'],
    ['grandmother-2', 'mother'],
    ['grandfather-2', 'aunt'],
    ['grandmother-2', 'aunt'],
    ['father', 'center'],
    ['mother', 'center'],
    ['father', 'sister'],
    ['mother', 'sister'],
    ['father', 'brother'],
    ['mother', 'brother'],
    ['father', 'sibling'],
    ['mother', 'sibling'],
    ['partner-father', 'partner'],
    ['partner-mother', 'partner'],
    ['partner-father', 'partner-sister'],
    ['partner-mother', 'partner-sister'],
    ['partner-father', 'partner-brother'],
    ['partner-mother', 'partner-brother'],
    ['center', 'daughter'],
    ['partner', 'daughter'],
    ['center', 'son'],
    ['partner', 'son'],
    ['center', 'child', 'adoptive'],
    ['partner', 'child', 'adoptive'],
    ['uncle', 'cousin-1'],
    ['uncle', 'cousin-2'],
    ['aunt', 'cousin-3'],
    ['sister', 'niece'],
    ['sister-partner', 'niece'],
    ['sister', 'nephew'],
    ['sister-partner', 'nephew'],
  ],
  partners: [
    ['grandfather-1', 'grandmother-1', 'married'],
    ['grandfather-2', 'grandmother-2', 'married'],
    ['father', 'mother', 'married'],
    ['partner-father', 'partner-mother', 'married'],
    ['center', 'partner', 'married'],
    ['sister', 'sister-partner', 'partner'],
  ],
  groups: [
    {
      id: 'school',
      name: 'School friends',
      type: 'friends',
      members: numbered('school', 7),
    },
    {
      id: 'work',
      name: 'Northfield School',
      type: 'work',
      members: [...numbered('work', 9), 'sister', 'school-1'],
    },
    {
      id: 'club',
      name: 'Rowing club',
      type: 'club',
      members: [...numbered('club', 6), 'work-1', 'brother'],
    },
    {
      id: 'street',
      name: 'Neighbours',
      type: 'other',
      members: numbered('street', 5),
    },
    {
      id: 'band',
      name: 'Band',
      type: 'friends',
      members: [...numbered('band', 5), 'club-1', 'school-1'],
    },
  ],
});

/**
 * Maps every layout, rendering and print test should survive. For tests only.
 * Photos point to `SAMPLE_PHOTO_URLS`. Browser tests import this file rather than
 * the index, because Playwright cannot load the image URLs of `photos.ts`.
 */
export const FIXTURES = {
  sample: createSampleMap('sample'),
  onePerson,
  sixtyPeople,
  longNames,
  otherScripts,
  duplicateNames,
  oneKnownParent,
  linkedSiblings,
  remarriedParents,
  relativeColleague,
  deceasedPeople,
} as const satisfies Record<string, MapDocument>;
