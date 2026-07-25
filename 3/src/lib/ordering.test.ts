import { describe, expect, it } from 'vitest';
import { computeOrder, needsRenumber, renumberColumn } from './ordering';

describe('computeOrder', () => {
  it('returns a base rank for an empty column', () => {
    expect(computeOrder([], 0)).toBe(1000);
  });

  it('inserts before the first sibling', () => {
    const siblings = [{ order: 1000 }, { order: 2000 }];
    expect(computeOrder(siblings, 0)).toBeLessThan(1000);
  });

  it('inserts after the last sibling', () => {
    const siblings = [{ order: 1000 }, { order: 2000 }];
    expect(computeOrder(siblings, 2)).toBeGreaterThan(2000);
  });

  it('inserts strictly between two neighbors', () => {
    const siblings = [{ order: 1000 }, { order: 2000 }];
    const result = computeOrder(siblings, 1);
    expect(result).toBeGreaterThan(1000);
    expect(result).toBeLessThan(2000);
  });

  it('clamps an out-of-range index to the nearest edge', () => {
    const siblings = [{ order: 1000 }];
    expect(computeOrder(siblings, 99)).toBeGreaterThan(1000);
    expect(computeOrder(siblings, -5)).toBeLessThan(1000);
  });
});

describe('needsRenumber', () => {
  it('is false for well-spaced siblings', () => {
    expect(needsRenumber([{ order: 1000 }, { order: 2000 }])).toBe(false);
  });

  it('is true once two ranks converge', () => {
    expect(needsRenumber([{ order: 1000 }, { order: 1000.0000001 }])).toBe(true);
  });
});

describe('renumberColumn', () => {
  it('reassigns evenly-spaced ranks preserving order and other fields', () => {
    const siblings = [
      { id: 'a', order: 1000.1 },
      { id: 'b', order: 1000.2 },
      { id: 'c', order: 1000.3 },
    ];
    const result = renumberColumn(siblings);
    expect(result.map((t) => t.id)).toEqual(['a', 'b', 'c']);
    expect(result.map((t) => t.order)).toEqual([1000, 2000, 3000]);
  });
});
