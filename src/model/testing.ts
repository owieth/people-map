import { createMapDocument, type MapDocument } from '.';

export function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(deepFreeze);
  }
  return value;
}

type Step = (document: MapDocument) => MapDocument;

/** Applies operations to a new map. Every document is frozen, so a mutation throws. */
export function buildMap(...steps: Step[]): MapDocument {
  const start = createMapDocument({
    id: 'map',
    title: 'Test map',
    centerPerson: { id: 'center', name: 'Center' },
  });
  return applySteps(start, ...steps);
}

export function applySteps(
  document: MapDocument,
  ...steps: Step[]
): MapDocument {
  return steps.reduce(
    (current, step) => deepFreeze(step(current)),
    deepFreeze(document)
  );
}
