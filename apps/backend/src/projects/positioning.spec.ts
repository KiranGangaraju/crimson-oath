import { MIN_POSITION_GAP, POSITION_STEP, positionAtEnd, positionBetween, rebalancedPositions } from './positioning';

describe('fractional positioning', () => {
  it('starts an empty column at one step', () => {
    expect(positionBetween(null, null)).toBe(POSITION_STEP);
    expect(positionAtEnd(null)).toBe(POSITION_STEP);
  });

  it('places tasks at the top and bottom of a column', () => {
    expect(positionBetween(null, 1024)).toBe(0);
    expect(positionBetween(2048, null)).toBe(3072);
    expect(positionAtEnd(5000)).toBe(5000 + POSITION_STEP);
  });

  it('takes the midpoint between two neighbours', () => {
    expect(positionBetween(1024, 2048)).toBe(1536);
    expect(positionBetween(-10, 10)).toBe(0);
  });

  it('keeps strict ordering across many inserts at the same spot', () => {
    let prev = 1024;
    const next = 2048;
    for (let i = 0; i < 30; i++) {
      const mid = positionBetween(prev, next);
      expect(mid).not.toBeNull();
      expect(mid!).toBeGreaterThan(prev);
      expect(mid!).toBeLessThan(next);
      prev = mid!;
    }
  });

  it('asks for a rebalance when the gap is exhausted or the neighbours tie', () => {
    expect(positionBetween(1, 1 + MIN_POSITION_GAP / 2)).toBeNull();
    expect(positionBetween(5, 5)).toBeNull();
    expect(positionBetween(1e15, 1e15 + 0.125)).toBeNull();
  });

  it('rebalances a column into evenly spaced positions', () => {
    expect(rebalancedPositions(0)).toEqual([]);
    expect(rebalancedPositions(3)).toEqual([1024, 2048, 3072]);
  });
});
