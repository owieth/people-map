import { LIMITS } from './limits';

export interface Ordered {
  readonly id: string;
  readonly order: number;
}

/** Sorts people or groups the same way everywhere, whatever their list order. */
export function compareByOrder(a: Ordered, b: Ordered): number {
  if (a.order !== b.order) return a.order - b.order;
  if (a.id === b.id) return 0;
  return a.id < b.id ? -1 : 1;
}

/** Gives the new item the last place, renumbering first if the orders ran out. */
export function appendOrdered<T extends Ordered>(
  items: readonly T[],
  create: (order: number) => T
): readonly T[] {
  const highest = items.reduce((max, item) => Math.max(max, item.order), -1);
  if (highest < LIMITS.order) return [...items, create(highest + 1)];
  const rank = new Map(
    items.toSorted(compareByOrder).map((item, index) => [item.id, index])
  );
  const renumbered = items.map(item => ({
    ...item,
    order: rank.get(item.id) ?? item.order,
  }));
  return [...renumbered, create(items.length)];
}
