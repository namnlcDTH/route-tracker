'use client';

import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef, useState } from 'react';
import { remainingLine, type LimitSign, type RoutePos } from '@/lib/nav/route-progress';
import type { LngLat } from '@/lib/types';

export interface MapStop {
  seq: number;
  name: string;
  lat: number;
  lng: number;
}

export interface CarPosition {
  lat: number;
  lng: number;
  heading: number | null;
}

/**
 * Điều khiển khung nhìn từ bên ngoài. overview: căn toàn tuyến (kèm xe); follow: bám theo xe;
 * nav: bám xe kiểu dẫn đường (nghiêng 3D, xoay theo hướng đi, zoom theo tốc độ);
 * free: người dùng tự kéo, không tự di chuyển. Đổi nonce để căn lại dù mode không đổi.
 */
export interface MapCamera {
  mode: 'overview' | 'follow' | 'nav' | 'free';
  nonce: number;
}

interface Props {
  /** null = chưa có tuyến, nối thẳng các điểm dừng */
  geometry: LngLat[] | null;
  stops: MapStop[];
  car: CarPosition | null;
  className?: string;
  styleUrl?: string;
  routeColor?: string;
  /** Điểm dừng sắp tới: các điểm trước đó được đánh dấu đã qua. */
  nextStopSeq?: number | null;
  /** Có camera thì bản đồ không tự căn khi tuyến đổi; khung nhìn theo camera. */
  camera?: MapCamera;
  /** Phần bản đồ bị lớp phủ che (px), để căn tuyến vào vùng nhìn thấy. */
  padding?: { top: number; bottom: number; left: number; right: number };
  /** Người dùng tự kéo/zoom bản đồ. */
  onUserMove?: () => void;
  navControl?: boolean;
  /** Chế độ nav: hướng xoay bản đồ (độ); null giữ hướng hiện tại. */
  navBearing?: number | null;
  /** Chế độ nav: tốc độ (km/h) để chọn mức zoom. */
  navSpeedKmh?: number | null;
  /** Vẽ nhà khối 3D nếu style có dữ liệu toà nhà (OpenMapTiles). */
  buildings3d?: boolean;
  /** Độ dày đường tuyến (px). */
  routeWidth?: number;
  /** Vị trí xe trên geometry: chỉ vẽ phần tuyến còn lại (phần đã đi bị xoá). */
  progress?: RoutePos | null;
  /** Biển giới hạn tốc độ đặt dọc tuyến; chỉ hiện các biển phía trước xe. */
  limitSigns?: LimitSign[];
}

export const NAV_PITCH = 55;

/** Đi nhanh thì nhìn xa hơn. */
export function navZoom(speedKmh: number | null | undefined): number {
  const v = speedKmh ?? 0;
  return v <= 30 ? 17 : v <= 60 ? 16 : v <= 90 ? 15 : 14.5;
}

function addBuildings3d(map: maplibregl.Map) {
  if (map.getLayer('bld-3d') || !map.getSource('openmaptiles')) return;
  // Chèn dưới lớp chữ đầu tiên để nhãn đường không bị nhà che.
  const firstSymbol = map.getStyle().layers?.find((l) => l.type === 'symbol')?.id;
  map.addLayer(
    {
      id: 'bld-3d',
      type: 'fill-extrusion',
      source: 'openmaptiles',
      'source-layer': 'building',
      minzoom: 14,
      paint: {
        'fill-extrusion-color': '#2a3140',
        'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 8],
        'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
        'fill-extrusion-opacity': 0.6,
      },
    },
    firstSymbol,
  );
}

// Nền bản đồ tối, đồng bộ với giao diện toàn site.
const STYLE_URL = 'https://tiles.openfreemap.org/styles/dark';
// Worker được chép vào public/ (scripts/copy-maplibre-worker.mjs) vì bundler không mang theo file này.
maplibregl.setWorkerUrl(`/maplibre-gl-worker.mjs?v=${maplibregl.getVersion()}`);
const FOLLOW_ZOOM = 15;
/** Ô tô nhìn từ trên xuống, đầu xe hướng lên (xoay theo hướng đi). */
const CAR_SVG = `<svg viewBox="0 0 32 48" width="24" height="36" aria-hidden="true">
  <rect x="4" y="2" width="24" height="44" rx="9" fill="#f4f1ea" stroke="#0b0e12" stroke-width="1.5"/>
  <path d="M8 14.5 Q16 10.5 24 14.5 L22.5 20 Q16 18.2 9.5 20 Z" fill="#1c2430"/>
  <path d="M9.5 35 Q16 36.6 22.5 35 L23.5 39.5 Q16 42 8.5 39.5 Z" fill="#1c2430"/>
  <rect x="9.5" y="21.5" width="13" height="12" rx="2.5" fill="#e4e0d6"/>
  <rect x="7" y="3.6" width="5" height="2.6" rx="1.3" fill="#ffd36b"/>
  <rect x="20" y="3.6" width="5" height="2.6" rx="1.3" fill="#ffd36b"/>
  <rect x="7" y="42" width="5" height="2.2" rx="1.1" fill="#e5484d"/>
  <rect x="20" y="42" width="5" height="2.2" rx="1.1" fill="#e5484d"/>
</svg>`;

