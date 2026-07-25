/**
 * Fractional-rank ordering: siblings within a column keep a sparse integer
 * `order`. Inserting between two siblings averages their ranks, so a single
 * drag only needs to update the moved task's row, never its neighbors'.
 */
export const RANK_GAP = 1000;

/** Smallest gap between two ranks before they're considered "converged". */
const MIN_GAP = 1e-6;

type Ranked = { order: number };

/**
 * Computes the rank for a task inserted at `insertIndex` among `siblings`
 * (siblings must already be sorted ascending by `order`, and must NOT
 * include the task being moved/inserted).
 */
export function computeOrder(siblings: Ranked[], insertIndex: number): number {
  if (siblings.length === 0) return RANK_GAP;

  const index = Math.max(0, Math.min(insertIndex, siblings.length));

  if (index === 0) return siblings[0].order - RANK_GAP;
  if (index === siblings.length) return siblings[siblings.length - 1].order + RANK_GAP;

  return (siblings[index - 1].order + siblings[index].order) / 2;
}

/** True when two adjacent ranks are too close to reliably split further. */
export function needsRenumber(siblings: Ranked[]): boolean {
  for (let i = 1; i < siblings.length; i++) {
    if (siblings[i].order - siblings[i - 1].order < MIN_GAP) return true;
  }
  return false;
}

/** Reassigns fresh, evenly-spaced ranks to an ordered list of siblings. */
export function renumberColumn<T extends Ranked>(siblings: T[]): T[] {
  return siblings.map((item, index) => ({ ...item, order: (index + 1) * RANK_GAP }));
}
