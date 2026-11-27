import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { RouteArt } from '@/components/ui/RouteArt';
import { TopBar } from '@/components/ui/TopBar';
import { getOwner } from '@/lib/auth/get-owner';
import { GoogleButton } from './GoogleButton';

export const metadata: Metadata = { title: 'Đăng nhập' };

const ERRORS: Record<string, string> = {
  google: 'Không đăng nhập được bằng Google. Hãy thử lại.',
  'not-owner': 'Tài khoản Google này không có quyền quản lý chuyến đi. Hãy chọn đúng Gmail của chủ chuyến.',
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; signed_out?: string }>;
}) {
  if (await getOwner()) redirect('/');
  const { error, signed_out: signedOut } = await searchParams;
  return (
    <div className="shell">
      <TopBar />
      <main className="auth">
        <section className="auth-hero rise">
          <p className="kicker">Sổ hành trình · Dành cho chủ chuyến</p>
          <h1 className="display auth-title">
            Mỗi chuyến đi
            <br />
            là một <em>dải đường.</em>
          </h1>
          <p className="auth-lede">
            Dán lịch trình từ Google Maps, lái theo bản đồ toàn tuyến, và để người thân thấy bạn đang ở cột mốc nào.
          </p>
          <RouteArt />
        </section>

        <section className="card auth-card rise rise-2" aria-labelledby="login-title">
          <p className="kicker">Bằng tài khoản Gmail</p>
          <h2 id="login-title" className="display mt-2 mb-5 text-4xl">
            Đăng nhập
          </h2>
          {error && (
            <p role="alert" className="note is-bad mb-4">
              {ERRORS[error] ?? ERRORS.google}
            </p>
          )}
          {signedOut && !error && (
            <p role="status" className="note is-ok mb-4">
              Đã đăng xuất.
            </p>
          )}
          <GoogleButton />
          <p className="muted mt-4 text-sm">Chỉ Gmail của chủ chuyến mới đăng nhập được. Người thân xem chuyến đi qua link chia sẻ, không cần đăng nhập.</p>
        </section>
      </main>
    </div>
  );
}
