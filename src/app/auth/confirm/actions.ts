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
  const { data, error } = await supabase.auth.verifyOtp({ type: type as EmailOtpType, token_hash: tokenHash });
  if (error) redirect('/login?error=link');
  if (isOwnerEmail(data.user?.email)) redirect('/');

  await supabase.auth.signOut();
  redirect('/login?error=link');
}
