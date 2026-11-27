export interface DeviceInfo {
  /** Ví dụ "Chrome trên Windows", "Safari trên iPhone". */
  label: string;
  kind: 'phone' | 'tablet' | 'desktop' | 'unknown';
}

const BROWSERS: [RegExp, string][] = [
  [/EdgA?\/|Edg\//, 'Edge'],
  [/OPR\/|Opera/, 'Opera'],
  [/SamsungBrowser\//, 'Samsung Internet'],
  [/CriOS\//, 'Chrome'],
  [/FxiOS\//, 'Firefox'],
  [/Firefox\//, 'Firefox'],
  [/Chrome\//, 'Chrome'],
  [/Safari\//, 'Safari'],
];

/** Nhận dạng thô trình duyệt và hệ điều hành từ User-Agent, đủ để người dùng nhận ra thiết bị của mình. */
export function describeUserAgent(ua: string | null | undefined): DeviceInfo {
  if (!ua) return { label: 'Thiết bị không rõ', kind: 'unknown' };

  let os = '';
  let kind: DeviceInfo['kind'] = 'desktop';
  if (/iPhone/.test(ua)) [os, kind] = ['iPhone', 'phone'];
  else if (/iPad/.test(ua)) [os, kind] = ['iPad', 'tablet'];
  else if (/Android/.test(ua)) [os, kind] = ['Android', /Mobile/.test(ua) ? 'phone' : 'tablet'];
  else if (/Windows/.test(ua)) os = 'Windows';
  else if (/Mac OS X|Macintosh/.test(ua)) os = 'macOS';
  else if (/CrOS/.test(ua)) os = 'ChromeOS';
  else if (/Linux/.test(ua)) os = 'Linux';

  const browser = BROWSERS.find(([re]) => re.test(ua))?.[1];
  if (!browser && !os) return { label: 'Thiết bị không rõ', kind: 'unknown' };
  if (!browser) return { label: os, kind };
  if (!os) return { label: browser, kind };
  return { label: `${browser} trên ${os}`, kind };
}
