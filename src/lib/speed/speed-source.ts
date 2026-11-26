import { haversineM } from '@/lib/geo';

export interface SpeedFix {
  lat: number;
  lng: number;
  tMs: number;
  speedMps: number | null;
}

export function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

const MIN_DT_S = 1;
const MAX_DT_S = 30;

/** Tốc độ km/h: ưu tiên GPS, nếu thiếu thì tính từ fix trước; trung vị của tối đa `window` giá trị. */
export function createSpeedEstimator(window = 3) {
  let prev: SpeedFix | null = null;
  let vals: number[] = [];
  return {
    push(f: SpeedFix): number | null {
      let v: number | null = null;
      if (f.speedMps !== null && Number.isFinite(f.speedMps) && f.speedMps >= 0) {
        v = f.speedMps * 3.6;
      } else if (f.speedMps === null && prev) {
        const dt = (f.tMs - prev.tMs) / 1000;
        if (dt >= MIN_DT_S && dt <= MAX_DT_S) v = (haversineM(prev, f) / dt) * 3.6;
      }
      prev = f;
      if (v === null) {
        vals = [];
        return null;
      }
      vals.push(v);
      if (vals.length > window) vals.shift();
      return median(vals);
    },
  };
}
