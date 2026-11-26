'use server';

import type { EmailOtpType } from '@supabase/supabase-js';
import { redirect } from 'next/navigation';
import { isOwnerEmail } from '@/lib/auth/owner';
import { createSupabaseServerClient } from '@/lib/supabase/server';

const ALLOWED_TYPES = ['email', 'magiclink'];

export async function confirmLogin(formData: FormData): Promise<void> {
  const tokenHash = String(formData.get('token_hash') ?? '');
  const type = String(formData.get('type') ?? '');
  if (!tokenHash || !ALLOWED_TYPES.includes(type)) redirect('/login?error=link');

  const supabase = await createSupabaseServerClient();
  // Đã đăng nhập sẵn (bấm lặp, Back rồi gửi lại link cũ…): vào thẳng ứng dụng, không đụng tới token —
  // verifyOtp với token đã dùng sẽ thất bại và xoá luôn phiên hiện tại.
  const { data: current } = await supabase.auth.getUser();
  if (isOwnerEmail(current.user?.email)) redirect('/');

  const { data, error } = await supabase.auth.verifyOtp({ type: type as EmailOtpType, token_hash: tokenHash });
  if (error) redirect('/login?error=link');
  if (isOwnerEmail(data.user?.email)) redirect('/');

  await supabase.auth.signOut();
  redirect('/login?error=link');
}
