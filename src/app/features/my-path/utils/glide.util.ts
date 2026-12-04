export interface Point {
  x: number;
  y: number;
}

export interface Offset {
  dx: number;
  dy: number;
}

/**
 * For cards that moved between two layouts, how far each one has to be pushed back to appear
 * where it was. Animating that offset to zero makes it glide into its new place (FLIP).
 */
export function glideOffsets(
  before: ReadonlyMap<string, Point>,
  after: ReadonlyMap<string, Point>
): Map<string, Offset> {
  const offsets = new Map<string, Offset>();
  for (const [id, to] of after) {
    const from = before.get(id);
    if (!from) continue;
    const dx = from.x - to.x;
    const dy = from.y - to.y;
    // Sub-pixel shifts from rounding aren't moves.
    if (Math.abs(dx) >= 1 || Math.abs(dy) >= 1) offsets.set(id, { dx, dy });
  }
  return offsets;
}
