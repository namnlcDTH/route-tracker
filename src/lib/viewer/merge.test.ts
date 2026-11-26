import { describe, expect, it } from 'vitest';
import { applySnapshot, rank } from './merge';
import type { ViewerSnapshot } from './snapshot';

const snap = (status: ViewerSnapshot['status'], tag: string) => ({ status, title: tag }) as unknown as ViewerSnapshot;

describe('applySnapshot', () => {
  it('ranks planned < active < finished', () => {
    expect(rank('planned')).toBeLessThan(rank('active'));
    expect(rank('active')).toBeLessThan(rank('finished'));
  });
  it('keeps finished when a late active snapshot arrives', () => {
    const prev = snap('finished', 'a');
    expect(applySnapshot(prev, snap('active', 'b'))).toBe(prev);
  });
  it('moves from active to finished', () => {
    const next = snap('finished', 'b');
    expect(applySnapshot(snap('active', 'a'), next)).toBe(next);
  });
  it('takes the newer snapshot at the same status', () => {
    const next = snap('active', 'b');
    expect(applySnapshot(snap('active', 'a'), next)).toBe(next);
  });
});
