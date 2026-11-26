/** Biến NEXT_PUBLIC_* phải được tham chiếu nguyên văn để Next.js nhúng vào bundle trình duyệt. */
export const publicEnv = {
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? '',
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '',
  appUrl: process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000',
  /** Hiện nút "Đăng nhập bằng Google" (cần bật provider Google trên Supabase trước). */
  googleAuth: process.env.NEXT_PUBLIC_AUTH_GOOGLE === '1',
};

if (typeof window === 'undefined' && process.env.NODE_ENV === 'production' && !process.env.NEXT_PUBLIC_APP_URL) {
  console.error('[env] Thiếu NEXT_PUBLIC_APP_URL ở production — link chia sẻ sẽ trỏ về http://localhost:3000. Hãy đặt biến này trên Vercel.');
}

export function requireServerEnv(name: 'SUPABASE_SERVICE_ROLE_KEY' | 'MAPBOX_ACCESS_TOKEN'): string {
  const value = process.env[name];
  if (!value) throw new Error(`Thiếu biến môi trường ${name}`);
  return value;
}
