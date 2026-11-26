import { haversineM } from '@/lib/geo';

export interface Fix {
  lat: number;
  lng: number;
  recordedAtMs: number;
}

export const SAMPLE = { minIntervalMs: 5_000, minMoveM: 50, heartbeatMs: 30_000 } as const;

/** Ghi khi (≥ 5 s và ≥ 50 m) hoặc ≥ 30 s kể từ điểm ghi trước. */
export function shouldRecord(last: Fix | null, cur: Fix): boolean {
  if (!last) return true;
  const dt = cur.recordedAtMs - last.recordedAtMs;
  if (dt <= 0) return false;
  if (dt >= SAMPLE.heartbeatMs) return true;
  return dt >= SAMPLE.minIntervalMs && haversineM(last, cur) >= SAMPLE.minMoveM;
}
