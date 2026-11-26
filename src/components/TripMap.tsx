'use client';

import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef, useState } from 'react';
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

interface Props {
  /** null = chưa có tuyến, nối thẳng các điểm dừng */
  geometry: LngLat[] | null;
  stops: MapStop[];
  car: CarPosition | null;
  className?: string;
}

const STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
const CAR_SVG =
  '<svg viewBox="0 0 24 24" width="28" height="28"><path d="M12 2 L20 21 L12 17 L4 21 Z" fill="#dc2626" stroke="#fff" stroke-width="1.5"/></svg>';

export function TripMap({ geometry, stops, car, className }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const stopMarkers = useRef<maplibregl.Marker[]>([]);
  const carMarker = useRef<maplibregl.Marker | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const map = new maplibregl.Map({
      container: containerRef.current!,
      style: STYLE_URL,
      center: [106.7, 10.8],
      zoom: 5,
    });
    map.addControl(new maplibregl.NavigationControl(), 'top-right');
    map.on('load', () => setLoaded(true));
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
      carMarker.current = null;
      stopMarkers.current = [];
    };
  }, []);

  // Tuyến đường + căn khung
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    const coords: LngLat[] = geometry ?? stops.map((s) => [s.lng, s.lat]);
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
        paint: { 'line-color': '#2563eb', 'line-width': 5, 'line-opacity': 0.8 },
      });
    }
    if (coords.length > 0) {
      const bounds = coords.reduce(
        (b, c) => b.extend(c),
        new maplibregl.LngLatBounds(coords[0], coords[0]),
      );
      map.fitBounds(bounds, { padding: 40, duration: 0, maxZoom: 14 });
    }
  }, [geometry, stops, loaded]);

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

  return <div ref={containerRef} data-testid="trip-map" className={className ?? 'h-80 w-full rounded'} />;
}
