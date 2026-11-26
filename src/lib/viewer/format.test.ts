import { describe, expect, it } from 'vitest';
import { durationText, hhmm, kmText, signalText } from './format';

describe('format', () => {
  it('hhmm theo giờ Việt Nam', () => {
    expect(hhmm('2026-12-01T01:05:00Z')).toBe('08:05');
    expect(hhmm('2026-12-01T16:30:00Z')).toBe('23:30');
  });
  it('kmText', () => {
    expect(kmText(12345)).toBe('12.3 km');
  });
  it('durationText', () => {
    expect(durationText(3900)).toBe('1 giờ 5 phút');
    expect(durationText(600)).toBe('10 phút');
    expect(durationText(3600)).toBe('1 giờ');
  });
  it('hhmm nửa đêm', () => {
    expect(hhmm('2026-12-01T17:00:00Z')).toBe('00:00');
  });
  it('signalText ranh giới', () => {
    const now = Date.parse('2026-12-01T01:10:00Z');
    expect(signalText('2026-12-01T01:07:00Z', now)).toEqual({ text: 'Cập nhật 180 giây trước', lost: false });
    expect(signalText('2026-12-01T01:06:59Z', now).lost).toBe(true);
    expect(signalText('2026-12-01T01:10:10Z', now)).toEqual({ text: 'Cập nhật 0 giây trước', lost: false });
  });
  it('signalText', () => {
    const now = Date.parse('2026-12-01T01:10:00Z');
    expect(signalText(null, now)).toEqual({ text: 'Chưa nhận được vị trí', lost: false });
    expect(signalText('2026-12-01T01:09:30Z', now)).toEqual({ text: 'Cập nhật 30 giây trước', lost: false });
    expect(signalText('2026-12-01T01:05:00Z', now)).toEqual({ text: 'Mất tín hiệu từ 08:05', lost: true });
  });
});
