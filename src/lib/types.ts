/** [lng, lat] – thứ tự GeoJSON */
export type LngLat = [number, number];

export interface LatLng {
  lat: number;
  lng: number;
}

export interface ParsedStop extends LatLng {
  name: string;
}
