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
      console.error('signInWithOtp', error.message);
      return { status: 'error', message: 'Không gửi được email, hãy thử lại sau 1 phút.' };
    }
  }
  return { status: 'sent', message: 'Nếu email được phép, link đăng nhập đã được gửi. Hãy kiểm tra hộp thư.' };
}

export async function signOut() {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect('/login');
}
