import 'server-only';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export interface AuthSession {
  id: string;
  createdAt: string;
  /** Lần cuối thiết bị làm mới token (≈ lần hoạt động gần nhất). */
  lastActiveAt: string;
  userAgent: string | null;
  ip: string | null;
}

interface SessionRow {
  id: string;
  created_at: string;
  updated_at: string | null;
  refreshed_at: string | null;
  user_agent: string | null;
  ip: string | null;
}

/** Các phiên còn hiệu lực của user, mới hoạt động nhất trước. Người gọi phải kiểm tra quyền trước. */
export async function listSessions(userId: string): Promise<AuthSession[]> {
  const { data, error } = await createSupabaseAdmin().rpc('list_user_sessions', { p_user_id: userId });
  if (error) throw new Error(`list_user_sessions: ${error.message}`);
  return ((data ?? []) as SessionRow[]).map((r) => ({
    id: r.id,
    createdAt: r.created_at,
    lastActiveAt: r.refreshed_at ?? r.updated_at ?? r.created_at,
    userAgent: r.user_agent,
    ip: r.ip,
  }));
}

/** Xoá một phiên của user. Trả về false nếu phiên không tồn tại hoặc không thuộc user. */
export async function revokeSession(userId: string, sessionId: string): Promise<boolean> {
  const { data, error } = await createSupabaseAdmin().rpc('revoke_user_session', {
    p_user_id: userId,
    p_session_id: sessionId,
  });
  if (error) throw new Error(`revoke_user_session: ${error.message}`);
  return data === true;
}

export interface CurrentSession {
  id: string | null;
  /** Thời điểm access token hiện tại hết hạn; được tự làm mới khi còn hoạt động. */
  accessExpiresAt: string | null;
}

/** Phiên của request hiện tại (lấy từ claim đã xác thực của access token). */
export async function getCurrentSession(): Promise<CurrentSession> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims as { session_id?: string; exp?: number } | undefined;
  return {
    id: claims?.session_id ?? null,
    accessExpiresAt: claims?.exp ? new Date(claims.exp * 1000).toISOString() : null,
  };
}
