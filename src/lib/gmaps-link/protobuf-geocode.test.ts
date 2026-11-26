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
});
