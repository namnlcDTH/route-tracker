import { describe, expect, it } from 'vitest';
import { SAMPLE, shouldRecord, type Fix } from './sampler';

const base: Fix = { lat: 10, lng: 106, recordedAtMs: 0 };
const moved = (meters: number, ms: number): Fix => ({ lat: 10, lng: 106 + meters / 109_500, recordedAtMs: ms });

describe('shouldRecord', () => {
  it('điểm đầu tiên luôn ghi', () => expect(shouldRecord(null, base)).toBe(true));
  it('< 5 giây thì bỏ dù đi xa', () => expect(shouldRecord(base, moved(200, 3000))).toBe(false));
  it('≥ 5 giây và ≥ 50 m thì ghi', () => expect(shouldRecord(base, moved(60, 6000))).toBe(true));
  it('≥ 5 giây nhưng < 50 m thì bỏ', () => expect(shouldRecord(base, moved(10, 6000))).toBe(false));
  it('≥ 30 giây thì ghi dù đứng yên', () => expect(shouldRecord(base, moved(0, 31000))).toBe(true));
  it('nhịp 30 s bị lệch sớm (29.5 s) vẫn ghi dù đứng yên', () => expect(shouldRecord(base, moved(0, 29_500))).toBe(true));
  it('ngưỡng nhịp là 28 s', () => {
    expect(SAMPLE.heartbeatThresholdMs).toBe(28_000);
    expect(shouldRecord(base, moved(0, 28_000))).toBe(true);
    expect(shouldRecord(base, moved(0, 27_999))).toBe(false);
  });
  it('thời gian lùi thì bỏ', () => expect(shouldRecord({ ...base, recordedAtMs: 10000 }, moved(100, 5000))).toBe(false));
});
