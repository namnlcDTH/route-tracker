import { describe, expect, it, vi } from 'vitest';
import { canUseApp, type AccessUser } from './access';
import { completeOAuthLogin, type OAuthCallbackAuth } from './oauth-callback';

const CONFIRMED = '2026-11-27T00:00:00Z';
const allowed = (u: AccessUser | null) => canUseApp(u, 'chan@gmail.com');

function fakeAuth(result: Awaited<ReturnType<OAuthCallbackAuth['exchangeCodeForSession']>>) {
  return {
    exchangeCodeForSession: vi.fn().mockResolvedValue(result),
    signOut: vi.fn().mockResolvedValue({ error: null }),
  };
}

const q = (s: string) => new URLSearchParams(s);

describe('completeOAuthLogin', () => {
  it('Gmail bất kỳ đã xác minh: đổi code lấy phiên rồi vào trang chủ', async () => {
    const auth = fakeAuth({ data: { user: { email: 'ai.do@gmail.com', email_confirmed_at: CONFIRMED } }, error: null });
    await expect(completeOAuthLogin(q('code=abc'), auth, allowed)).resolves.toBe('/');
    expect(auth.exchangeCodeForSession).toHaveBeenCalledWith('abc');
    expect(auth.signOut).not.toHaveBeenCalled();
  });

  it('email bị chặn: đăng xuất ngay và báo bị chặn', async () => {
    const auth = fakeAuth({ data: { user: { email: 'chan@gmail.com', email_confirmed_at: CONFIRMED } }, error: null });
    await expect(completeOAuthLogin(q('code=abc'), auth, allowed)).resolves.toBe('/login?error=blocked');
    expect(auth.signOut).toHaveBeenCalledOnce();
  });

  it('email chưa xác minh: đăng xuất và báo bị chặn', async () => {
    const auth = fakeAuth({ data: { user: { email: 'a@gmail.com', email_confirmed_at: null } }, error: null });
    await expect(completeOAuthLogin(q('code=abc'), auth, allowed)).resolves.toBe('/login?error=blocked');
    expect(auth.signOut).toHaveBeenCalledOnce();
  });

  it('đổi code thất bại (code hết hạn, thiếu verifier) → lỗi Google, không đăng xuất', async () => {
    const auth = fakeAuth({ data: { user: null }, error: new Error('invalid grant') });
    await expect(completeOAuthLogin(q('code=abc'), auth, allowed)).resolves.toBe('/login?error=google');
    expect(auth.signOut).not.toHaveBeenCalled();
  });

  it('người dùng bấm Huỷ ở Google → lỗi Google, không gọi Supabase', async () => {
    const auth = fakeAuth({ data: { user: null }, error: null });
    await expect(completeOAuthLogin(q('error=access_denied'), auth, allowed)).resolves.toBe('/login?error=google');
    expect(auth.exchangeCodeForSession).not.toHaveBeenCalled();
  });

  it('Supabase đang tắt đăng ký mới → báo đăng ký đang đóng', async () => {
    const auth = fakeAuth({ data: { user: null }, error: null });
    const params = q('error=access_denied&error_description=Signups+not+allowed+for+this+instance');
    await expect(completeOAuthLogin(params, auth, allowed)).resolves.toBe('/login?error=signup-closed');
  });

  it('thiếu code → lỗi Google', async () => {
    const auth = fakeAuth({ data: { user: null }, error: null });
    await expect(completeOAuthLogin(q(''), auth, allowed)).resolves.toBe('/login?error=google');
  });
});
