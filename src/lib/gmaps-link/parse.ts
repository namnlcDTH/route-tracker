import { parsePathUrl } from './parse-path';
import { parseQueryUrl } from './parse-query';
import { fail, type ParseResult } from './types';

export const GOOGLE_HOSTS = new Set(['maps.google.com', 'www.google.com', 'google.com']);
export const MIN_STOPS = 2;
export const MAX_STOPS = 25;

export function parseExpandedUrl(input: string): ParseResult {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return fail('NOT_GOOGLE_MAPS');
  }
  if (!GOOGLE_HOSTS.has(url.hostname)) return fail('NOT_GOOGLE_MAPS');

  const r = url.pathname.startsWith('/maps/dir')
    ? parsePathUrl(url)
    : url.searchParams.has('daddr')
      ? parseQueryUrl(url)
      : fail('UNSUPPORTED_FORMAT');
  if (!r.ok) return r;
  if (r.stops.length < MIN_STOPS) return fail('TOO_FEW_STOPS');
  if (r.stops.length > MAX_STOPS) return fail('TOO_MANY_STOPS');
  return r;
}
