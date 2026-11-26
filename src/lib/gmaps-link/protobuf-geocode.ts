import type { LatLng } from '@/lib/types';

function toBytes(entry: string): Uint8Array | null {
  let b64 = entry.trim().replace(/ /g, '+').replace(/-/g, '+').replace(/_/g, '/');
  if (!b64) return null;
  while (b64.length % 4) b64 += '=';
  try {
    return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

export function decodeGeocodeEntry(entry: string): LatLng | null {
  const bytes = toBytes(entry);
  if (!bytes || bytes.length === 0) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let i = 0;
  let lat: number | null = null;
  let lng: number | null = null;

  const readVarint = (): number => {
    let shift = 0;
    let result = 0;
    while (i < bytes.length) {
      const b = bytes[i++];
      result += (b & 0x7f) * 2 ** shift;
      if ((b & 0x80) === 0) return result;
      shift += 7;
      if (shift > 63) throw new Error('varint too long');
    }
    throw new Error('truncated varint');
  };

  try {
    while (i < bytes.length) {
      const key = readVarint();
      const field = Math.floor(key / 8);
      const wire = key % 8;
      if (wire === 5) {
        if (i + 4 > bytes.length) return null;
        const v = view.getInt32(i, true);
        i += 4;
        if (field === 2) lat = v / 1e6;
        else if (field === 3) lng = v / 1e6;
      } else if (wire === 0) {
        readVarint();
      } else if (wire === 1) {
        i += 8;
      } else if (wire === 2) {
        i += readVarint();
      } else {
        return null;
      }
    }
  } catch {
    return null;
  }
  if (!(i <= bytes.length)) return null;
  if (lat === null || lng === null || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat, lng };
}
