import { fail, ok, warn, type CheckResult } from './report';
import { decodeJwtPayload, maskSecret, projectRefFromUrl } from './secrets';

type Kind = 'anon' | 'service_role';

const NEW_KEY_NOTE =
  'app được kiểm thử với khoá JWT legacy (Project Settings → API Keys → Legacy API keys); xác thực REST broadcast của Realtime với khoá mới có thể khác';

interface KeyInfo {
  result: CheckResult;
  ref: string | null;
}

function checkKey(name: string, key: string, expected: Kind, urlRef: string | null): KeyInfo {
  const masked = maskSecret(key);
  if (!key) return { result: fail(name, 'thiếu'), ref: null };

  if (key.startsWith('sb_publishable_')) {
    return expected === 'anon'
      ? { result: warn(name, `khoá publishable mới (${masked}) — ${NEW_KEY_NOTE}`), ref: null }
      : { result: fail(name, `đây là khoá publishable (anon), không phải service role (${masked})`), ref: null };
  }
  if (key.startsWith('sb_secret_')) {
    return expected === 'service_role'
      ? { result: warn(name, `khoá secret mới (${masked}) — ${NEW_KEY_NOTE}`), ref: null }
      : { result: fail(name, `đây là khoá secret (service role) — KHÔNG được dùng làm anon key (${masked})`), ref: null };
  }

  const payload = decodeJwtPayload(key);
  if (!payload) return { result: fail(name, `không giải mã được JWT (${masked})`), ref: null };

  const role = typeof payload.role === 'string' ? payload.role : '(không có)';
  const ref = typeof payload.ref === 'string' ? payload.ref.toLowerCase() : null;
  const iss = typeof payload.iss === 'string' ? payload.iss : null;
  const issRef = iss ? projectRefFromUrl(iss) : null;
  const desc = `role=${role}${ref ? ` ref=${ref}` : ''}${iss ? ` iss=${iss}` : ''} (${masked})`;

  if (role !== expected) {
    const hint =
      role === 'service_role'
        ? ' — đây là service key, KHÔNG được để lộ làm anon key'
        : role === 'anon'
          ? ' — đây là anon key'
          : '';
    return { result: fail(name, `mong đợi role=${expected}, nhận ${desc}${hint}`), ref };
  }
  if (urlRef && ref && ref !== urlRef) {
    return { result: fail(name, `ref=${ref} không khớp project URL (${urlRef}) — ${desc}`), ref };
  }
  if (urlRef && issRef && issRef !== urlRef) {
    return { result: fail(name, `iss thuộc project ${issRef}, không khớp project URL (${urlRef}) — ${desc}`), ref };
  }
  return { result: ok(name, desc), ref: ref ?? issRef };
}

/** Kiểm tra loại khoá Supabase (giải mã JWT, không xác minh). Không bao giờ in giá trị đầy đủ. */
export function checkKeyKinds(input: { url: string; anonKey: string; serviceKey: string }): CheckResult[] {
  const urlRef = projectRefFromUrl(input.url);
  const anon = checkKey('NEXT_PUBLIC_SUPABASE_ANON_KEY', input.anonKey, 'anon', urlRef);
  const service = checkKey('SUPABASE_SERVICE_ROLE_KEY', input.serviceKey, 'service_role', urlRef);
  const out = [anon.result, service.result];
  if (anon.ref && service.ref && anon.ref !== service.ref) {
    out.push(fail('Cặp khoá', `anon (ref=${anon.ref}) và service (ref=${service.ref}) thuộc hai project khác nhau`));
  }
  return out;
}
