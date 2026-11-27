import type { LatLng } from '@/lib/types';

/** Tuyến demo ngắn quanh trung tâm Quận 1, TP.HCM (~3 km, nhiều chỗ rẽ). */
export const DEMO_STOPS: (LatLng & { name: string })[] = [
  { name: 'Nhà thờ Đức Bà', lat: 10.779785, lng: 106.699018 },
  { name: 'Chợ Bến Thành', lat: 10.772501, lng: 106.698047 },
  { name: 'Bến Bạch Đằng', lat: 10.774905, lng: 106.706253 },
  { name: 'Nhà hát Thành phố', lat: 10.77667, lng: 106.703087 },
];
