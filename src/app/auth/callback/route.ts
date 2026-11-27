import { NextResponse, type NextRequest } from 'next/server';
import { canUseApp } from '@/lib/auth/access';
import { completeOAuthLogin } from '@/lib/auth/oauth-callback';
import { publicEnv } from '@/lib/env';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

/** Google → Supabase → đây với `?code=…`. Đổi code lấy phiên; giữ phiên nếu tài khoản được phép dùng ứng dụng. */
export async function GET(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const target = await completeOAuthLogin(request.nextUrl.searchParams, supabase.auth, (u) => canUseApp(u));
  // Dựng URL từ appUrl, không tin Host header của request.
  return NextResponse.redirect(new URL(target, publicEnv.appUrl));
}
