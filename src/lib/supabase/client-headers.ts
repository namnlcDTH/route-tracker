/**
 * Header của trình duyệt cần chuyển tiếp khi server gọi Supabase Auth thay cho người dùng
 * (đổi code OAuth, làm mới token). Không có chúng, Supabase ghi phiên với User-Agent/IP của
 * server (Node trên Vercel), và trang "Thiết bị đang đăng nhập" không phân biệt được thiết bị.
 */
export function forwardedClientHeaders(get: (name: string) => string | null): Record<string, string> {
  const out: Record<string, string> = {};
  const ua = get('user-agent');
  if (ua) out['User-Agent'] = ua.slice(0, 512);
  // Vercel đặt x-forwarded-for = IP thật của trình duyệt (phần tử đầu tiên).
  const ip = get('x-forwarded-for')?.split(',')[0]?.trim() || get('x-real-ip');
  if (ip) out['X-Forwarded-For'] = ip;
  return out;
}
