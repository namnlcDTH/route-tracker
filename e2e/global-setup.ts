import { createClient } from '@supabase/supabase-js';

/**
 * Dọn chuyến của tài khoản E2E trước mỗi lần chạy, để dữ liệu test không dồn lại.
 * Chỉ chạy trên Supabase local và với email bắt đầu bằng "e2e", để không bao giờ xoá
 * chuyến thật (kể cả khi ai đó đặt nhầm E2E_OWNER_EMAIL thành email chủ chuyến).
 */
export default async function globalSetup() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
  const email = (process.env.E2E_OWNER_EMAIL ?? '').toLowerCase();
  if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url)) {
    console.warn(`[e2e] Bỏ qua dọn dữ liệu: ${url} không phải Supabase local.`);
    return;
  }
  if (!email.startsWith('e2e')) {
    throw new Error(`E2E_OWNER_EMAIL phải là tài khoản riêng cho E2E (bắt đầu bằng "e2e"), đang là "${email}".`);
  }

  const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const { data, error } = await admin.auth.admin.listUsers({ perPage: 1000 });
  if (error) throw error;
  const user = data.users.find((u) => u.email?.toLowerCase() === email);
  if (!user) return;
  // Điểm dừng, vị trí, tiến độ, đăng ký push… xoá theo (on delete cascade).
  const { error: delError, count } = await admin.from('trips').delete({ count: 'exact' }).eq('owner_id', user.id);
  if (delError) throw delError;
  if (count) console.log(`[e2e] Đã xoá ${count} chuyến cũ của ${email}.`);

  // Phiên đăng nhập cũ của tài khoản E2E (test trang Tài khoản đếm số phiên theo thiết bị).
  const { data: sessions, error: listError } = await admin.rpc('list_user_sessions', { p_user_id: user.id });
  if (listError) throw listError;
  for (const s of (sessions ?? []) as { id: string }[]) {
    const { error: revokeError } = await admin.rpc('revoke_user_session', { p_user_id: user.id, p_session_id: s.id });
    if (revokeError) throw revokeError;
  }
}
