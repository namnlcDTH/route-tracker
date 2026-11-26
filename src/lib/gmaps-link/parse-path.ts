import { parseLatLngName } from './latlng-name';
import { fail, type ParseResult } from './types';

export function parsePathUrl(url: URL): ParseResult {
  const parts = url.pathname.split('/');
  const dirIdx = parts.indexOf('dir');
  if (dirIdx < 0) return fail('UNSUPPORTED_FORMAT');

  const names: string[] = [];
  let data = '';
  for (const seg of parts.slice(dirIdx + 1)) {
    if (seg.startsWith('@')) continue;
    if (seg.startsWith('data=')) {
      data = seg;
      continue;
    }
    let name: string;
    try {
      name = decodeURIComponent(seg.replace(/\+/g, ' ')).trim();
    } catch {
      return fail('UNSUPPORTED_FORMAT');
    }
    if (name) names.push(name);
  }

  const coords = [...data.matchAll(/!1d(-?\d+(?:\.\d+)?)!2d(-?\d+(?:\.\d+)?)/g)].map((m) => ({
    lng: Number(m[1]),
    lat: Number(m[2]),
  }));
  const needCoords = names.filter((n) => !parseLatLngName(n));
  if (coords.length !== needCoords.length) return fail('UNRESOLVED_STOPS', needCoords);

  let k = 0;
  const stops = names.map((name) => {
    const c = parseLatLngName(name) ?? coords[k++];
    return { name, lat: c.lat, lng: c.lng };
  });
  return { ok: true, stops };
}
