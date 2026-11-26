'use server';

import { redirect } from 'next/navigation';
import { isOwnerEmail } from '@/lib/auth/owner';
import { publicEnv } from '@/lib/env';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export interface LoginState {
  status: 'idle' | 'sent' | 'error';
  message: string;
}

export async function sendMagicLink(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get('email') ?? '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+$/.test(email)) return { status: 'error', message: 'Email không hợp lệ.' };

  if (isOwnerEmail(email)) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: false, emailRedirectTo: `${publicEnv.appUrl}/auth/confirm` },
    });
    if (error) {
      // Không phân biệt kết quả với người gọi để không lộ email nào hợp lệ.
      console.error('signInWithOtp', error.message);
    }
  }
  return { status: 'sent', message: 'Nếu email được phép, link đăng nhập đã được gửi. Hãy kiểm tra hộp thư.' };
}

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

export async function signOut() {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect('/login');
}
