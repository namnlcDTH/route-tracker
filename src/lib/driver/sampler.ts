import { haversineM } from '@/lib/geo';

export interface Fix {
  lat: number;
  lng: number;
  recordedAtMs: number;
}

const HEARTBEAT_MS = 30_000;

export const SAMPLE = {
  minIntervalMs: 5_000,
  minMoveM: 50,
  /** Chu kỳ gọi getCurrentPosition để giữ nhịp khi đứng yên. */
  heartbeatMs: HEARTBEAT_MS,
  /** Ngưỡng ghi khi đứng yên — thấp hơn chu kỳ 2 s để nhịp bị lệch sớm không bị bỏ. */
  heartbeatThresholdMs: HEARTBEAT_MS - 2_000,
} as const;

/** Ghi khi (≥ 5 s và ≥ 50 m) hoặc ≥ 28 s kể từ điểm ghi trước. */
export function shouldRecord(last: Fix | null, cur: Fix): boolean {
  if (!last) return true;
  const dt = cur.recordedAtMs - last.recordedAtMs;
  if (dt <= 0) return false;
  if (dt >= SAMPLE.heartbeatThresholdMs) return true;
  return dt >= SAMPLE.minIntervalMs && haversineM(last, cur) >= SAMPLE.minMoveM;
}
