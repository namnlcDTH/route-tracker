import type { ViewerSnapshot } from './snapshot';

const RANK: Record<ViewerSnapshot['status'], number> = { planned: 0, active: 1, finished: 2 };

export const rank = (status: ViewerSnapshot['status']): number => RANK[status];

/** Trip status only moves forward: ignore late snapshots with a lower status. */
export function applySnapshot(prev: ViewerSnapshot, next: ViewerSnapshot): ViewerSnapshot {
  return rank(next.status) < rank(prev.status) ? prev : next;
}
