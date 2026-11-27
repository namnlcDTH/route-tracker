import type { Place, PlacesProvider } from './types';

/** Kết quả cố định cho E2E: 3 địa điểm cách nhau ~1,1 km quanh (10.0, 106.0), lọc theo tên. */
export const FAKE_PLACES: Place[] = [
  { id: 'fake-a', name: 'Bến xe Giả A', address: 'Đường giả 1, Quận Giả', lat: 10.0, lng: 106.0 },
  { id: 'fake-b', name: 'Chợ Giả B', address: 'Đường giả 2, Quận Giả', lat: 10.0, lng: 106.01 },
  { id: 'fake-c', name: 'Công viên Giả C', address: 'Đường giả 3, Quận Giả', lat: 10.0, lng: 106.02 },
];

/** Bỏ dấu tiếng Việt để "cho gia" khớp "Chợ Giả". */
export const foldVi = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase();

export class FakePlacesProvider implements PlacesProvider {
  async search(query: string): Promise<Place[]> {
    const q = foldVi(query);
    return FAKE_PLACES.filter((p) => foldVi(`${p.name} ${p.address}`).includes(q));
  }
}
