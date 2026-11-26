/** Host dịch vụ push của trình duyệt. Server sẽ POST tới endpoint nên phải chặn mọi host khác (SSRF). */
const EXACT_HOSTS = ['fcm.googleapis.com', 'updates.push.services.mozilla.com'];
const SUFFIX_HOSTS = ['.push.apple.com', '.notify.windows.com'];

export function isAllowedPushEndpoint(raw: string): boolean {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return false;
  }
  if (u.protocol !== 'https:' || u.port !== '' || u.username !== '' || u.password !== '') return false;
  const host = u.hostname.toLowerCase();
  return EXACT_HOSTS.includes(host) || SUFFIX_HOSTS.some((s) => host.endsWith(s) && host.length > s.length);
}
