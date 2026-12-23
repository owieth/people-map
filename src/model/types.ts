export const SCHEMA_VERSION = 1;

export type MapId = string;
export type PersonId = string;
export type PhotoId = string;
export type LinkId = string;
export type GroupId = string;

export const GENDERS = ['female', 'male', 'unspecified'] as const;
export type Gender = (typeof GENDERS)[number];

export const PARENT_LINK_TYPES = [
  'biological',
  'adoptive',
  'step',
  'unknown',
] as const;
export type ParentLinkType = (typeof PARENT_LINK_TYPES)[number];

export const PARTNER_LINK_TYPES = [
  'partner',
  'married',
  'separated',
  'divorced',
  'widowed',
] as const;
export type PartnerLinkType = (typeof PARTNER_LINK_TYPES)[number];

export const GROUP_TYPES = ['friends', 'work', 'club', 'other'] as const;
export type GroupType = (typeof GROUP_TYPES)[number];

export const PAPERS = ['a4', 'a3'] as const;
export type Paper = (typeof PAPERS)[number];

export const ORIENTATIONS = ['portrait', 'landscape'] as const;
export type Orientation = (typeof ORIENTATIONS)[number];

/** Card details a user can hide. Photo, name and relationship always show. */
export const DETAIL_KEYS = [
  'nickname',
  'job',
  'workplace',
  'location',
  'birthday',
  'groups',
] as const;
export type DetailKey = (typeof DETAIL_KEYS)[number];

export interface Birthday {
  readonly year?: number;
  /** 1 to 12 */
  readonly month: number;
  readonly day: number;
}

export interface Person {
  readonly id: PersonId;
  readonly name: string;
  /** Position among everyone on the map; ties are broken by id. */
  readonly order: number;
  readonly nickname?: string;
  readonly photoId?: PhotoId;
  readonly birthday?: Birthday;
  readonly job?: string;
  readonly workplace?: string;
  readonly location?: string;
  readonly note?: string;
  /** Replaces the relationship worked out from the links. */
  readonly customLabel?: string;
  readonly deceased?: boolean;
  readonly gender?: Gender;
}

export interface ParentLink {
  readonly id: LinkId;
  readonly parentId: PersonId;
  readonly childId: PersonId;
  readonly type: ParentLinkType;
}

export interface PartnerLink {
  readonly id: LinkId;
  readonly personIds: readonly [PersonId, PersonId];
  readonly type: PartnerLinkType;
}

/**
 * Joins siblings whose shared parents are not on the map. Read siblings through
 * `FamilyIndex.siblingsOf`, which also covers shared parents. Link a new sibling
 * to everyone in `linkedSiblingsOf`, so removing one person does not split them.
 */
export interface SiblingLink {
  readonly id: LinkId;
  readonly personIds: readonly [PersonId, PersonId];
}

export interface Group {
  readonly id: GroupId;
  readonly name: string;
  readonly type: GroupType;
  readonly order: number;
}

export interface Membership {
  readonly personId: PersonId;
  readonly groupId: GroupId;
  /** Exactly one membership per person is primary. */
  readonly primary: boolean;
}

export interface PageSettings {
  readonly paper: Paper;
  readonly orientation: Orientation;
  readonly visibleDetails: readonly DetailKey[];
}

/** Plain JSON. The order of the lists carries no meaning. */
export interface MapDocument {
  readonly schemaVersion: typeof SCHEMA_VERSION;
  readonly id: MapId;
  readonly title: string;
  readonly centerPersonId: PersonId;
  /**
   * Raised by storage on each save; an import starts again at 0. Operations never
   * change it, so undo must put the last saved revision on the restored document
   * with `withRevision`.
   */
  readonly revision: number;
  readonly page: PageSettings;
  readonly people: readonly Person[];
  readonly parentLinks: readonly ParentLink[];
  readonly partnerLinks: readonly PartnerLink[];
  readonly siblingLinks: readonly SiblingLink[];
  readonly groups: readonly Group[];
  readonly memberships: readonly Membership[];
}
