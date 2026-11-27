/**
 * Kiểm tra trước khi deploy: env, khoá Supabase, Auth, schema, RPC, RLS, owner, Realtime, Mapbox, app.
 *
 *   npm run preflight -- [--env-file <path>] [--app-url <url>] [--target local|production]
 *
 * Production điển hình:
 *   npx vercel env pull .env.production.local --environment=production
 *   npm run preflight -- --env-file .env.production.local --app-url https://<domain>
 *
 * Không bao giờ in giá trị bí mật (chỉ 6 ký tự đầu + độ dài). Thoát mã 1 nếu có ❌.
 */
import { loadEnvConfig } from '@next/env';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { MapboxRoutingProvider } from '../src/lib/routing/mapbox';
import { parseArgs, USAGE, type PreflightArgs } from '../src/lib/preflight/args';
import { parseEnvFile } from '../src/lib/preflight/env-file';
import { resolveTarget, validateEnv, vapidConfigured, type Env } from '../src/lib/preflight/env-rules';
import { checkKeyKinds } from '../src/lib/preflight/keys';
import {
  exitCode,
  fail,
  formatResult,
  formatSummary,
  ok,
  summarize,
  warn,
  type CheckResult,
} from '../src/lib/preflight/report';
import { maskEmail, redact } from '../src/lib/preflight/secrets';

const TIMEOUT_MS = 10_000;
const CORE_TABLES = ['trips', 'stops', 'positions', 'trip_progress'] as const;
const PUSH_TABLES = ['push_subscriptions', 'trip_notifications'] as const;
const SECRET_KEYS = [
  'NEXT_PUBLIC_SUPABASE_ANON_KEY',
  'SUPABASE_SERVICE_ROLE_KEY',
  'MAPBOX_ACCESS_TOKEN',
  'VAPID_PRIVATE_KEY',
];

/** fetch với timeout 10 s (kết hợp với signal sẵn có nếu có). */
const timedFetch: typeof fetch = (input, init) => {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  return fetch(input, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout });
};

let secrets: string[] = [];

/** Lý do lỗi ngắn gọn, đã che bí mật. */
function reason(e: unknown): string {
  if (e instanceof Error) {
    if (e.name === 'TimeoutError' || e.name === 'AbortError') return `quá thời gian ${TIMEOUT_MS / 1000} s`;
    const cause = (e as { cause?: { code?: string; message?: string } }).cause;
    const extra = cause?.code ?? cause?.message;
    return redact(`${e.message}${extra ? ` (${extra})` : ''}`, secrets).slice(0, 200);
  }
  if (typeof e === 'object' && e !== null && 'message' in e) return redact(String(e.message), secrets).slice(0, 200);
  return redact(String(e), secrets).slice(0, 200);
}

interface PgError {
  message: string;
  code?: string;
}
const pgReason = (error: PgError, status?: number) =>
  redact(`${error.code ? `${error.code}: ` : ''}${error.message || `HTTP ${status ?? '?'}`}`, secrets).slice(0, 200);

const results: CheckResult[] = [];

async function section(title: string, fn: () => Promise<CheckResult[]> | CheckResult[]): Promise<void> {
  console.log(`\n── ${title} ──`);
  let rs: CheckResult[];
  try {
    rs = await fn();
  } catch (e) {
    rs = [fail(title, reason(e))];
  }
  for (const r of rs) {
    console.log(redact(formatResult(r), secrets));
    results.push(r);
  }
}

function loadEnv(args: PreflightArgs): { env: Env; sources: string } {
  const { loadedEnvFiles } = loadEnvConfig(process.cwd(), false, { info: () => {}, error: console.error });
  let sources = loadedEnvFiles.map((f) => f.path).join(', ') || '(không có file .env*)';
  if (args.envFile) {
    const path = resolve(args.envFile);
    const parsed = parseEnvFile(readFileSync(path, 'utf8'));
    Object.assign(process.env, parsed); // --env-file GHI ĐÈ
    sources += ` + ${args.envFile} (${Object.keys(parsed).length} biến, ghi đè)`;
  }
  return { env: process.env, sources };
}

