import { describe, expect, it } from 'vitest';
import { positionInput } from '@/lib/validation';
import { toPositionInput } from './position';

const c = (o: Partial<{ latitude: number; longitude: number; speed: number | null; heading: number | null; accuracy: number | null }> = {}) => ({
  latitude: 10.5,
  longitude: 106.7,
  speed: 12,
  heading: 90,
  accuracy: 8,
  ...o,
});
const T = Date.UTC(2026, 11, 1, 1, 2, 3);

describe('toPositionInput', () => {
  it('chuyển toạ độ hợp lệ', () => {
    const r = toPositionInput(c(), T);
    expect(r).toEqual({ lat: 10.5, lng: 106.7, speedMps: 12, heading: 90, accuracyM: 8, recordedAt: '2026-12-01T01:02:03.000Z' });
    expect(positionInput.safeParse(r).success).toBe(true);
  });
  it.each([
    ['lat NaN', { latitude: NaN }],
    ['lat > 90', { latitude: 91 }],
    ['lat < -90', { latitude: -90.1 }],
    ['lng > 180', { longitude: 181 }],
    ['lng Infinity', { longitude: Infinity }],
  ])('null khi %s', (_, o) => expect(toPositionInput(c(o), T)).toBeNull());
  it('null khi timestamp không hợp lệ', () => {
    expect(toPositionInput(c(), NaN)).toBeNull();
    expect(toPositionInput(c(), Infinity)).toBeNull();
    expect(toPositionInput(c(), 1e20)).toBeNull();
  });
  it('speed: null nếu âm/NaN/null, kẹp tối đa 100', () => {
    expect(toPositionInput(c({ speed: -1 }), T)!.speedMps).toBeNull();
    expect(toPositionInput(c({ speed: NaN }), T)!.speedMps).toBeNull();
    expect(toPositionInput(c({ speed: null }), T)!.speedMps).toBeNull();
    expect(toPositionInput(c({ speed: 0 }), T)!.speedMps).toBe(0);
    expect(toPositionInput(c({ speed: 250 }), T)!.speedMps).toBe(100);
  });
  it('heading: null nếu ngoài 0..360 hoặc NaN', () => {
    expect(toPositionInput(c({ heading: NaN }), T)!.heading).toBeNull();
    expect(toPositionInput(c({ heading: -5 }), T)!.heading).toBeNull();
    expect(toPositionInput(c({ heading: 361 }), T)!.heading).toBeNull();
    expect(toPositionInput(c({ heading: null }), T)!.heading).toBeNull();
    expect(toPositionInput(c({ heading: 360 }), T)!.heading).toBe(360);
  });
  it('accuracy: null nếu âm/NaN/Infinity', () => {
    expect(toPositionInput(c({ accuracy: -1 }), T)!.accuracyM).toBeNull();
    expect(toPositionInput(c({ accuracy: NaN }), T)!.accuracyM).toBeNull();
    expect(toPositionInput(c({ accuracy: Infinity }), T)!.accuracyM).toBeNull();
    expect(toPositionInput(c({ accuracy: 0 }), T)!.accuracyM).toBe(0);
  });
  it('kết quả luôn qua được schema máy chủ', () => {
    const r = toPositionInput(c({ speed: 1e9, heading: 720, accuracy: -3 }), T);
    expect(positionInput.safeParse(r).success).toBe(true);
  });
});
