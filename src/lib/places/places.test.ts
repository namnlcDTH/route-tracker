import { describe, expect, it, vi } from 'vitest';
import { FakePlacesProvider } from './fake';
import { MapboxPlacesProvider, parseSearchBox } from './mapbox';
import { parsePhoton } from './photon';
import { PlacesError } from './types';

describe('parseSearchBox', () => {
  it('lấy tên, địa chỉ, toạ độ; bỏ kết quả thiếu toạ độ hoặc tên', () => {
    const places = parseSearchBox({
      features: [
        {
          properties: {
            mapbox_id: 'x1',
            name: 'Chợ Bến Thành',
            full_address: 'Chợ Bến Thành, Lê Lợi, Quận 1, Hồ Chí Minh',
            coordinates: { latitude: 10.7725, longitude: 106.698 },
          },
        },
        { geometry: { coordinates: [106.7, 10.8] }, properties: { name: '12 Lê Lợi', place_formatted: 'Quận 1' } },
        { properties: { name: 'Không toạ độ' } },
        { geometry: { coordinates: [106.7, 10.8] }, properties: {} },
      ],
    });
    expect(places).toEqual([
      { id: 'x1', name: 'Chợ Bến Thành', address: 'Chợ Bến Thành, Lê Lợi, Quận 1, Hồ Chí Minh', lat: 10.7725, lng: 106.698 },
      { id: '10.8,106.7', name: '12 Lê Lợi', address: 'Quận 1', lat: 10.8, lng: 106.7 },
    ]);
  });

  it('phản hồi rỗng → []', () => {
    expect(parseSearchBox({})).toEqual([]);
  });
});

describe('MapboxPlacesProvider', () => {
  it('gửi q, giới hạn VN, tiếng Việt và proximity lng,lat', async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ features: [] }), { status: 200 }));
    await new MapboxPlacesProvider('tok', fetchImpl as unknown as typeof fetch).search('chợ', { lat: 10.5, lng: 106.25 });
    const url = new URL(String((fetchImpl.mock.calls[0] as unknown[])[0]));
    expect(url.pathname).toBe('/search/searchbox/v1/forward');
    expect(url.searchParams.get('q')).toBe('chợ');
    expect(url.searchParams.get('country')).toBe('VN');
    expect(url.searchParams.get('language')).toBe('vi');
    expect(url.searchParams.get('proximity')).toBe('106.25000,10.50000');
  });

  it('HTTP lỗi → PlacesError', async () => {
    const fetchImpl = vi.fn(async () => new Response('{}', { status: 401 }));
    await expect(new MapboxPlacesProvider('t', fetchImpl as unknown as typeof fetch).search('ab')).rejects.toBeInstanceOf(
      PlacesError,
    );
  });

  it('mất mạng → PlacesError', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError('fetch failed');
    });
    await expect(new MapboxPlacesProvider('t', fetchImpl as unknown as typeof fetch).search('ab')).rejects.toBeInstanceOf(
      PlacesError,
    );
  });
});

describe('parsePhoton', () => {
  it('ghép địa chỉ từ đường, quận, thành phố; dùng số nhà + đường khi không có tên', () => {
    const places = parsePhoton({
      features: [
        {
          geometry: { coordinates: [106.698, 10.7725] },
          properties: {
            osm_type: 'W',
            osm_id: 1,
            name: 'Chợ Bến Thành',
            street: 'Lê Lợi',
            district: 'Bến Thành',
            city: 'Thành phố Hồ Chí Minh',
          },
        },
        { geometry: { coordinates: [106.7, 10.8] }, properties: { osm_type: 'N', osm_id: 2, housenumber: '12', street: 'Lê Lợi' } },
        { geometry: { coordinates: [106.7, 10.8] }, properties: {} },
      ],
    });
    expect(places).toEqual([
      { id: 'W1', name: 'Chợ Bến Thành', address: 'Lê Lợi, Bến Thành, Thành phố Hồ Chí Minh', lat: 10.7725, lng: 106.698 },
      { id: 'N2', name: '12 Lê Lợi', address: '', lat: 10.8, lng: 106.7 },
    ]);
  });
});

describe('lọc trùng', () => {
  it('kết quả trùng id chỉ giữ cái đầu', () => {
    const f = { geometry: { coordinates: [106.7, 10.8] as [number, number] }, properties: { osm_type: 'W', osm_id: 7, name: 'X' } };
    expect(parsePhoton({ features: [f, f] })).toHaveLength(1);
  });
});

describe('FakePlacesProvider', () => {
  it('khớp không dấu', async () => {
    const r = await new FakePlacesProvider().search('cho gia');
    expect(r.map((p) => p.id)).toEqual(['fake-b']);
  });
});
