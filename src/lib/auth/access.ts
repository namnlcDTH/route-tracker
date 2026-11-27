/**
 * Ai được dùng ứng dụng: mọi tài khoản đã xác minh email (đăng nhập Google luôn đã xác minh),
 * trừ những email trong BLOCKED_EMAILS. Mỗi người chỉ thấy và quản lý chuyến của chính mình.
 */
export function parseEmailList(raw: string | undefined): Set<string> {
  return new Set(
    (raw ?? '')
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
  );
}

export function isBlockedEmail(email: string, raw: string | undefined = process.env.BLOCKED_EMAILS): boolean {
  return parseEmailList(raw).has(email.trim().toLowerCase());
}

export interface AccessUser {
  email?: string | null;
  email_confirmed_at?: string | null;
}

export function canUseApp(user: AccessUser | null | undefined, blockedRaw?: string): boolean {
  if (!user?.email || !user.email_confirmed_at) return false;
  return !isBlockedEmail(user.email, blockedRaw ?? process.env.BLOCKED_EMAILS);
}
