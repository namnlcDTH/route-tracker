import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { cookies, headers } from 'next/headers';
import { publicEnv } from '@/lib/env';
import { forwardedClientHeaders } from './client-headers';

export async function createSupabaseServerClient() {
  const [cookieStore, headerStore] = await Promise.all([cookies(), headers()]);
  return createServerClient(publicEnv.supabaseUrl, publicEnv.supabaseAnonKey, {
    cookieOptions: { secure: process.env.NODE_ENV === 'production' },
    // Phiên được tạo/làm mới từ server: ghi nhận trình duyệt và IP thật của người dùng.
    global: { headers: forwardedClientHeaders((n) => headerStore.get(n)) },
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Gọi từ Server Component thì không set được cookie; middleware đã làm mới session.
        }
      },
    },
  });
}
