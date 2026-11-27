import { createClient } from '@supabase/supabase-js';

/**
 * Dọn dữ liệu của các tài khoản E2E (email bắt đầu bằng "e2e") trước mỗi lần chạy: chuyến đi và
 * phiên đăng nhập. Chỉ chạy trên Supabase local và chỉ đụng tới email bắt đầu bằng "e2e", để không
 * bao giờ xoá dữ liệu thật.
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
  const users = data.users.filter((u) => u.email?.toLowerCase().startsWith('e2e'));
  let trips = 0;
  for (const user of users) {
    // Điểm dừng, vị trí, tiến độ, đăng ký push… xoá theo (on delete cascade).
    const { error: delError, count } = await admin.from('trips').delete({ count: 'exact' }).eq('owner_id', user.id);
    if (delError) throw delError;
    trips += count ?? 0;

    // Phiên đăng nhập cũ (test trang Tài khoản đếm số phiên theo thiết bị).
    const { data: sessions, error: listError } = await admin.rpc('list_user_sessions', { p_user_id: user.id });
    if (listError) throw listError;
    for (const s of (sessions ?? []) as { id: string }[]) {
      const { error: revokeError } = await admin.rpc('revoke_user_session', { p_user_id: user.id, p_session_id: s.id });
      if (revokeError) throw revokeError;
    }
  }
  if (trips) console.log(`[e2e] Đã xoá ${trips} chuyến cũ của ${users.length} tài khoản E2E.`);
}
