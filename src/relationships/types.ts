import type { MapDocument, PersonId } from '@/model';

/**
 * The text under each name, such as "Maternal grandmother". A custom label always
 * wins. Without one, the centre person and people who are not related have no entry.
 */
export type RelationshipLabels = ReadonlyMap<PersonId, string>;

export type DeriveRelationshipLabels = (
  document: MapDocument
) => RelationshipLabels;
