import type { LatLng } from '@/lib/types';

/** Một kết quả tìm địa điểm. */
export interface Place extends LatLng {
  id: string;
  /** Tên ngắn (tên địa điểm hoặc số nhà + đường). */
  name: string;
  /** Địa chỉ đầy đủ để phân biệt các kết quả trùng tên; có thể rỗng. */
  address: string;
}

export interface PlacesProvider {
  /** near: ưu tiên kết quả gần điểm này. */
  search(query: string, near?: LatLng): Promise<Place[]>;
}

export class PlacesError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PlacesError';
  }
}

export const PLACES_LIMIT = 6;
export const PLACES_TIMEOUT_MS = 6_000;
