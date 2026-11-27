import type { AccessUser } from './access';

/** Phần Supabase Auth mà bước callback OAuth cần (đủ để test bằng client giả). */
export interface OAuthCallbackAuth {
  exchangeCodeForSession(code: string): Promise<{ data: { user: AccessUser | null }; error: unknown }>;
  signOut(): Promise<unknown>;
}

/**
 * Hoàn tất đăng nhập Google: đổi `code` lấy phiên (PKCE, verifier nằm trong cookie), giữ phiên
 * nếu người dùng được phép dùng ứng dụng (`allowed`). Trả về đường dẫn để chuyển hướng.
 *
 * Google/Supabase báo lỗi qua `?error=…`: người dùng bấm Huỷ, hoặc "Signups not allowed"
 * khi Supabase đang tắt đăng ký tài khoản mới.
 */
export async function completeOAuthLogin(
  params: URLSearchParams,
  auth: OAuthCallbackAuth,
  allowed: (user: AccessUser | null) => boolean,
): Promise<string> {
  const code = params.get('code');
  if (params.get('error') || !code) {
    const description = (params.get('error_description') ?? '').toLowerCase();
    return description.includes('signup') ? '/login?error=signup-closed' : '/login?error=google';
  }

  const { data, error } = await auth.exchangeCodeForSession(code);
  if (error) return '/login?error=google';
  if (allowed(data.user)) return '/';

  await auth.signOut();
  return '/login?error=blocked';
}
