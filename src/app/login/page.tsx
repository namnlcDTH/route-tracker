import type { Metadata } from 'next';
import { TopBar } from '@/components/ui/Brand';
import { ViewerPreview } from '@/components/ui/ViewerPreview';
import { publicEnv } from '@/lib/env';
import { GoogleButton } from './GoogleButton';
import { LoginForm } from './LoginForm';

export const metadata: Metadata = { title: 'Đăng nhập' };

const ERRORS: Record<string, string> = {
  link: 'Link đăng nhập không hợp lệ hoặc đã hết hạn. Hãy gửi link mới và chỉ bấm một lần.',
  google: 'Không đăng nhập được bằng Google. Hãy thử lại.',
  'not-owner': 'Tài khoản Google này không có quyền quản lý chuyến đi. Hãy chọn đúng Gmail của chủ chuyến.',
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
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
          <p className="kicker">Không cần mật khẩu</p>
          <h2 id="login-title" className="display mt-2 mb-5 text-3xl">
            Đăng nhập
          </h2>
          {error && (
            <p role="alert" className="note is-bad mb-4">
              {ERRORS[error] ?? ERRORS.link}
            </p>
          )}
          {publicEnv.googleAuth && (
            <>
              <GoogleButton />
              <div className="or-divider" role="separator">
                <span>hoặc nhận link qua email</span>
              </div>
            </>
          )}
          <LoginForm />
        </section>

        <div className="auth-visual">
          <ViewerPreview />
        </div>
      </main>
    </div>
  );
}
