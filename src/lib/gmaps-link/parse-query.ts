import type { ParsedStop } from '@/lib/types';
import { decodeGeocodeEntry } from './protobuf-geocode';
import { parseLatLngName } from './latlng-name';
import { fail, MAX_STOPS, type ParseResult } from './types';

/** Đọc tham số thô (không đổi '+' thành khoảng trắng – base64 có thể chứa '+'). */
function readRawParam(search: string, key: string): string | null {
  for (const part of search.replace(/^\?/, '').split('&')) {
    const eq = part.indexOf('=');
    const k = eq < 0 ? part : part.slice(0, eq);
    if (k === key) {
      try {
        return decodeURIComponent(eq < 0 ? '' : part.slice(eq + 1));
      } catch {
        return null;
      }
    }
  }
  return null;
}

export function parseQueryUrl(url: URL): ParseResult {
  const saddr = url.searchParams.get('saddr')?.trim();
  const daddr = url.searchParams.get('daddr');
  if (!saddr || !daddr) return fail('UNSUPPORTED_FORMAT');

  const names = [saddr, ...daddr.split(/\s+to:/)].map((s) => s.trim()).filter(Boolean);
  if (names.length > MAX_STOPS) return fail('TOO_MANY_STOPS');
  const rawGeocode = readRawParam(url.search, 'geocode');
  const codes = rawGeocode === null ? [] : rawGeocode.split(';');

  if (rawGeocode !== null && names.some((n) => !parseLatLngName(n)) && codes.length !== names.length) {
    return fail('UNRESOLVED_STOPS', names.filter((n) => !parseLatLngName(n)));
  }

  const stops: ParsedStop[] = [];
  const missing: string[] = [];
  names.forEach((name, i) => {
    const coord = parseLatLngName(name) ?? (codes[i] ? decodeGeocodeEntry(codes[i]) : null);
    if (coord) stops.push({ name, ...coord });
    else missing.push(name);
  });
  if (missing.length) return fail('UNRESOLVED_STOPS', missing);
  return { ok: true, stops };
}
