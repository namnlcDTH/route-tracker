import { describe, expect, it } from 'vitest';
import { parseExpandedUrl } from './parse';
import { EXPECTED_STOPS, FIXTURE_EXPANDED_URL, FIXTURE_PATH_URL } from './__fixtures__/links';

function geocodeEntry(lat: number, lng: number): string {
  const b = new Uint8Array(10);
  const v = new DataView(b.buffer);
  b[0] = 0x15;
  v.setInt32(1, Math.round(lat * 1e6), true);
  b[5] = 0x1d;
  v.setInt32(6, Math.round(lng * 1e6), true);
  return btoa(String.fromCharCode(...b));
}

function entryWithPlus(): { entry: string; lat: number; lng: number } {
  for (let i = 0; i < 100000; i++) {
    const lat = 10 + i / 1e6;
    const entry = geocodeEntry(lat, 106.5);
    if (entry.includes('+')) return { entry, lat, lng: 106.5 };
  }
  throw new Error('no entry with +');
}

describe('parseExpandedUrl – dạng query (fixture bắt buộc)', () => {
  it('trả đúng 6 điểm, đúng tên và toạ độ', () => {
    const r = parseExpandedUrl(FIXTURE_EXPANDED_URL);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.stops).toHaveLength(6);
    r.stops.forEach((s, i) => {
      expect(s.name).toBe(EXPECTED_STOPS[i].name);
      expect(s.lat).toBeCloseTo(EXPECTED_STOPS[i].lat, 6);
      expect(s.lng).toBeCloseTo(EXPECTED_STOPS[i].lng, 6);
    });
  });

  it('không có geocode nhưng mọi điểm là lat,lng thì vẫn đọc được', () => {
    const r = parseExpandedUrl('https://maps.google.com/?saddr=10.1,106.1&daddr=10.2,106.2+to:10.3,106.3');
    expect(r).toEqual({
      ok: true,
      stops: [
        { name: '10.1,106.1', lat: 10.1, lng: 106.1 },
        { name: '10.2,106.2', lat: 10.2, lng: 106.2 },
        { name: '10.3,106.3', lat: 10.3, lng: 106.3 },
      ],
    });
  });

  it('thiếu toạ độ → UNRESOLVED_STOPS kèm tên điểm thiếu', () => {
    const r = parseExpandedUrl('https://maps.google.com/?saddr=A&daddr=10.2,106.2');
    expect(r).toEqual({ ok: false, error: { code: 'UNRESOLVED_STOPS', stops: ['A'] } });
  });

  it('số phần tử geocode khác số điểm → UNRESOLVED_STOPS', () => {
    const r = parseExpandedUrl(
      'https://maps.google.com/?saddr=A&daddr=B&geocode=Ffn6rgAdc3t8Bg%3D%3D',
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe('UNRESOLVED_STOPS');
  });
});

describe('parseExpandedUrl – query: các trường hợp biên', () => {
  it('geocode chứa dấu + thô vẫn được giải mã đúng', () => {
    const a = entryWithPlus();
    const b = geocodeEntry(10.5, 106.6);
    const r = parseExpandedUrl(`https://maps.google.com/?saddr=A&daddr=B&geocode=${a.entry};${b}`);
    expect(a.entry).toContain('+');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.stops[0].lat).toBeCloseTo(a.lat, 6);
    expect(r.stops[0].lng).toBeCloseTo(a.lng, 6);
    expect(r.stops[1].lat).toBeCloseTo(10.5, 6);
  });

  it('mọi điểm là lat,lng thì bỏ qua kiểm tra số lượng geocode', () => {
    const r = parseExpandedUrl(
      'https://maps.google.com/?saddr=10.1,106.1&daddr=10.2,106.2&geocode=Ffn6rgAdc3t8Bg%3D%3D',
    );
    expect(r).toEqual({
      ok: true,
      stops: [
        { name: '10.1,106.1', lat: 10.1, lng: 106.1 },
        { name: '10.2,106.2', lat: 10.2, lng: 106.2 },
      ],
    });
  });

  it('2 điểm có tên nhưng 3 geocode → UNRESOLVED_STOPS', () => {
    const e = geocodeEntry(10.5, 106.6);
    const r = parseExpandedUrl(`https://maps.google.com/?saddr=A&daddr=B&geocode=${e};${e};${e}`);
    expect(r).toEqual({ ok: false, error: { code: 'UNRESOLVED_STOPS', stops: ['A', 'B'] } });
  });
});

