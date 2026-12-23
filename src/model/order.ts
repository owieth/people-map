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

export function nextOrder(items: readonly Ordered[]): number {
  const highest = items.reduce((max, item) => Math.max(max, item.order), -1);
  return Math.min(highest + 1, LIMITS.order);
}
