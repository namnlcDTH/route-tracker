import type { Target } from './args';
import { fail, ok, warn, type CheckResult } from './report';
import { isLocalUrl, maskSecret } from './secrets';

export type Env = Record<string, string | undefined>;

export const VAPID_VARS = ['NEXT_PUBLIC_VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT'] as const;

const SECRET_VARS = new Set(['NEXT_PUBLIC_SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'MAPBOX_ACCESS_TOKEN']);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function resolveTarget(flag: Target | undefined, supabaseUrl: string | undefined): Target {
  if (flag) return flag;
  return isLocalUrl(supabaseUrl) ? 'local' : 'production';
}

const get = (env: Env, k: string) => (env[k] ?? '').trim();

export function vapidConfigured(env: Env): boolean {
  return VAPID_VARS.every((k) => get(env, k));
}

function checkUrl(name: string, value: string, target: Target): CheckResult {
  let u: URL;
  try {
    u = new URL(value);
  } catch {
    return fail(name, `không phải URL hợp lệ: "${value}"`);
  }
  const problems: string[] = [];
  if (u.protocol !== 'https:') problems.push('không phải https');
  if (isLocalUrl(value)) problems.push('trỏ về localhost');
  if (!problems.length) return ok(name, value);
  const detail = `${value} (${problems.join(', ')})`;
  return target === 'production' ? fail(name, `${detail} — production cần https và domain thật`) : warn(name, `${detail} — chấp nhận cho local`);
}

/** Quy tắc biến môi trường theo target. Giá trị bí mật luôn được che. */
export function validateEnv(env: Env, target: Target): CheckResult[] {
  const out: CheckResult[] = [];
  const fakeRouting = get(env, 'ROUTING_PROVIDER') === 'fake';

  for (const k of ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'MAPBOX_ACCESS_TOKEN', 'NEXT_PUBLIC_APP_URL']) {
    const v = get(env, k);
    if (!v) {
      if (k === 'MAPBOX_ACCESS_TOKEN' && target === 'local' && fakeRouting) {
        out.push(warn(k, 'thiếu — tạm chấp nhận vì ROUTING_PROVIDER=fake (local)'));
      } else {
        out.push(fail(k, 'thiếu'));
      }
      continue;
    }
    if (k === 'NEXT_PUBLIC_SUPABASE_URL' || k === 'NEXT_PUBLIC_APP_URL') {
      out.push(checkUrl(k, v, target));
    } else {
      out.push(ok(k, SECRET_VARS.has(k) ? maskSecret(v) : v));
    }
  }

  // Mọi tài khoản Google đều đăng nhập được; BLOCKED_EMAILS (tuỳ chọn) chặn từng người.
  const blocked = get(env, 'BLOCKED_EMAILS');
  if (!blocked) {
    out.push(ok('BLOCKED_EMAILS', 'chưa đặt (không chặn ai)'));
  } else {
    const emails = blocked.split(',').map((e) => e.trim()).filter(Boolean);
    const bad = emails.filter((e) => !EMAIL_RE.test(e));
    out.push(bad.length ? fail('BLOCKED_EMAILS', `${bad.length} email không hợp lệ`) : ok('BLOCKED_EMAILS', `chặn ${emails.length} email`));
  }
  const limit = get(env, 'TRIP_CREATE_DAILY_LIMIT');
  if (!limit) out.push(ok('TRIP_CREATE_DAILY_LIMIT', 'chưa đặt (mặc định 20 chuyến/người/24 giờ)'));
  else if (!/^\d+$/.test(limit)) out.push(fail('TRIP_CREATE_DAILY_LIMIT', `"${limit}" không phải số nguyên ≥ 0`));
  else if (limit === '0') out.push(warn('TRIP_CREATE_DAILY_LIMIT', '0 = không giới hạn — ai cũng tạo chuyến (gọi Mapbox) không giới hạn'));
  else out.push(ok('TRIP_CREATE_DAILY_LIMIT', `${limit} chuyến/người/24 giờ`));

  for (const k of ['ROUTING_PROVIDER', 'PUSH_PROVIDER']) {
    const v = get(env, k);
    if (!v) out.push(ok(k, 'chưa đặt (đúng)'));
    else if (target === 'production') out.push(fail(k, `=${v} — phải để trống ở production (chỉ dùng cho E2E/dev)`));
    else out.push(warn(k, `=${v} — chấp nhận cho local, phải bỏ ở production`));
  }

  const name = 'Web Push (VAPID)';
  const set = VAPID_VARS.filter((k) => get(env, k));
  if (!set.length) {
    out.push(warn(name, 'chưa cấu hình Web Push (GĐ3)'));
  } else if (set.length < VAPID_VARS.length) {
    const missing = VAPID_VARS.filter((k) => !get(env, k));
    out.push(fail(name, `cấu hình dở dang — thiếu ${missing.join(', ')}`));
  } else {
    const subject = get(env, 'VAPID_SUBJECT');
    if (!/^(mailto:|https:)/.test(subject)) out.push(fail(name, `VAPID_SUBJECT phải bắt đầu bằng mailto: hoặc https: (nhận "${subject}")`));
    else out.push(ok(name, `đủ 3 biến, subject=${subject}, private key ${maskSecret(get(env, 'VAPID_PRIVATE_KEY'))}`));
  }
  return out;
}