describe('parseExpandedUrl – dạng path', () => {
  it('gán toạ độ !1d/!2d theo thứ tự cho các điểm có tên', () => {
    const r = parseExpandedUrl(FIXTURE_PATH_URL);
    expect(r).toEqual({
      ok: true,
      stops: [
        { name: 'Chợ Bến Thành', lat: 10.772, lng: 106.698 },
        { name: '10.1,106.2', lat: 10.1, lng: 106.2 },
        { name: 'Nha Trang', lat: 12.24, lng: 109.19 },
      ],
    });
  });

  it('bỏ qua các đoạn sau data=', () => {
    const r = parseExpandedUrl(FIXTURE_PATH_URL + '/extra');
    expect(r).toEqual(parseExpandedUrl(FIXTURE_PATH_URL));
    expect(r.ok && r.stops).toHaveLength(3);
  });

  it('toàn điểm lat,lng nhưng có cặp !1d/!2d thừa → UNSUPPORTED_FORMAT', () => {
    const r = parseExpandedUrl('https://www.google.com/maps/dir/10.1,106.1/10.2,106.2/data=!4m2!1d1!2d2');
    expect(r).toEqual({ ok: false, error: { code: 'UNSUPPORTED_FORMAT' } });
  });

  it('thiếu cặp toạ độ → UNRESOLVED_STOPS', () => {
    const r = parseExpandedUrl('https://www.google.com/maps/dir/A/B/data=!4m2!1d106!2d10');
    expect(r).toEqual({ ok: false, error: { code: 'UNRESOLVED_STOPS', stops: ['A', 'B'] } });
  });
});

describe('parseExpandedUrl – lỗi', () => {
  it('host lạ', () => {
    expect(parseExpandedUrl('https://evil.example.com/maps/dir/A/B')).toEqual({
      ok: false,
      error: { code: 'NOT_GOOGLE_MAPS' },
    });
  });
  it('không phải URL', () => {
    expect(parseExpandedUrl('xin chào')).toEqual({ ok: false, error: { code: 'NOT_GOOGLE_MAPS' } });
  });
  it('link Google Maps không phải chỉ đường', () => {
    expect(parseExpandedUrl('https://www.google.com/maps/place/Hanoi')).toEqual({
      ok: false,
      error: { code: 'UNSUPPORTED_FORMAT' },
    });
  });
  it('ít hơn 2 điểm', () => {
    const r = parseExpandedUrl('https://www.google.com/maps/dir/10.1,106.1/');
    expect(r).toEqual({ ok: false, error: { code: 'TOO_FEW_STOPS' } });
  });
  it('query: nhiều hơn 25 điểm → TOO_MANY_STOPS trước khi giải mã', () => {
    const d = Array.from({ length: 25 }, (_, i) => `10.${i + 10},106.1`).join('+to:');
    const r = parseExpandedUrl(`https://maps.google.com/?saddr=A&daddr=${d}&geocode=%%%`);
    expect(r).toEqual({ ok: false, error: { code: 'TOO_MANY_STOPS' } });
  });
  it('nhiều hơn 25 điểm', () => {
    const pts = Array.from({ length: 26 }, (_, i) => `10.${i + 10},106.1`).join('/');
    const r = parseExpandedUrl(`https://www.google.com/maps/dir/${pts}`);
    expect(r).toEqual({ ok: false, error: { code: 'TOO_MANY_STOPS' } });
  });
});
