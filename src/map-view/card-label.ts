import type { CardLayout, ClusterLayout, TextRole } from '@/layout';

const SPOKEN_SEPARATELY: ReadonlySet<TextRole> = new Set([
  'name',
  'relationship',
  'initials',
]);

/** What a screen reader says for a card: the full name first, then what it shows. */
export function describeCard(card: CardLayout, cluster?: ClusterLayout) {
  const details = new Map<TextRole, string>();
  for (const { role, text } of card.lines) {
    if (SPOKEN_SEPARATELY.has(role)) continue;
    const start = details.get(role);
    details.set(role, start ? `${start} ${text}` : text);
  }
  return [
    card.name,
    card.relationship,
    card.isDeceased ? 'deceased' : undefined,
    ...details.values(),
    cluster?.name,
  ]
    .filter(Boolean)
    .join(', ');
}
