import { describe, expect, it } from 'vitest';
import { decodeGeocodeEntry } from './protobuf-geocode';
import { EXPECTED_STOPS, FIXTURE_GEOCODE_ENTRIES } from './__fixtures__/links';

describe('decodeGeocodeEntry', () => {
  FIXTURE_GEOCODE_ENTRIES.forEach((entry, i) => {
    it(`giải mã đúng điểm #${i}`, () => {
      const r = decodeGeocodeEntry(entry);
      expect(r).not.toBeNull();
      expect(r!.lat).toBeCloseTo(EXPECTED_STOPS[i].lat, 6);
      expect(r!.lng).toBeCloseTo(EXPECTED_STOPS[i].lng, 6);
    });
  });

  it('bỏ khoảng trắng hai đầu và chấp nhận thiếu padding', () => {
    expect(decodeGeocodeEntry('  Ffn6rgAdc3t8Bg  ')).toEqual({ lat: 11.467513, lng: 108.821363 });
  });

  it('trả null với chuỗi rác', () => {
    expect(decodeGeocodeEntry('not base64 !!')).toBeNull();
    expect(decodeGeocodeEntry('AAAA')).toBeNull();
    expect(decodeGeocodeEntry('')).toBeNull();
  });

  describe('protobuf edge cases', () => {
    const i32 = (n: number) => [...new Uint8Array(new Int32Array([n]).buffer)];
    const enc = (bytes: number[]) => btoa(String.fromCharCode(...bytes));
    const pair = (lat: number, lng: number) => [0x15, ...i32(lat), 0x1d, ...i32(lng)];

    it('giải mã toạ độ âm', () => {
      expect(decodeGeocodeEntry(enc(pair(-33500000, -151200000)))).toEqual({ lat: -33.5, lng: -151.2 });
    });
    it('null khi fixed32 bị cắt cụt', () => {
      expect(decodeGeocodeEntry(enc([0x15, 0x01, 0x02]))).toBeNull();
    });
    it('null khi lat ngoài phạm vi', () => {
      expect(decodeGeocodeEntry(enc(pair(91000000, 0)))).toBeNull();
    });
    it('null khi chỉ có lat', () => {
      expect(decodeGeocodeEntry(enc([0x15, ...i32(10000000)]))).toBeNull();
    });
    it('null khi varint quá dài', () => {
      const bytes = [0x0a, ...new Array(160).fill(0x80), 0x00, ...pair(10000000, 20000000)];
      expect(decodeGeocodeEntry(enc(bytes))).toBeNull();
    });
  });
});
