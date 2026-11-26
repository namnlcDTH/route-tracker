import { describe, expect, it } from 'vitest';
import type { ProgressRow, StopRow, TripMeta } from '@/lib/db/mappers';
import { makeRouteContext } from '@/lib/progress/route-context';
import { at, makeLineRoute, START } from '@/lib/progress/test-helpers';
import { buildViewerSnapshot } from './snapshot';

const route = makeLineRoute();
const ctx = makeRouteContext(route);
const trip = (over: Partial<TripMeta> = {}): TripMeta => ({
  id: 't1', owner_id: 'o1', title: 'Test', source_url: null, status: 'active', share_token: 'x'.repeat(22),
  planned_start_at: null, started_at: START, finished_at: null,
  total_distance_m: Math.round(route.totalDistanceM), total_duration_s: Math.round(route.totalDurationS),
  created_at: START, ...over,
});
const stopRow = (seq: number, lng: number, routeIndex: number, dwell: number): StopRow => ({
  id: `s${seq}`, trip_id: 't1', seq, name: `Điểm ${seq}`, lat: 10, lng, planned_dwell_min: dwell,
  route_index: routeIndex, arrived_at: seq === 0 ? START : null, departed_at: seq === 0 ? at(30) : null,
});
const stops = [stopRow(0, 106, 0, 0), stopRow(1, 106.05, 5, 15), stopRow(2, 106.1, 10, 0)];
const progress: ProgressRow = {
  trip_id: 't1', lat: 10, lng: 106.02, speed_kmh: 72, heading: 90, last_fix_at: at(100),
  distance_done_m: 2190, current_stop_seq: null, next_stop_seq: 1, off_route: false, off_route_streak: 0,
  eta_next_at: at(264), eta_final_at: at(1438), updated_at: at(100),
};

describe('buildViewerSnapshot', () => {
  it('planned: không có progress, không có ETA', () => {
    const s = buildViewerSnapshot(trip({ status: 'planned', started_at: null }), stops, null, null);
    expect(s.progress).toBeNull();
    expect(s.stops.every((x) => x.etaAt === null)).toBe(true);
  });

  it('active: có vị trí và ETA cho các điểm từ next trở đi', () => {
    const s = buildViewerSnapshot(trip(), stops, progress, ctx);
    expect(s.progress?.lat).toBe(10);
    expect(s.stops[0].etaAt).toBeNull();
    expect(s.stops[1].etaAt).not.toBeNull();
    expect(s.stops[2].etaAt).not.toBeNull();
    expect(s).not.toHaveProperty('route');
    for (const k of ['owner_id', 'id', 'share_token', 'source_url', 'route']) expect(s).not.toHaveProperty(k);
    for (const st of s.stops) for (const k of ['id', 'trip_id']) expect(st).not.toHaveProperty(k);
    const json = JSON.stringify(s);
    expect(json).not.toContain('x'.repeat(22));
    expect(json).not.toContain('"owner_id"');
    expect(json).not.toContain('"id"');
  });

  it('active không có RouteContext: vẫn có vị trí, không ETA từng điểm', () => {
    const s = buildViewerSnapshot(trip(), stops, progress, null);
    expect(s.progress?.lat).toBe(10);
    expect(s.progress?.etaFinalAt).toBe(at(1438));
    expect(s.stops.every((x) => x.etaAt === null)).toBe(true);
  });

  it('finished: ẩn vị trí, giữ quãng đã đi, không ETA', () => {
    const s = buildViewerSnapshot(trip({ status: 'finished', finished_at: at(5000) }), stops, progress, null);
    expect(s.progress).toMatchObject({ lat: null, lng: null, speedKmh: null, heading: null, distanceDoneM: 2190 });
    expect(s.progress).toMatchObject({ currentStopSeq: null, nextStopSeq: null, etaFinalAt: null });
    expect(s.stops.every((x) => x.etaAt === null)).toBe(true);
  });
});
