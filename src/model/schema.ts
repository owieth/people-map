import { z } from 'zod';
import { isRealBirthday } from './birthday';
import { LIMITS } from './limits';
import {
  type Birthday,
  DETAIL_KEYS,
  GENDERS,
  type Group,
  GROUP_TYPES,
  type MapDocument,
  type Membership,
  ORIENTATIONS,
  type PageSettings,
  PAPERS,
  PARENT_LINK_TYPES,
  type ParentLink,
  PARTNER_LINK_TYPES,
  type PartnerLink,
  type Person,
  SCHEMA_VERSION,
  type SiblingLink,
} from './types';

// Zod otherwise compiles code at run time, which a content security policy reports.
z.config({ jitless: true });

type Schema<T> = z.ZodType<T, unknown>;

// Control characters and lone surrogates would break the SVG and its exports.
const CONTROL_CHARACTERS =
  /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\ufffe\uffff]/g;

function cleanNote(text: string): string {
  return text
    .toWellFormed()
    .replace(/\r\n?/g, '\n')
    .replace(CONTROL_CHARACTERS, '');
}

function cleanLine(text: string): string {
  return cleanNote(text).replace(/[\n\t\u2028\u2029]+/g, ' ');
}

// Spaces and invisible characters alone would show as nothing.
function isVisible(text: string): boolean {
  return /[^\s\p{Default_Ignorable_Code_Point}]/u.test(text);
}

const id = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/, 'Invalid id');
const line = z.string().overwrite(cleanLine).max(LIMITS.shortText, 'Too long');
const requiredLine = line.refine(isVisible, 'Required');
const note = z.string().overwrite(cleanNote).max(LIMITS.note, 'Too long');
const order = z.int().min(0).max(LIMITS.order);

function dropEmptyFields<T extends object>(value: T): T {
  const entries = Object.entries(value).filter(
    ([, field]) =>
      field !== undefined && (typeof field !== 'string' || isVisible(field))
  );
  return Object.fromEntries(entries) as T;
}

const birthdaySchema: Schema<Birthday> = z
  .object({ year: z.int().optional(), month: z.int(), day: z.int() })
  .refine(isRealBirthday, 'Not a real date')
  .transform(dropEmptyFields);

export const personSchema: Schema<Person> = z
  .object({
    id,
    name: requiredLine,
    order,
    nickname: line.optional(),
    photoId: id.optional(),
    birthday: birthdaySchema.optional(),
    job: line.optional(),
    workplace: line.optional(),
    location: line.optional(),
    note: note.optional(),
    customLabel: line.optional(),
    deceased: z.boolean().optional(),
    gender: z.enum(GENDERS).optional(),
  })
  .transform(dropEmptyFields);

export const parentLinkSchema: Schema<ParentLink> = z.object({
  id,
  parentId: id,
  childId: id,
  type: z.enum(PARENT_LINK_TYPES),
});

export const partnerLinkSchema: Schema<PartnerLink> = z.object({
  id,
  personIds: z.tuple([id, id]),
  type: z.enum(PARTNER_LINK_TYPES),
});

export const siblingLinkSchema: Schema<SiblingLink> = z.object({
  id,
  personIds: z.tuple([id, id]),
});

export const groupSchema: Schema<Group> = z.object({
  id,
  name: requiredLine,
  type: z.enum(GROUP_TYPES),
  order,
});

export const membershipSchema: Schema<Membership> = z.object({
  personId: id,
  groupId: id,
  primary: z.boolean(),
});

export const pageSettingsSchema: Schema<PageSettings> = z.object({
  paper: z.enum(PAPERS),
  orientation: z.enum(ORIENTATIONS),
  visibleDetails: z
    .array(z.enum(DETAIL_KEYS))
    .max(DETAIL_KEYS.length)
    .refine(keys => new Set(keys).size === keys.length, 'Listed twice'),
});

export const titleSchema: Schema<string> = requiredLine;

export const revisionSchema: Schema<number> = z
  .int()
  .min(0)
  .max(LIMITS.revision);

export const mapDocumentSchema: Schema<MapDocument> = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  id,
  title: titleSchema,
  centerPersonId: id,
  revision: revisionSchema,
  page: pageSettingsSchema,
  people: z.array(personSchema).max(LIMITS.people),
  parentLinks: z.array(parentLinkSchema).max(LIMITS.links),
  partnerLinks: z.array(partnerLinkSchema).max(LIMITS.links),
  siblingLinks: z.array(siblingLinkSchema).max(LIMITS.links),
  groups: z.array(groupSchema).max(LIMITS.groups),
  memberships: z.array(membershipSchema).max(LIMITS.memberships),
});
