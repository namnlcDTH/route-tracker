import { describe, expect, it } from 'vitest';
import type { Maneuver } from '@/lib/routing/types';
import { createAnnouncer, type AnnounceInput } from './announcer';

const turn: Maneuver = { at: 5, type: 'turn', modifier: 'right', name: 'Lê Lợi' };
const turn2: Maneuver = { at: 9, type: 'turn', modifier: 'left', name: 'Hai Bà Trưng' };
const input = (distanceM: number, x: Partial<AnnounceInput> = {}): AnnounceInput => ({
  next: turn,
  distanceM,
  speedKmh: 30,
  offRoute: false,
  ...x,
});

describe('createAnnouncer', () => {
  it('trong phố: đọc xa (500 m), gần (150 m), ngay (30 m), mỗi mốc một lần', () => {
    const a = createAnnouncer();
    expect(a.update(input(600))).toBeNull();
    expect(a.update(input(480))).toBe('far');
    expect(a.update(input(470))).toBeNull();
    expect(a.update(input(140))).toBe('near');
    expect(a.update(input(100))).toBeNull();
    expect(a.update(input(25))).toBe('now');
    expect(a.update(input(10))).toBeNull();
  });

  it('cao tốc (≥ 70 km/h): mốc xa 2 km, gần 500 m, ngay 80 m', () => {
    const a = createAnnouncer();
    expect(a.update(input(2100, { speedKmh: 90 }))).toBeNull();
    expect(a.update(input(1900, { speedKmh: 90 }))).toBe('far');
    expect(a.update(input(450, { speedKmh: 90 }))).toBe('near');
    expect(a.update(input(70, { speedKmh: 90 }))).toBe('now');
  });

  it('bắt đầu khi đã ở gần → đọc mốc gần, bỏ mốc xa', () => {
    const a = createAnnouncer();
    expect(a.update(input(100))).toBe('near');
    expect(a.update(input(120))).toBeNull();
  });

  it('GPS nhảy lùi không đọc lại', () => {
    const a = createAnnouncer();
    expect(a.update(input(130))).toBe('near');
    expect(a.update(input(160))).toBeNull();
    expect(a.update(input(140))).toBeNull();
  });

  it('chuyển sang thao tác mới thì đọc lại từ đầu', () => {
    const a = createAnnouncer();
    expect(a.update(input(20))).toBe('now');
    expect(a.update(input(400, { next: turn2 }))).toBe('far');
  });

  it('lệch tuyến thì im lặng và không đánh dấu đã đọc', () => {
    const a = createAnnouncer();
    expect(a.update(input(140, { offRoute: true }))).toBeNull();
    expect(a.update(input(140))).toBe('near');
  });

  it('không đọc bước xuất phát; tốc độ chưa biết dùng ngưỡng trong phố', () => {
    const a = createAnnouncer();
    expect(a.update(input(10, { next: { at: 0, type: 'depart', name: '' } }))).toBeNull();
    expect(a.update(input(480, { speedKmh: null }))).toBe('far');
  });
});
