import { assertRules } from '../rules';
import {
  mapDocumentSchema,
  pageSettingsSchema,
  revisionSchema,
  titleSchema,
} from '../schema';
import {
  type MapDocument,
  type MapId,
  type PageSettings,
  SCHEMA_VERSION,
} from '../types';
import type { NewPerson } from './people';
import { validate } from './validate';

export const DEFAULT_PAGE_SETTINGS: PageSettings = {
  paper: 'a4',
  orientation: 'landscape',
  visibleDetails: ['nickname', 'job', 'workplace', 'location', 'groups'],
};

export interface NewMap {
  readonly id: MapId;
  readonly title: string;
  readonly centerPerson: NewPerson;
}

export function createMapDocument({
  id,
  title,
  centerPerson,
}: NewMap): MapDocument {
  return assertRules(
    validate(mapDocumentSchema, {
      schemaVersion: SCHEMA_VERSION,
      id,
      title,
      centerPersonId: centerPerson.id,
      revision: 0,
      page: DEFAULT_PAGE_SETTINGS,
      people: [{ ...centerPerson, order: 0 }],
      parentLinks: [],
      partnerLinks: [],
      siblingLinks: [],
      groups: [],
      memberships: [],
    })
  );
}

export function renameMap(document: MapDocument, title: string): MapDocument {
  return { ...document, title: validate(titleSchema, title) };
}

export function updatePageSettings(
  document: MapDocument,
  changes: Partial<PageSettings>
): MapDocument {
  return {
    ...document,
    page: validate(pageSettingsSchema, { ...document.page, ...changes }),
  };
}

/** For storage after a save, and for undo, which restores older documents. */
export function withRevision(
  document: MapDocument,
  revision: number
): MapDocument {
  return { ...document, revision: validate(revisionSchema, revision) };
}
