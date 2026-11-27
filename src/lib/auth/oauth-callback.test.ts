import { describe, expect, it, vi } from 'vitest';
import { completeOAuthLogin, type OAuthCallbackAuth } from './oauth-callback';

const isOwner = (email: string | null | undefined) => email === 'owner@gmail.com';

function fakeAuth(result: Awaited<ReturnType<OAuthCallbackAuth['exchangeCodeForSession']>>) {
  return {
    exchangeCodeForSession: vi.fn().mockResolvedValue(result),
    signOut: vi.fn().mockResolvedValue({ error: null }),
  };
}

const q = (s: string) => new URLSearchParams(s);

describe('completeOAuthLogin', () => {
  it('chủ chuyến: đổi code lấy phiên rồi vào trang chủ', async () => {
    const auth = fakeAuth({ data: { user: { email: 'owner@gmail.com' } }, error: null });
    await expect(completeOAuthLogin(q('code=abc'), auth, isOwner)).resolves.toBe('/');
    expect(auth.exchangeCodeForSession).toHaveBeenCalledWith('abc');
    expect(auth.signOut).not.toHaveBeenCalled();
  });

  it('email không thuộc chủ chuyến: đăng xuất ngay và báo không có quyền', async () => {
    const auth = fakeAuth({ data: { user: { email: 'la@gmail.com' } }, error: null });
    await expect(completeOAuthLogin(q('code=abc'), auth, isOwner)).resolves.toBe('/login?error=not-owner');
    expect(auth.signOut).toHaveBeenCalledOnce();
  });

  it('đổi code thất bại (code hết hạn, thiếu verifier) → lỗi Google, không đăng xuất', async () => {
    const auth = fakeAuth({ data: { user: null }, error: new Error('invalid grant') });
    await expect(completeOAuthLogin(q('code=abc'), auth, isOwner)).resolves.toBe('/login?error=google');
    expect(auth.signOut).not.toHaveBeenCalled();
  });

  it('người dùng bấm Huỷ ở Google → lỗi Google, không gọi Supabase', async () => {
    const auth = fakeAuth({ data: { user: null }, error: null });
    await expect(completeOAuthLogin(q('error=access_denied'), auth, isOwner)).resolves.toBe('/login?error=google');
    expect(auth.exchangeCodeForSession).not.toHaveBeenCalled();
  });

  it('email Google chưa có tài khoản (đăng ký tự do đã tắt) → báo không có quyền', async () => {
    const auth = fakeAuth({ data: { user: null }, error: null });
    const params = q('error=access_denied&error_description=Signups+not+allowed+for+this+instance');
    await expect(completeOAuthLogin(params, auth, isOwner)).resolves.toBe('/login?error=not-owner');
  });

  it('thiếu code → lỗi Google', async () => {
    const auth = fakeAuth({ data: { user: null }, error: null });
    await expect(completeOAuthLogin(q(''), auth, isOwner)).resolves.toBe('/login?error=google');
  });
});
