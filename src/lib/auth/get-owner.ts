import 'server-only';
import { cache } from 'react';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { canUseApp } from './access';

export interface Owner {
  id: string;
  email: string;
  /** Tên hiển thị từ Google (nếu có). */
  name: string | null;
  /** Ảnh đại diện Google (nếu có). */
  avatarUrl: string | null;
  lastSignInAt: string | null;
}

function str(v: unknown): string | null {
  return typeof v === 'string' && v.trim() ? v.trim() : null;
}

/** Người đang đăng nhập (chủ các chuyến của chính họ); null nếu chưa đăng nhập hoặc bị chặn (BLOCKED_EMAILS). Gọi nhiều lần trong một request chỉ hỏi Supabase một lần. */
export const getOwner = cache(async (): Promise<Owner | null> => {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email || !canUseApp(user)) return null;
  const meta = user.user_metadata ?? {};
  return {
    id: user.id,
    email: user.email,
    name: str(meta.full_name) ?? str(meta.name),
    avatarUrl: str(meta.avatar_url) ?? str(meta.picture),
    lastSignInAt: user.last_sign_in_at ?? null,
  };
});
