import type { Metadata } from 'next';
import { TopBar } from '@/components/ui/Brand';
import { RouteArt } from '@/components/ui/RouteArt';
import { LoginForm } from './LoginForm';

export const metadata: Metadata = { title: 'Đăng nhập' };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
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
          <p className="kicker">Không cần mật khẩu</p>
          <h2 id="login-title" className="display mt-2 mb-5 text-4xl">
            Đăng nhập
          </h2>
          {error && (
            <p role="alert" className="note is-bad mb-4">
              Link đăng nhập không hợp lệ hoặc đã hết hạn. Hãy gửi link mới và chỉ bấm một lần.
            </p>
          )}
          <LoginForm />
        </section>
      </main>
    </div>
  );
}
