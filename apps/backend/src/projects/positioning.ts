/**
 * Fractional ordering for drag and drop: a task dropped between two neighbours takes the midpoint of their
 * positions, so a move writes one row. When repeated halving exhausts float precision the column is rebalanced.
 */
export const POSITION_STEP = 1024;
export const MIN_POSITION_GAP = 1e-6;

/**
 * Position strictly between `prev` (the task above) and `next` (the task below); either may be absent at the top or
 * bottom of a column. Returns null when the gap is too small to split and the column must be rebalanced first.
 */
export function positionBetween(prev: number | null, next: number | null): number | null {
  if (prev === null && next === null) return POSITION_STEP;
  if (prev === null) return next! - POSITION_STEP;
  if (next === null) return prev + POSITION_STEP;
  if (next - prev <= MIN_POSITION_GAP) return null;
  const mid = (prev + next) / 2;
  // Guard against midpoints that round onto a neighbour.
  return mid > prev && mid < next ? mid : null;
}

/** Evenly spaced positions for `count` tasks, in their current order. */
export function rebalancedPositions(count: number): number[] {
  return Array.from({ length: count }, (_, i) => (i + 1) * POSITION_STEP);
}

/** Position for a task appended to the bottom of a column whose last task is at `last`. */
export function positionAtEnd(last: number | null): number {
  return positionBetween(last, null)!;
}
