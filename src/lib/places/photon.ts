import type { LatLng } from '@/lib/types';
import { uniqueById } from './unique';
import { PLACES_LIMIT, PLACES_TIMEOUT_MS, PlacesError, type Place, type PlacesProvider } from './types';

interface PhotonFeature {
  geometry?: { coordinates?: [number, number] };
  properties?: {
    osm_type?: string;
    osm_id?: number;
    name?: string;
    housenumber?: string;
    street?: string;
    district?: string;
    city?: string;
    state?: string;
  };
}

export interface PhotonResponse {
  features?: PhotonFeature[];
}

/** Khung Việt Nam (lng, lat) để Photon không trả kết quả nước khác. */
const VN_BBOX = '102.1,8.2,109.5,23.4';

export function parsePhoton(res: PhotonResponse): Place[] {
  const out: Place[] = [];
  for (const f of res.features ?? []) {
    const p = f.properties ?? {};
    const c = f.geometry?.coordinates;
    if (!c) continue;
    const street = [p.housenumber, p.street].filter(Boolean).join(' ');
    const name = p.name ?? street;
    if (!name) continue;
    const address = [p.name ? street : '', p.district, p.city, p.state].filter(Boolean).join(', ');
    out.push({ id: `${p.osm_type ?? ''}${p.osm_id ?? `${c[1]},${c[0]}`}`, name, address, lat: c[1], lng: c[0] });
  }
  return uniqueById(out);
}

/** Photon (OpenStreetMap, komoot) — chỉ dùng khi dev không có token Mapbox. */
export class PhotonPlacesProvider implements PlacesProvider {
  constructor(private readonly fetchImpl: typeof fetch = fetch) {}

  async search(query: string, near?: LatLng): Promise<Place[]> {
    const qs = new URLSearchParams({ q: query, limit: String(PLACES_LIMIT), bbox: VN_BBOX });
    if (near) {
      qs.set('lat', near.lat.toFixed(5));
      qs.set('lon', near.lng.toFixed(5));
    }
    let res: Response;
    try {
      res = await this.fetchImpl(`https://photon.komoot.io/api/?${qs}`, {
        signal: AbortSignal.timeout(PLACES_TIMEOUT_MS),
        headers: { 'User-Agent': 'route-tracker-dev' },
      });
    } catch {
      throw new PlacesError('Không kết nối được dịch vụ tìm địa điểm');
    }
    if (!res.ok) throw new PlacesError(`Tìm địa điểm lỗi HTTP ${res.status}`);
    return parsePhoton((await res.json().catch(() => ({}))) as PhotonResponse);
  }
}
