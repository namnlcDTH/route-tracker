import { FakePlacesProvider } from './fake';
import { MapboxPlacesProvider } from './mapbox';
import { PhotonPlacesProvider } from './photon';
import type { PlacesProvider } from './types';

/** Cùng công tắc với routing: E2E dùng bản giả; production bắt buộc Mapbox; dev thiếu token dùng Photon. */
export function getPlacesProvider(): PlacesProvider {
  if (process.env.ROUTING_PROVIDER === 'fake') {
    if (process.env.NODE_ENV === 'production') throw new Error('ROUTING_PROVIDER=fake không được dùng ở production');
    return new FakePlacesProvider();
  }
  const token = process.env.MAPBOX_ACCESS_TOKEN;
  if (token) return new MapboxPlacesProvider(token);
  if (process.env.NODE_ENV === 'production') throw new Error('Thiếu biến môi trường MAPBOX_ACCESS_TOKEN');
  return new PhotonPlacesProvider();
}
