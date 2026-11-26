import { NextResponse, type NextRequest } from 'next/server';
import { isOwnerEmail } from '@/lib/auth/owner';
import { completeOAuthLogin } from '@/lib/auth/oauth-callback';
import { publicEnv } from '@/lib/env';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

/** Google → Supabase → đây với `?code=…`. Đổi code lấy phiên, chỉ giữ phiên của chủ chuyến. */
export async function GET(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const target = await completeOAuthLogin(request.nextUrl.searchParams, supabase.auth, isOwnerEmail);
  // Dựng URL từ appUrl, không tin Host header của request.
  return NextResponse.redirect(new URL(target, publicEnv.appUrl));
}
