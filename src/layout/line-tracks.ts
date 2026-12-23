/** What one connector needs from the gap between two rows. */
export interface GapLine {
  readonly id: string;
  /** Where it enters the gap from above and leaves it below. */
  readonly above: readonly number[];
  readonly below: readonly number[];
}

function span({ above, below }: GapLine): readonly [number, number] {
  const all = [...above, ...below];
  return [Math.min(...all), Math.max(...all)];
}

export function isStraight(line: GapLine): boolean {
  const [from, to] = span(line);
  return to - from < 0.01;
}

/** How often two lines cross when the first runs higher. */
function countCrossings(upper: GapLine, lower: GapLine): number {
  const inside = (line: GapLine) => {
    const [from, to] = span(line);
    return (x: number) => x > from && x < to;
  };
  return (
    upper.below.filter(inside(lower)).length +
    lower.above.filter(inside(upper)).length
  );
}

/**
 * Gives every line with a horizontal part a track, numbered from the top. Lines
 * share a track only when they are at least `clearance` apart.
 */
export function assignTracks(
  lines: readonly GapLine[],
  clearance: number
): { readonly tracks: ReadonlyMap<string, number>; readonly count: number } {
  const bent = lines
    .filter(line => !isStraight(line))
    .sort((a, b) => span(a)[0] - span(b)[0] || (a.id < b.id ? -1 : 1));

  const order: GapLine[] = [];
  for (const line of bent) {
    let best = { crossings: Infinity, position: 0 };
    for (let position = 0; position <= order.length; position += 1) {
      const crossings = order.reduce(
        (sum, other, index) =>
          sum +
          (index < position
            ? countCrossings(other, line)
            : countCrossings(line, other)),
        0
      );
      if (crossings < best.crossings) best = { crossings, position };
    }
    order.splice(best.position, 0, line);
  }

  const tracks = new Map<string, number>();
  let count = 0;
  order.forEach((line, index) => {
    const [from, to] = span(line);
    const blocking = order.slice(0, index).filter(other => {
      const [otherFrom, otherTo] = span(other);
      return from < otherTo + clearance && otherFrom < to + clearance;
    });
    const track = Math.max(
      0,
      ...blocking.map(other => (tracks.get(other.id) ?? 0) + 1)
    );
    tracks.set(line.id, track);
    count = Math.max(count, track + 1);
  });
  return { tracks, count };
}
