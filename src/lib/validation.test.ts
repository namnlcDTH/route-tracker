import { describe, expect, it } from 'vitest';
import { createTripBody, positionsBody } from './validation';

const stop = (name: string) => ({ name, lat: 10, lng: 106, plannedDwellMin: 0 });

describe('createTripBody', () => {
  it('hợp lệ', () => {
    const r = createTripBody.safeParse({ title: 'Đi Pleiku', stops: [stop('A'), stop('B')] });
    expect(r.success).toBe(true);
  });
  it('cần ít nhất 2 điểm và tối đa 25', () => {
    expect(createTripBody.safeParse({ title: 'x', stops: [stop('A')] }).success).toBe(false);
    const many = Array.from({ length: 26 }, (_, i) => stop(`P${i}`));
    expect(createTripBody.safeParse({ title: 'x', stops: many }).success).toBe(false);
  });
  it('từ chối toạ độ ngoài phạm vi', () => {
    const bad = { title: 'x', stops: [stop('A'), { ...stop('B'), lat: 91 }] };
    expect(createTripBody.safeParse(bad).success).toBe(false);
  });
});

describe('positionsBody', () => {
  const p = { lat: 10, lng: 106, speedMps: null, heading: null, accuracyM: 5, recordedAt: '2026-12-01T00:00:00.000Z' };
  it('hợp lệ', () => {
    expect(positionsBody.safeParse({ positions: [p] }).success).toBe(true);
  });
  it('tối đa 50 điểm mỗi lô', () => {
    expect(positionsBody.safeParse({ positions: Array(51).fill(p) }).success).toBe(false);
  });
  it('recordedAt phải là ISO datetime', () => {
    expect(positionsBody.safeParse({ positions: [{ ...p, recordedAt: 'hôm qua' }] }).success).toBe(false);
  });
});
