import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { TopBar } from '@/components/ui/TopBar';
import { ViewerPreview } from '@/components/ui/ViewerPreview';
import { getOwner } from '@/lib/auth/get-owner';
import { GoogleButton } from './GoogleButton';

export const metadata: Metadata = { title: 'Đăng nhập' };

const ERRORS: Record<string, string> = {
  google: 'Không đăng nhập được bằng Google. Hãy thử lại.',
  blocked: 'Tài khoản này không được phép dùng ứng dụng. Hãy thử tài khoản Google khác.',
  'signup-closed': 'Hệ thống đang tạm ngừng nhận tài khoản mới. Hãy thử lại sau.',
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
          <p className="kicker">Sổ hành trình cho chủ chuyến</p>
          <h1 className="display auth-title">Lái theo lộ trình, người thân thấy xe tới đâu</h1>
          <p className="auth-lede">
            Dán lịch trình từ Google Maps hoặc tìm điểm theo tên, lái theo chỉ đường từng chỗ rẽ, rồi gửi một link để
            người thân xem giờ đến và cột mốc kế tiếp.
          </p>
        </section>

        <section className="card auth-card rise" aria-labelledby="login-title">
          <p className="kicker">Bằng tài khoản Gmail</p>
          <h2 id="login-title" className="display mt-2 mb-5 text-3xl">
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
          <p className="muted mt-4 text-sm">Dùng tài khoản Google bất kỳ; lần đầu đăng nhập sẽ tự tạo tài khoản. Mỗi người chỉ thấy chuyến của mình. Người thân xem chuyến đi qua link chia sẻ, không cần đăng nhập.</p>
        </section>

        <div className="auth-visual">
          <ViewerPreview />
        </div>
      </main>
    </div>
  );
}
