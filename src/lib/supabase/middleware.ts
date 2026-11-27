import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { publicEnv } from '@/lib/env';
import { forwardedClientHeaders } from './client-headers';

/** Làm mới session và chuyển về /login nếu chưa đăng nhập. */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const supabase = createServerClient(publicEnv.supabaseUrl, publicEnv.supabaseAnonKey, {
    cookieOptions: { secure: process.env.NODE_ENV === 'production' },
    global: { headers: forwardedClientHeaders((n) => request.headers.get(n)) },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list, headers) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers ?? {}).forEach(([k, v]) => response.headers.set(k, v));
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    url.search = '';
    const redirectResponse = NextResponse.redirect(url);
    response.cookies.getAll().forEach((c) => redirectResponse.cookies.set(c));
    response.headers.forEach((v, k) => {
      if (k.toLowerCase() === 'cache-control' || k.toLowerCase() === 'pragma' || k.toLowerCase() === 'expires') redirectResponse.headers.set(k, v);
    });
    return redirectResponse;
  }
  return response;
}
