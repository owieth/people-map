import type { MapDocument, PersonId } from '@/model';

/**
 * The text under each name, such as "Maternal grandmother". A custom label is
 * already applied. The centre person and people without a relationship have no entry.
 */
export type RelationshipLabels = ReadonlyMap<PersonId, string>;

export type DeriveRelationshipLabels = (
  document: MapDocument
) => RelationshipLabels;
