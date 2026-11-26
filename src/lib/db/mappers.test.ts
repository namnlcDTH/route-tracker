import { describe, expect, it } from 'vitest';
import { initialProgress } from '@/lib/progress/types';
import { toPositionRows, toProgressRow, toProgressState, toStopState, type StopRow } from './mappers';

describe('mappers', () => {
  it('StopRow → StopState', () => {
    const row: StopRow = {
      id: 's1', trip_id: 't1', seq: 2, name: 'A', lat: 10, lng: 106, planned_dwell_min: 15,
      route_index: 40, arrived_at: '2026-12-01T00:00:00+00:00', departed_at: null,
    };
    expect(toStopState(row)).toEqual({
      seq: 2, lat: 10, lng: 106, plannedDwellMin: 15, routeIndex: 40,
      arrivedAt: '2026-12-01T00:00:00+00:00', departedAt: null,
    });
  });

  it('ProgressState ↔ ProgressRow (làm tròn distance)', () => {
    const state = { ...initialProgress(), distanceDoneM: 1234.6, offRouteStreak: 2, lat: 10, lng: 106 };
    const row = toProgressRow('t1', state, '2026-12-01T00:00:00.000Z');
    expect(row.trip_id).toBe('t1');
    expect(row.distance_done_m).toBe(1235);
    expect(row.off_route_streak).toBe(2);
    expect(toProgressState(row)).toEqual({ ...state, distanceDoneM: 1235 });
  });

  it('AcceptedPosition → PositionRow', () => {
    const rows = toPositionRows('t1', [
      { lat: 10, lng: 106, speedKmh: 50, heading: 90, accuracyM: 5, recordedAt: '2026-12-01T00:00:00.000Z' },
    ]);
    expect(rows).toEqual([
      { trip_id: 't1', lat: 10, lng: 106, speed_kmh: 50, heading: 90, accuracy_m: 5, recorded_at: '2026-12-01T00:00:00.000Z' },
    ]);
  });
});
