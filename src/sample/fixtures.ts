import { LIMITS, type MapDocument, type Person } from '@/model';
import { defineMap } from './define-map';
import { createSampleMap } from './sample-map';

type NewPerson = Omit<Person, 'order'>;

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

/** Both parents divorced and married again: half- and step-siblings on both sides. */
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

/** Three generations and a friend share one name. */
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

/** The sister, the partner and a cousin also work with the person in the middle. */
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
    { id: 'child', name: 'สมชาย ใจดีมีความสุขทุกวัน' },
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
const FACES = ['clara', 'james', 'helen', 'ben', 'kate', 'george', 'edith'];

/** Adds believable details by position. Every third person has no photo. */
function withDetails(person: NewPerson, index: number): NewPerson {
  return {
    job: JOBS[index % JOBS.length],
    location: LOCATIONS[index % LOCATIONS.length],
    ...(index % 2 ? { workplace: WORKPLACES[index % WORKPLACES.length] } : {}),
    ...(index % 3 ? { photoId: `sample-${FACES[index % FACES.length]}` } : {}),
    ...(index % 5 ? {} : { birthday: { month: (index % 12) + 1, day: 12 } }),
    ...person,
  };
}

function numbered(prefix: string, count: number): readonly string[] {
  return Array.from({ length: count }, (_, index) => `${prefix}-${index + 1}`);
}

/** A full map: 26 relatives, 32 people in five groups and 2 without a group. */
const sixtyPeople = defineMap({
  id: 'sixty-people',
  title: 'Sixty people',
  page: { paper: 'a3', orientation: 'landscape' },
  people: [
    { id: 'center', name: 'Robin Hale' },
    { id: 'grandfather-1', name: 'Walter Hale', gender: 'male' as const },
    { id: 'grandmother-1', name: 'Ivy Hale', gender: 'female' as const },
    { id: 'grandfather-2', name: 'Frank Osborn', gender: 'male' as const },
    { id: 'grandmother-2', name: 'Nora Osborn', gender: 'female' as const },
    { id: 'father', name: 'Martin Hale', gender: 'male' as const },
    { id: 'mother', name: 'Ruth Hale', gender: 'female' as const },
    { id: 'sister', name: 'Nell Hale', gender: 'female' as const },
    { id: 'brother', name: 'Toby Hale', gender: 'male' as const },
    { id: 'sibling', name: 'Alex Hale' },
    { id: 'partner', name: 'Sam Ortley' },
    { id: 'partner-father', name: 'Victor Ortley', gender: 'male' as const },
    { id: 'partner-mother', name: 'Celia Ortley', gender: 'female' as const },
    { id: 'partner-sister', name: 'Tess Ortley', gender: 'female' as const },
    { id: 'partner-brother', name: 'Hugh Ortley', gender: 'male' as const },
    { id: 'daughter', name: 'Poppy Hale', gender: 'female' as const },
    { id: 'son', name: 'Jack Hale', gender: 'male' as const },
    { id: 'child', name: 'Charlie Hale' },
    { id: 'uncle', name: 'Simon Hale', gender: 'male' as const },
    { id: 'aunt', name: 'Beth Osborn', gender: 'female' as const },
    { id: 'cousin-1', name: 'Adam Hale', gender: 'male' as const },
    { id: 'cousin-2', name: 'Vera Hale', gender: 'female' as const },
    { id: 'cousin-3', name: 'Rory Osborn' },
    { id: 'niece', name: 'Lottie Hale', gender: 'female' as const },
    { id: 'nephew', name: 'Finn Hale', gender: 'male' as const },
    { id: 'sister-partner', name: 'Miles Barrow', gender: 'male' as const },
    { id: 'school-1', name: 'Amelia Stone' },
    { id: 'school-2', name: 'Lewis Fairfax' },
    { id: 'school-3', name: 'Rosie Kendall' },
    { id: 'school-4', name: 'Owen Blake' },
    { id: 'school-5', name: 'Phoebe Langley' },
    { id: 'school-6', name: 'Isaac Thorne' },
    { id: 'school-7', name: 'Megan Ashby' },
    { id: 'work-1', name: 'Philippa Westbrook' },
    { id: 'work-2', name: 'Dennis Crowe' },
    { id: 'work-3', name: 'Anita Sharpe' },
    { id: 'work-4', name: 'Gordon Mills' },
    { id: 'work-5', name: 'Tamsin Rowe' },
    { id: 'work-6', name: 'Christopher Hathaway' },
    { id: 'work-7', name: 'Leah Winters' },
    { id: 'work-8', name: 'Howard Finch' },
    { id: 'work-9', name: 'Imogen Pratt' },
    { id: 'club-1', name: 'Russell Dean' },
    { id: 'club-2', name: 'Cora Millward' },
    { id: 'club-3', name: 'Stephen Garland' },
    { id: 'club-4', name: 'Freya Norwood' },
    { id: 'club-5', name: 'Alan Birch' },
    { id: 'club-6', name: 'Denise Harrow' },
    { id: 'street-1', name: 'Edwin Shaw' },
    { id: 'street-2', name: 'Paula Greaves' },
    { id: 'street-3', name: 'Marcus Tilley' },
    { id: 'street-4', name: 'Yvonne Clarke' },
    { id: 'street-5', name: 'Reginald Moss' },
    { id: 'band-1', name: 'Jasper Quinn' },
    { id: 'band-2', name: 'Bridget Vaughan' },
    { id: 'band-3', name: 'Desmond Lark' },
    { id: 'band-4', name: 'Esme Hollis' },
    { id: 'band-5', name: 'Patrick Rudd' },
    { id: 'other-1', name: 'Dr Judith Penrose' },
    { id: 'other-2', name: 'Mr Bellamy' },
  ].map(withDetails),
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
  duplicateNames,
  oneKnownParent,
  remarriedParents,
  relativeColleague,
  deceasedPeople,
} as const satisfies Record<string, MapDocument>;
