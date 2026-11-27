import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Avatar } from '@/components/ui/Avatar';
import { Icon, type IconName } from '@/components/ui/Icon';
import { TopBar } from '@/components/ui/TopBar';
import { getOwner } from '@/lib/auth/get-owner';
import { getCurrentSession, listSessions } from '@/lib/auth/sessions';
import { describeUserAgent, type DeviceInfo } from '@/lib/auth/user-agent';
import { revokeDevice, signOutEverywhere, signOutOthers } from './actions';
import { ConfirmSubmit } from './ConfirmSubmit';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Tài khoản' };

const WHEN = new Intl.DateTimeFormat('vi-VN', {
  hour: '2-digit',
  minute: '2-digit',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'Asia/Ho_Chi_Minh',
});
const HM = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' });

function ago(iso: string, now: number): string {
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (s < 60) return 'vừa xong';
  if (s < 3600) return `${Math.floor(s / 60)} phút trước`;
  if (s < 86_400) return `${Math.floor(s / 3600)} giờ trước`;
  return `${Math.floor(s / 86_400)} ngày trước`;
}

const DEVICE_ICON: Record<DeviceInfo['kind'], IconName> = {
  phone: 'phone',
  tablet: 'tablet',
  desktop: 'monitor',
  unknown: 'monitor',
};

const NOTICES: Record<string, { tone: 'ok' | 'bad'; text: string }> = {
  revoked: { tone: 'ok', text: 'Đã đăng xuất thiết bị đó. Lần mở trang tiếp theo, thiết bị sẽ phải đăng nhập lại.' },
  others: { tone: 'ok', text: 'Đã đăng xuất mọi thiết bị khác. Chỉ còn thiết bị này đang đăng nhập.' },
  gone: { tone: 'ok', text: 'Phiên đó đã kết thúc từ trước.' },
  error: { tone: 'bad', text: 'Không thực hiện được. Hãy thử lại.' },
};

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const owner = await getOwner();
  if (!owner) redirect('/login');
  const [{ notice }, sessions, current] = await Promise.all([searchParams, listSessions(owner.id), getCurrentSession()]);
  // Phiên hiện tại lên đầu, còn lại theo lần hoạt động gần nhất.
  const ordered = [...sessions].sort((a, b) => Number(b.id === current.id) - Number(a.id === current.id));
  const others = sessions.filter((s) => s.id !== current.id).length;
  const now = Date.now();
  const msg = notice ? NOTICES[notice] : undefined;

  return (
    <div className="shell">
      <TopBar>
        <Link href="/" className="toplink">
          <Icon name="arrow-left" size={16} /> Danh sách
        </Link>
      </TopBar>

      <main className="grid gap-8">
        <header className="rise grid gap-3 pt-3">
          <p className="kicker">Tài khoản</p>
          <h1 className="display text-[clamp(44px,8vw,88px)]">Phiên đăng nhập</h1>
        </header>

        {msg && (
          <p role="status" className={`note is-${msg.tone}`}>
            {msg.text}
          </p>
        )}

        <div className="account">
          <section className="card account-profile rise rise-2" aria-labelledby="profile-title">
            <h2 id="profile-title" className="kicker mb-4">
              Hồ sơ
            </h2>
            <div className="flex items-center gap-4">
              <Avatar name={owner.name} email={owner.email} url={owner.avatarUrl} size={64} />
              <div className="min-w-0">
                <p className="text-lg font-semibold break-words">{owner.name ?? owner.email}</p>
                <p className="muted break-all">{owner.email}</p>
              </div>
            </div>
            <dl className="account-facts">
              <div>
                <dt className="kicker">Đăng nhập bằng</dt>
                <dd>Google</dd>
              </div>
              <div>
                <dt className="kicker">Lần đăng nhập gần nhất</dt>
                <dd>{owner.lastSignInAt ? WHEN.format(new Date(owner.lastSignInAt)) : '—'}</dd>
              </div>
              <div>
                <dt className="kicker">Token truy cập hiện tại</dt>
                <dd>
                  {current.accessExpiresAt ? `Hết hạn lúc ${HM.format(new Date(current.accessExpiresAt))}` : '—'}
                  <span className="muted block text-sm">Tự làm mới khi bạn còn dùng ứng dụng.</span>
                </dd>
              </div>
            </dl>
          </section>

          <section className="card rise rise-3" aria-labelledby="devices-title">
            <div className="card-title">
              <h2 id="devices-title" className="kicker">
                Thiết bị đang đăng nhập
              </h2>
              <span className="kicker num">{sessions.length}</span>
            </div>

            <ul className="devices">
              {ordered.map((s) => {
                const device = describeUserAgent(s.userAgent);
                const isCurrent = s.id === current.id;
                return (
                  <li key={s.id} className={`device ${isCurrent ? 'is-current' : ''}`} data-testid="session-row">
                    <span className="device-icon">
                      <Icon name={DEVICE_ICON[device.kind]} size={22} />
                    </span>
                    <div className="device-body">
                      <p className="device-name">
                        {device.label}
                        {isCurrent && <span className="pill is-active ml-2">Thiết bị này</span>}
                      </p>
                      <p className="device-meta">
                        {s.ip ?? 'IP không rõ'} · Đăng nhập {WHEN.format(new Date(s.createdAt))}
                      </p>
                      <p className="device-meta">Hoạt động {isCurrent ? 'ngay lúc này' : ago(s.lastActiveAt, now)}</p>
                    </div>
                    {!isCurrent && (
                      <form action={revokeDevice}>
                        <input type="hidden" name="session_id" value={s.id} />
                        <ConfirmSubmit
                          confirmText={`Đăng xuất ${device.label}?`}
                          className="btn-ghost btn-sm"
                          pendingText="Đang đăng xuất…"
                        >
                          <Icon name="log-out" size={16} /> Đăng xuất
                        </ConfirmSubmit>
                      </form>
                    )}
                  </li>
                );
              })}
            </ul>

            <div className="account-actions">
              {others > 0 && (
                <form action={signOutOthers}>
                  <ConfirmSubmit
                    confirmText={`Đăng xuất ${others} thiết bị khác? Thiết bị này vẫn giữ đăng nhập.`}
                    className="btn-secondary w-full"
                  >
                    Đăng xuất {others} thiết bị khác
                  </ConfirmSubmit>
                </form>
              )}
              <form action={signOutEverywhere}>
                <ConfirmSubmit
                  confirmText="Đăng xuất khỏi tất cả thiết bị, kể cả thiết bị này?"
                  className="btn-danger w-full"
                >
                  Đăng xuất khỏi tất cả thiết bị
                </ConfirmSubmit>
              </form>
              <p className="muted text-sm">
                Nếu bạn làm mất điện thoại hoặc đăng nhập trên máy lạ, hãy đăng xuất thiết bị đó ở đây. Thiết bị bị đăng xuất phải
                đăng nhập lại bằng Google.
              </p>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
