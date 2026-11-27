import type { LatLng } from '@/lib/types';
import { uniqueById } from './unique';
import { PLACES_LIMIT, PLACES_TIMEOUT_MS, PlacesError, type Place, type PlacesProvider } from './types';

interface SearchBoxFeature {
  geometry?: { coordinates?: [number, number] };
  properties?: {
    mapbox_id?: string;
    name?: string;
    full_address?: string;
    place_formatted?: string;
    coordinates?: { latitude?: number; longitude?: number };
  };
}

export interface SearchBoxResponse {
  features?: SearchBoxFeature[];
  message?: string;
}

/** Đổi phản hồi Mapbox Search Box (/forward) thành danh sách địa điểm hợp lệ. */
export function parseSearchBox(res: SearchBoxResponse): Place[] {
  const out: Place[] = [];
  for (const f of res.features ?? []) {
    const p = f.properties ?? {};
    const lat = p.coordinates?.latitude ?? f.geometry?.coordinates?.[1];
    const lng = p.coordinates?.longitude ?? f.geometry?.coordinates?.[0];
    if (typeof lat !== 'number' || typeof lng !== 'number' || !p.name) continue;
    const address = p.full_address && p.full_address !== p.name ? p.full_address : (p.place_formatted ?? '');
    out.push({ id: p.mapbox_id ?? `${lat},${lng}`, name: p.name, address, lat, lng });
  }
  return uniqueById(out);
}

/** Mapbox Search Box API, gọi một lần (không dùng phiên gợi ý), giới hạn trong Việt Nam. */
export class MapboxPlacesProvider implements PlacesProvider {
  constructor(
    private readonly token: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async search(query: string, near?: LatLng): Promise<Place[]> {
    const qs = new URLSearchParams({
      q: query,
      language: 'vi',
      country: 'VN',
      limit: String(PLACES_LIMIT),
      access_token: this.token,
    });
    if (near) qs.set('proximity', `${near.lng.toFixed(5)},${near.lat.toFixed(5)}`);
    let res: Response;
    try {
      res = await this.fetchImpl(`https://api.mapbox.com/search/searchbox/v1/forward?${qs}`, {
        signal: AbortSignal.timeout(PLACES_TIMEOUT_MS),
      });
    } catch {
      throw new PlacesError('Không kết nối được dịch vụ tìm địa điểm');
    }
    const body = (await res.json().catch(() => ({}))) as SearchBoxResponse;
    if (!res.ok) throw new PlacesError(`Tìm địa điểm lỗi HTTP ${res.status}`);
    return parseSearchBox(body);
  }
}
