import type { EmailOtpType } from '@supabase/supabase-js';
import { NextResponse, type NextRequest } from 'next/server';
import { isOwnerEmail } from '@/lib/auth/owner';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export async function GET(request: NextRequest) {
  const tokenHash = request.nextUrl.searchParams.get('token_hash');
  const type = request.nextUrl.searchParams.get('type') as EmailOtpType | null;

  if (tokenHash && type) {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error && isOwnerEmail(data.user?.email)) {
      return NextResponse.redirect(new URL('/', request.url));
    }
    if (!error) await supabase.auth.signOut();
  }
  return NextResponse.redirect(new URL('/login?error=link', request.url));
}
