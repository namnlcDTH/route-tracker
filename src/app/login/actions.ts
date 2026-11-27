'use server';

import { redirect } from 'next/navigation';
import { publicEnv } from '@/lib/env';
import { createSupabaseServerClient } from '@/lib/supabase/server';

/** Bắt đầu đăng nhập Google (OAuth PKCE): verifier lưu vào cookie, rồi chuyển sang trang Google. */
export async function signInWithGoogle() {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${publicEnv.appUrl}/auth/callback`,
      // Luôn cho chọn tài khoản, tránh tự vào bằng tài khoản Google không phải chủ chuyến.
      queryParams: { prompt: 'select_account' },
    },
  });
  if (error || !data.url) {
    console.error('signInWithOAuth', error?.message);
    redirect('/login?error=google');
  }
  redirect(data.url);
}

/** Đăng xuất phiên trên thiết bị này. */
export async function signOut() {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut({ scope: 'local' });
  redirect('/login?signed_out=1');
}
