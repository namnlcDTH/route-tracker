import { describe, expect, it } from 'vitest';
import { parseExpandedUrl } from './parse';
import { EXPECTED_STOPS, FIXTURE_EXPANDED_URL, FIXTURE_PATH_URL } from './__fixtures__/links';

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
  it('nhiều hơn 25 điểm', () => {
    const pts = Array.from({ length: 26 }, (_, i) => `10.${i + 10},106.1`).join('/');
    const r = parseExpandedUrl(`https://www.google.com/maps/dir/${pts}`);
    expect(r).toEqual({ ok: false, error: { code: 'TOO_MANY_STOPS' } });
  });
});