/** Lớp biển giới hạn tốc độ: vòng đỏ nền trắng như biển P.127 (giới hạn tham khảo: vòng đỏ nhạt). */
function addLimitLayers(map: maplibregl.Map) {
  map.addSource('limits', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  map.addLayer({
    id: 'limit-ring',
    type: 'circle',
    source: 'limits',
    minzoom: 11,
    paint: {
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, 9, 15, 14, 17, 17],
      'circle-color': '#ffffff',
      'circle-stroke-color': ['case', ['get', 'estimated'], '#e8908a', '#d62b1f'],
      'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 11, 2.5, 15, 3.5, 17, 4.5],
      'circle-pitch-alignment': 'viewport',
    },
  });
  map.addLayer({
    id: 'limit-text',
    type: 'symbol',
    source: 'limits',
    minzoom: 11,
    layout: {
      'text-field': ['to-string', ['get', 'kmh']],
      'text-font': ['Noto Sans Bold'],
      'text-size': ['interpolate', ['linear'], ['zoom'], 11, 9, 15, 13, 17, 16],
      'text-allow-overlap': true,
      'text-ignore-placement': true,
      'text-pitch-alignment': 'viewport',
    },
    paint: { 'text-color': '#0b0e12' },
  });
}

export function TripMap({
  geometry,
  stops,
  car,
  className,
  styleUrl = STYLE_URL,
  routeColor = '#ffb627',
  nextStopSeq,
  camera,
  padding,
  onUserMove,
  navControl = true,
  navBearing,
  navSpeedKmh,
  buildings3d = false,
  routeWidth = 5,
  progress = null,
  limitSigns,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const stopMarkers = useRef<maplibregl.Marker[]>([]);
  const carMarker = useRef<maplibregl.Marker | null>(null);
  const [loaded, setLoaded] = useState(false);
  const onUserMoveRef = useRef(onUserMove);
  onUserMoveRef.current = onUserMove;
  const hasCamera = camera !== undefined;

  useEffect(() => {
    const map = new maplibregl.Map({
      container: containerRef.current!,
      style: styleUrl,
      center: [106.7, 10.8],
      zoom: 5,
      attributionControl: false,
    });
    if (navControl) {
      map.addControl(new maplibregl.AttributionControl(), 'bottom-right');
      map.addControl(new maplibregl.NavigationControl(), 'top-right');
    } else {
      // Màn hình toàn bản đồ: ghi nguồn thu thành nút (i) ở góc trái, bấm để xem.
      map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-left');
      map.once('load', () =>
        containerRef.current?.querySelector('.maplibregl-compact-show')?.classList.remove('maplibregl-compact-show'),
      );
    }
    map.on('load', () => {
      if (buildings3d) {
        try {
          addBuildings3d(map);
        } catch {
          // style không có dữ liệu toà nhà: bỏ qua
        }
      }
      setLoaded(true);
    });
    // Chỉ sự kiện do người dùng (có originalEvent) mới tắt chế độ bám xe.
    const userMoved = (e: { originalEvent?: unknown }) => {
      if (e.originalEvent) onUserMoveRef.current?.();
    };
    map.on('dragstart', userMoved);
    map.on('zoomstart', userMoved);
    map.on('rotatestart', userMoved);
    map.on('pitchstart', userMoved);
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
      carMarker.current = null;
      stopMarkers.current = [];
    };
    // styleUrl/navControl chỉ dùng lúc tạo bản đồ
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Tuyến đường (chỉ phần còn lại khi biết vị trí xe)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    const coords: LngLat[] = geometry ? remainingLine(geometry, progress) : stops.map((s) => [s.lng, s.lat]);
    const data: GeoJSON.Feature<GeoJSON.LineString> = {
      type: 'Feature',
      properties: {},
      geometry: { type: 'LineString', coordinates: coords },
    };
    const src = map.getSource('route') as maplibregl.GeoJSONSource | undefined;
    if (src) {
      src.setData(data);
    } else {
      map.addSource('route', { type: 'geojson', data });
      map.addLayer({
        id: 'route',
        type: 'line',
        source: 'route',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': routeColor, 'line-width': routeWidth, 'line-opacity': 0.85 },
      });
    }
    map.setPaintProperty('route', 'line-color', routeColor);
    map.setPaintProperty('route', 'line-width', routeWidth);
  }, [geometry, stops, loaded, routeColor, routeWidth, progress?.seg, progress?.t]); // eslint-disable-line react-hooks/exhaustive-deps

  // Căn khung toàn tuyến khi không có camera điều khiển (chỉ khi tuyến đổi, không theo xe)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded || hasCamera) return;
    const coords: LngLat[] = geometry ?? stops.map((s) => [s.lng, s.lat]);
    if (coords.length === 0) return;
    const bounds = coords.reduce((b, c) => b.extend(c), new maplibregl.LngLatBounds(coords[0], coords[0]));
    map.fitBounds(bounds, { padding: 40, duration: 0, maxZoom: 14 });
  }, [geometry, stops, loaded, hasCamera]);

  // Biển giới hạn tốc độ phía trước xe
  const progressSeg = progress?.seg ?? -1;
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded || !limitSigns) return;
    if (!map.getSource('limits')) {
      try {
        addLimitLayers(map);
      } catch {
        return; // style không có glyph: bỏ qua biển
      }
    }
    const features: GeoJSON.Feature<GeoJSON.Point>[] = limitSigns
      .filter((s) => s.seg > progressSeg)
      .map((s) => ({
        type: 'Feature',
        properties: { kmh: s.kmh, estimated: s.estimated },
        geometry: { type: 'Point', coordinates: [s.lng, s.lat] },
      }));
    (map.getSource('limits') as maplibregl.GeoJSONSource).setData({ type: 'FeatureCollection', features });
  }, [limitSigns, progressSeg, loaded]);

  // Marker điểm dừng
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    stopMarkers.current.forEach((m) => m.remove());
    stopMarkers.current = stops.map((s) => {
      const el = document.createElement('div');
      el.className = 'stop-marker';
      el.textContent = String(s.seq + 1);
      return new maplibregl.Marker({ element: el })
        .setLngLat([s.lng, s.lat])
        .setPopup(new maplibregl.Popup({ offset: 14 }).setText(s.name))
        .addTo(map);
    });
  }, [stops, loaded]);

  // Trạng thái điểm dừng: đã qua / sắp tới
  useEffect(() => {
    if (nextStopSeq === undefined) return;
    stopMarkers.current.forEach((m, i) => {
      const seq = stops[i]?.seq;
      if (seq === undefined) return;
      const el = m.getElement();
      el.classList.toggle('is-done', nextStopSeq === null ? false : seq < nextStopSeq);
      el.classList.toggle('is-next', seq === nextStopSeq);
    });
  }, [nextStopSeq, stops, loaded]);

  // Khung nhìn theo camera. overview chỉ căn khi đổi mode/nonce (không giành lại khi xe chạy);
  // follow bám theo mỗi lần xe đổi vị trí.
  const carRef = useRef(car);
  carRef.current = car;
  const paddingKey = padding ? `${padding.top},${padding.bottom},${padding.left},${padding.right}` : '';
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded || !camera || camera.mode !== 'overview') return;
    const coords: LngLat[] = geometry ?? stops.map((s) => [s.lng, s.lat]);
    const c = carRef.current;
    const all: LngLat[] = c ? [...coords, [c.lng, c.lat]] : coords;
    if (all.length === 0) return;
    // Rời chế độ dẫn đường: trả bản đồ về phẳng, hướng bắc.
    if (map.getPitch() !== 0 || map.getBearing() !== 0) map.jumpTo({ pitch: 0, bearing: 0 });
    const bounds = all.reduce((b, p) => b.extend(p), new maplibregl.LngLatBounds(all[0], all[0]));
    map.fitBounds(bounds, { padding: padding ?? 40, duration: 600, maxZoom: 15 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera?.mode, camera?.nonce, loaded, geometry, stops, paddingKey]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded || !car || camera?.mode !== 'follow') return;
    map.easeTo({
      center: [car.lng, car.lat],
      zoom: Math.max(map.getZoom(), FOLLOW_ZOOM),
      padding: padding ?? undefined,
      duration: 800,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera?.mode, camera?.nonce, car, loaded, paddingKey]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded || !car || camera?.mode !== 'nav') return;
    map.easeTo({
      center: [car.lng, car.lat],
      bearing: navBearing ?? map.getBearing(),
      pitch: NAV_PITCH,
      zoom: navZoom(navSpeedKmh),
      padding: padding ?? undefined,
      duration: 900,
      easing: (x) => x,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera?.mode, camera?.nonce, car, loaded, paddingKey, navBearing, navSpeedKmh]);

  // Marker xe
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!car) {
      carMarker.current?.remove();
      carMarker.current = null;
      return;
    }
    if (!carMarker.current) {
      const el = document.createElement('div');
      el.className = 'car-marker';
      el.innerHTML = CAR_SVG;
      carMarker.current = new maplibregl.Marker({ element: el, rotationAlignment: 'map' })
        .setLngLat([car.lng, car.lat])
        .addTo(map);
    }
    carMarker.current.setLngLat([car.lng, car.lat]).setRotation(car.heading ?? 0);
  }, [car, loaded]);

  return <div ref={containerRef} data-testid="trip-map" className={className ?? 'h-80 w-full'} />;
}
