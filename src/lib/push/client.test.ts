import { describe, expect, it } from 'vitest';
import { isIos, sameKey, urlBase64ToUint8Array } from './client';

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

describe('sameKey', () => {
  it('so khớp byte', () => {
    const k = new Uint8Array([1, 2, 3]);
    expect(sameKey(k.buffer.slice(0) as ArrayBuffer, k)).toBe(true);
    expect(sameKey(new Uint8Array([1, 2, 4]).buffer as ArrayBuffer, k)).toBe(false);
    expect(sameKey(new Uint8Array([1, 2]).buffer as ArrayBuffer, k)).toBe(false);
    expect(sameKey(null, k)).toBe(false);
  });
});
