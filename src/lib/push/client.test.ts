import { describe, expect, it } from 'vitest';
import { isIos, urlBase64ToUint8Array } from './client';

describe('urlBase64ToUint8Array', () => {
  it('giải mã base64url không padding', () => {
    expect(Array.from(urlBase64ToUint8Array('AQID_w'))).toEqual([1, 2, 3, 255]);
  });
});

describe('isIos', () => {
  it('iPhone / iPad / iPad giả Mac', () => {
    expect(isIos('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)', 'iPhone', 5)).toBe(true);
    expect(isIos('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'MacIntel', 5)).toBe(true);
    expect(isIos('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'MacIntel', 0)).toBe(false);
    expect(isIos('Mozilla/5.0 (Linux; Android 14)', 'Linux armv8l', 5)).toBe(false);
  });
});
