/** Phần Supabase Auth mà bước callback OAuth cần (đủ để test bằng client giả). */
export interface OAuthCallbackAuth {
  exchangeCodeForSession(code: string): Promise<{ data: { user: { email?: string | null } | null }; error: unknown }>;
  signOut(): Promise<unknown>;
}

/**
 * Hoàn tất đăng nhập Google: đổi `code` lấy phiên (PKCE, verifier nằm trong cookie),
 * chỉ giữ phiên nếu email thuộc danh sách chủ chuyến. Trả về đường dẫn để chuyển hướng.
 *
 * Google/Supabase báo lỗi qua `?error=…` (người dùng bấm Huỷ, hoặc "Signups not allowed"
 * khi email Google chưa có tài khoản vì đã tắt đăng ký tự do).
 */
export async function completeOAuthLogin(
  params: URLSearchParams,
  auth: OAuthCallbackAuth,
  isOwner: (email: string | null | undefined) => boolean,
): Promise<string> {
  const code = params.get('code');
  if (params.get('error') || !code) {
    const description = (params.get('error_description') ?? '').toLowerCase();
    return description.includes('signup') ? '/login?error=not-owner' : '/login?error=google';
  }

  const { data, error } = await auth.exchangeCodeForSession(code);
  if (error) return '/login?error=google';
  if (isOwner(data.user?.email)) return '/';

  await auth.signOut();
  return '/login?error=not-owner';
}
