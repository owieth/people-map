import {
  createMapDocument,
  LIMITS,
  type MapDocument,
  type MapId,
} from '@/model';

const TITLE_SUFFIX = '’s map';

/** Leaves room for the title made from the name. */
export const MAX_NAME_LENGTH = LIMITS.shortText - TITLE_SUFFIX.length;

export const mapHref = (mapId: MapId) => `/?map=${mapId}`;

/** Throws a `ModelError` when the name is empty. */
export function newMapFor(name: string): MapDocument {
  const trimmed = name.trim();
  return createMapDocument({
    id: crypto.randomUUID(),
    title: `${trimmed}${TITLE_SUFFIX}`,
    centerPerson: { id: crypto.randomUUID(), name: trimmed },
  });
}
