/** Generous for real maps, small enough to stop a hostile file. */
export const LIMITS = {
  people: 1000,
  links: 5000,
  groups: 200,
  memberships: 5000,
  shortText: 200,
  note: 5000,
  order: 1_000_000,
  revision: 1_000_000_000,
} as const;
