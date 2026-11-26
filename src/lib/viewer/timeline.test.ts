import { describe, expect, it } from 'vitest';
import type { ViewerSnapshot, ViewerStop } from './snapshot';
import { stopStatusText } from './timeline';

const stop = (over: Partial<ViewerStop>): ViewerStop => ({
  seq: 1, name: 'A', lat: 10, lng: 106, plannedDwellMin: 15, arrivedAt: null, departedAt: null, etaAt: null, ...over,
});
const snap = (over: Partial<ViewerSnapshot>): ViewerSnapshot => ({
  title: 'T', status: 'active', plannedStartAt: null, startedAt: '2026-12-01T00:00:00Z', finishedAt: null,
  totalDistanceM: 1000, totalDurationS: 100, stops: [],
  progress: {
    lat: 10, lng: 106, speedKmh: 0, heading: null, lastFixAt: null, distanceDoneM: 0,
    currentStopSeq: null, nextStopSeq: 1, offRoute: false, etaNextAt: null, etaFinalAt: null,
  },
  ...over,
});

describe('stopStatusText', () => {
  it('chưa khởi hành', () => {
    expect(stopStatusText(stop({}), snap({ status: 'planned', progress: null }))).toBe('Chưa khởi hành');
  });
  it('đang nghỉ', () => {
    const s = snap({});
    s.progress!.currentStopSeq = 1;
    expect(stopStatusText(stop({ arrivedAt: '2026-12-01T01:05:00Z' }), s)).toBe('Đang nghỉ từ 08:05');
  });
  it('đã qua', () => {
    expect(
      stopStatusText(stop({ arrivedAt: '2026-12-01T01:05:00Z', departedAt: '2026-12-01T01:20:00Z' }), snap({})),
    ).toBe('Đã qua lúc 08:05');
  });
  it('đã đến (điểm cuối hoặc chuyến đã kết thúc)', () => {
    expect(stopStatusText(stop({ arrivedAt: '2026-12-01T01:05:00Z' }), snap({ status: 'finished' }))).toBe(
      'Đã đến lúc 08:05',
    );
  });
  it('chuyến đã kết thúc, điểm chưa tới -> bỏ qua', () => {
    expect(stopStatusText(stop({}), snap({ status: 'finished' }))).toBe('Đã bỏ qua');
  });
  it('chỉ có departedAt -> đã qua', () => {
    expect(stopStatusText(stop({ departedAt: '2026-12-01T01:20:00Z' }), snap({}))).toBe('Đã qua lúc 08:20');
  });
  it('dự kiến', () => {
    expect(stopStatusText(stop({ etaAt: '2026-12-01T02:00:00Z' }), snap({}))).toBe('Dự kiến 09:00');
  });
  it('bị bỏ qua', () => {
    const s = snap({});
    s.progress!.nextStopSeq = 2;
    expect(stopStatusText(stop({}), s)).toBe('Đã bỏ qua');
  });
});
