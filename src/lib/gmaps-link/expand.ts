import { GOOGLE_HOSTS } from './parse';

export const SHORT_HOSTS = new Set(['maps.app.goo.gl', 'goo.gl']);
const MAX_HOPS = 5;

export class LinkError extends Error {
  constructor(public readonly code: 'NOT_GOOGLE_MAPS' | 'EXPAND_FAILED') {
    super(code);
    this.name = 'LinkError';
  }
}

/**
 * Trả về URL Google Maps đầy đủ. Chỉ fetch host rút gọn trong danh sách cho phép,
 * không tự theo redirect, và kiểm host trước mỗi lần fetch (chống SSRF).
 */
export async function expandLink(input: string, fetchImpl: typeof fetch = fetch): Promise<string> {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    throw new LinkError('NOT_GOOGLE_MAPS');
  }

  for (let hop = 0; ; hop++) {
    if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new LinkError('NOT_GOOGLE_MAPS');
    if (GOOGLE_HOSTS.has(url.hostname)) return url.toString();
    if (!SHORT_HOSTS.has(url.hostname)) throw new LinkError('NOT_GOOGLE_MAPS');
    if (hop >= MAX_HOPS) throw new LinkError('EXPAND_FAILED');

    let res: Response;
    try {
      res = await fetchImpl(url.toString(), { redirect: 'manual' });
    } catch {
      throw new LinkError('EXPAND_FAILED');
    }
    const location = res.headers.get('location');
    if (res.status < 300 || res.status >= 400 || !location) throw new LinkError('EXPAND_FAILED');
    url = new URL(location, url);
  }
}