function makeClient(url: string, key: string): SupabaseClient {
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: timedFetch },
  });
}

function isMissingTable(error: PgError, status: number): boolean {
  return error.code === 'PGRST205' || error.code === '42P01' || status === 404;
}

async function tableCheck(client: SupabaseClient, table: string, phase3: boolean): Promise<CheckResult> {
  const { error, count, status } = await client.from(table).select('*', { head: true, count: 'exact' });
  if (!error) return ok(table, `có (${count ?? '?'} dòng)`);
  if (isMissingTable(error, status)) {
    return phase3 ? warn(table, 'không có — migration GĐ3 chưa áp') : fail(table, 'không có — chưa chạy supabase db push');
  }
  return (phase3 ? warn : fail)(table, pgReason(error, status));
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log(USAGE);
    return;
  }
  const { env, sources } = loadEnv(args);
  secrets = SECRET_KEYS.map((k) => env[k] ?? '').filter(Boolean);

  const url = (env.NEXT_PUBLIC_SUPABASE_URL ?? '').trim().replace(/\/+$/, '');
  const anonKey = (env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '').trim();
  const serviceKey = (env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();
  const target = resolveTarget(args.target, url);
  const appUrl = args.appUrl ?? (target === 'production' ? env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, '') : undefined);

  console.log('Route Tracker — preflight');
  console.log(`Target: ${target}${args.target ? '' : ' (tự nhận theo NEXT_PUBLIC_SUPABASE_URL)'}`);
  console.log(`Env: ${sources}`);

  await section('1. Biến môi trường', () => validateEnv(env, target));
  await section('2. Loại khoá Supabase', () => checkKeyKinds({ url, anonKey, serviceKey }));

  let urlOk = false;
  try {
    urlOk = !!url && !!new URL(url);
  } catch {
    urlOk = false;
  }
  const skip = (name: string, what: string) => [fail(name, `bỏ qua — thiếu/không hợp lệ ${what}`)];
  const anon = urlOk && anonKey ? makeClient(url, anonKey) : null;
  const svc = urlOk && serviceKey ? makeClient(url, serviceKey) : null;

  await section('3. Cài đặt Auth', async () => {
    if (!urlOk || !anonKey) return skip('Auth settings', 'NEXT_PUBLIC_SUPABASE_URL / ANON_KEY');
    const res = await timedFetch(`${url}/auth/v1/settings`, { headers: { apikey: anonKey } });
    if (!res.ok) return [fail('Auth settings', `HTTP ${res.status}`)];
    const s = (await res.json()) as { disable_signup?: boolean; mailer_autoconfirm?: boolean; external?: Record<string, boolean> };
    return [
      s.disable_signup === true
        ? ok('Đăng ký mới', 'đã tắt (disable_signup=true)')
        : fail('Đăng ký mới', 'đang BẬT — tắt "Allow new users to sign up" (Authentication → Sign In / Providers)'),
      s.external?.google ? ok('Google provider', 'bật') : fail('Google provider', 'tắt — app chỉ đăng nhập bằng Google (Authentication → Sign In / Providers → Google)'),
      s.external?.email
        ? warn('Email provider', 'đang bật — app không dùng; nên tắt để không ai yêu cầu được link đăng nhập qua email')
        : ok('Email provider', 'tắt'),
      ok('mailer_autoconfirm', String(s.mailer_autoconfirm ?? '(không rõ)')),
    ];
  });

  await section('4. Schema cơ sở dữ liệu', async () => {
    if (!svc) return skip('Schema', 'NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY');
    const out: CheckResult[] = [];
    for (const t of CORE_TABLES) out.push(await tableCheck(svc, t, false));
    if (vapidConfigured(env)) for (const t of PUSH_TABLES) out.push(await tableCheck(svc, t, true));
    return out;
  });

  await section('5. RPC apply_position_batch', async () => {
    if (!svc || !anon) return skip('RPC', 'URL / khoá Supabase');
    const id = randomUUID();
    const params = { p_trip: id, p_positions: [], p_progress: { trip_id: id }, p_stops: [] };
    const out: CheckResult[] = [];

    const s = await svc.rpc('apply_position_batch', params);
    if (s.error) {
      out.push(
        fail(
          'service_role',
          s.error.code === 'PGRST202' ? 'hàm không tồn tại — chưa chạy supabase db push' : pgReason(s.error, s.status),
        ),
      );
    } else if (s.data === false) {
      out.push(ok('service_role', 'trả false cho chuyến không tồn tại (đúng)'));
    } else {
      out.push(fail('service_role', `kết quả bất ngờ: ${JSON.stringify(s.data)}`));
    }

    const a = await anon.rpc('apply_position_batch', params);
    if (a.error) out.push(ok('anon bị từ chối', pgReason(a.error, a.status)));
    else out.push(fail('anon bị từ chối', `anon gọi được RPC (trả ${JSON.stringify(a.data)}) — thiếu REVOKE execute`));
    return out;
  });

  await section('6. RLS (anon)', async () => {
    if (!anon) return skip('RLS', 'NEXT_PUBLIC_SUPABASE_URL / ANON_KEY');
    const out: CheckResult[] = [];
    for (const t of CORE_TABLES) {
      const { data, error, status } = await anon.from(t).select('*').limit(1);
      if (error) out.push(ok(t, `bị từ chối (${pgReason(error, status)})`));
      else if (!data?.length) out.push(ok(t, 'anon đọc được 0 dòng'));
      else out.push(fail(t, `anon đọc được dữ liệu — RLS hỏng!`));
    }
    return out;
  });

  await section('7. Tài khoản owner', async () => {
    if (!svc) return skip('Owner', 'NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY');
    const perPage = 1000;
    const emails = new Set<string>();
    for (let page = 1; page <= 100; page++) {
      const { data, error } = await svc.auth.admin.listUsers({ page, perPage });
      if (error) return [fail('listUsers', reason(error))];
      for (const u of data.users) if (u.email) emails.add(u.email.toLowerCase());
      if (data.users.length < perPage) break;
    }
    const owners = (env.OWNER_EMAILS ?? '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
    const out: CheckResult[] = [];
    if (!owners.length) out.push(fail('OWNER_EMAILS', 'trống'));
    for (const o of owners) {
      out.push(
        emails.has(o)
          ? ok(maskEmail(o), 'đã có tài khoản')
          : fail(maskEmail(o), 'chưa có tài khoản — chạy: npx tsx scripts/create-owner.ts <email>'),
      );
    }
    const extras = [...emails].filter((e) => !owners.includes(e));
    if (extras.length) {
      const list = extras.slice(0, 10).map(maskEmail).join(', ');
      out.push(warn('User ngoài OWNER_EMAILS', `${extras.length}: ${list}${extras.length > 10 ? ', …' : ''}`));
    } else {
      out.push(ok('User ngoài OWNER_EMAILS', `không có (tổng ${emails.size} user)`));
    }
    return out;
  });

  await section('8. Realtime broadcast', async () => {
    if (!urlOk || !serviceKey) return skip('Broadcast', 'NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY');
    const topic = `preflight:${randomBytes(6).toString('hex')}`;
    const res = await timedFetch(`${url}/realtime/v1/api/broadcast`, {
      method: 'POST',
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [{ topic, event: 'ping', payload: { at: Date.now() }, private: false }] }),
    });
    const text = await res.text().catch(() => '');
    return res.ok
      ? [ok('POST /realtime/v1/api/broadcast', `HTTP ${res.status} (topic ${topic})`)]
      : [fail('POST /realtime/v1/api/broadcast', `HTTP ${res.status} ${redact(text, secrets).slice(0, 200)}`)];
  });

  await section('9. Mapbox', async () => {
    const token = (env.MAPBOX_ACCESS_TOKEN ?? '').trim();
    if (!token) return [fail('Mapbox', 'thiếu MAPBOX_ACCESS_TOKEN — không thể tính tuyến')];
    const prefix = token.split('.')[0];
    const out: CheckResult[] = [
      ['pk', 'sk', 'tk'].includes(prefix)
        ? ok('Loại token', `${prefix}. (dùng phía server, cả pk. và sk. đều được)`)
        : warn('Loại token', `tiền tố lạ "${prefix.slice(0, 3)}" — token Mapbox thường bắt đầu bằng pk. hoặc sk.`),
    ];
    try {
      const r = await new MapboxRoutingProvider(token, timedFetch).route([
        { lat: 10.7769, lng: 106.7009 }, // TP.HCM
        { lat: 10.9574, lng: 106.8427 }, // Biên Hòa
      ]);
      const withSpeed = r.segMaxspeedKmh.filter((v) => v !== null).length;
      out.push(
        ok(
          'Tuyến TP.HCM → Biên Hòa',
          `${(r.totalDistanceM / 1000).toFixed(1)} km, ${r.geometry.length} toạ độ, maxspeed ${withSpeed}/${r.segMaxspeedKmh.length} đoạn`,
        ),
      );
    } catch (e) {
      out.push(fail('Tuyến TP.HCM → Biên Hòa', reason(e)));
    }
    return out;
  });

  await section('10. Ứng dụng', async () => {
    if (!appUrl) return [warn('App', 'bỏ qua — truyền --app-url <url> để kiểm tra app đã deploy')];
    try {
      new URL(appUrl);
    } catch {
      return [fail('App', `URL không hợp lệ: ${appUrl}`)];
    }
    const get = async (path: string) => {
      const res = await timedFetch(`${appUrl}${path}`, { redirect: 'manual' });
      await res.body?.cancel().catch(() => {});
      return res;
    };
    const out: CheckResult[] = [];

    let login: Response;
    try {
      login = await get('/login');
    } catch (e) {
      return [fail('GET /login', `không kết nối được ${appUrl}: ${reason(e)}`)];
    }
    out.push(login.status === 200 ? ok('GET /login', '200') : fail('GET /login', `HTTP ${login.status} (mong đợi 200)`));

    try {
      const root = await get('/');
      const loc = root.headers.get('location');
      const path = loc ? new URL(loc, appUrl).pathname : null;
      out.push(
        root.status >= 300 && root.status < 400 && path === '/login'
          ? ok('GET / (không cookie)', `${root.status} → /login`)
          : fail('GET / (không cookie)', `HTTP ${root.status}${loc ? ` → ${path}` : ''} (mong đợi redirect /login)`),
      );
    } catch (e) {
      out.push(fail('GET / (không cookie)', reason(e)));
    }

    try {
      const api = await get('/api/t/AAAAAAAAAAAAAAAAAAAAAA');
      out.push(
        api.status === 404 ? ok('GET /api/t/<token lạ>', '404') : fail('GET /api/t/<token lạ>', `HTTP ${api.status} (mong đợi 404)`),
      );
      const robots = api.headers.get('x-robots-tag') ?? '';
      out.push(
        /noindex/i.test(robots)
          ? ok('x-robots-tag', robots)
          : warn('x-robots-tag', 'thiếu noindex trên phản hồi 404 của /api/t'),
      );
    } catch (e) {
      out.push(fail('GET /api/t/<token lạ>', reason(e)));
    }

    if (appUrl.startsWith('https:')) {
      const hsts = login.headers.get('strict-transport-security');
      out.push(hsts ? ok('HSTS', hsts) : warn('HSTS', 'thiếu header strict-transport-security'));
    }
    return out;
  });

  console.log(`\n${formatSummary(summarize(results))}`);
  process.exitCode = exitCode(results);
}

main().catch((e) => {
  console.error(reason(e));
  process.exitCode = 1;
});
