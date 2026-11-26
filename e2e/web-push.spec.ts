import { expect, test, type Page } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';

const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false },
});
const OWNER = process.env.E2E_OWNER_EMAIL!;

async function login(page: Page) {
  await admin.auth.admin.createUser({ email: OWNER, email_confirm: true }); // bỏ qua lỗi "đã tồn tại"
  const { data, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email: OWNER });
  if (error) throw error;
  await page.goto(`/auth/confirm?token_hash=${data.properties.hashed_token}&type=magiclink`);
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  await expect(page).toHaveURL('http://localhost:3000/', { timeout: 30_000 });
}

const STOPS = [
  { name: 'Điểm A', lat: 10.0, lng: 106.0, plannedDwellMin: 0 },
  { name: 'Điểm B', lat: 10.0, lng: 106.01, plannedDwellMin: 0 },
  { name: 'Điểm C', lat: 10.0, lng: 106.02, plannedDwellMin: 0 },
];

async function eventKeys(tripId: string): Promise<string[]> {
  const { data } = await admin.from('trip_notifications').select('event_key').eq('trip_id', tripId);
  return (data ?? []).map((r) => r.event_key as string).sort();
}

test('đăng ký nhận thông báo, sự kiện chuyến đi được ghi đúng một lần, đăng ký bị xoá khi kết thúc', async ({ page, browser }) => {
  await login(page);
  const created = await page.request.post('/api/trips', { data: { title: 'E2E push', stops: STOPS } });
  expect(created.status()).toBe(201);
  const { id } = (await created.json()) as { id: string };
  const { data: trip } = await admin.from('trips').select('share_token').eq('id', id).single();
  const token = (trip as { share_token: string }).share_token;

  // Người thân: trang có nút bật thông báo
  const viewerCtx = await browser.newContext();
  // Chromium headless báo quyền thông báo là 'denied' dù đã cấp; giả lập 'default' để nút hiện ra.
  await viewerCtx.addInitScript(() => {
    Object.defineProperty(Notification, 'permission', { get: () => 'default' });
  });
  const viewer = await viewerCtx.newPage();
  await viewer.goto(`/t/${token}`);
  await expect(viewer.getByRole('button', { name: 'Nhận thông báo' })).toBeVisible();

  // Đăng ký qua API (Chromium headless không có dịch vụ push thật)
  const endpoint = `https://fcm.googleapis.com/fcm/send/e2e-${Date.now()}`;
  const sub = await viewer.request.post(`/api/t/${token}/push`, {
    data: { endpoint, keys: { p256dh: 'p', auth: 'a' } },
  });
  expect(sub.status()).toBe(201);
  const bad = await viewer.request.post(`/api/t/${token}/push`, {
    data: { endpoint: 'https://127.0.0.1/x', keys: { p256dh: 'p', auth: 'a' } },
  });
  expect(bad.status()).toBe(400);

  // Tài xế: bắt đầu, A → B (đến, rời) → C (đến nơi)
  const start = await page.request.post(`/api/trips/${id}/start`);
  expect(start.ok()).toBe(true);
  const { startedAt } = (await start.json()) as { startedAt: string };
  const t = (s: number) => new Date(Date.parse(startedAt) + s * 1000).toISOString();
  const fix = (lng: number, s: number) => ({ lat: 10, lng, speedMps: null, heading: 90, accuracyM: 10, recordedAt: t(s) });
  const pos = await page.request.post(`/api/trips/${id}/positions`, {
    data: { positions: [fix(106.0, 1), fix(106.005, 26), fix(106.01, 51), fix(106.015, 76), fix(106.02, 101)] },
  });
  expect(pos.ok()).toBe(true);

  await expect.poll(() => eventKeys(id), { timeout: 15_000 }).toEqual(['arrive:1', 'arrive_final', 'depart:1', 'start']);

  // Kết thúc: không gửi "finish" (đã báo đến nơi), xoá đăng ký
  expect((await page.request.post(`/api/trips/${id}/finish`)).ok()).toBe(true);
  await expect
    .poll(async () => {
      const { count } = await admin.from('push_subscriptions').select('id', { count: 'exact', head: true }).eq('trip_id', id);
      return count;
    }, { timeout: 15_000 })
    .toBe(0);
  expect(await eventKeys(id)).toEqual(['arrive:1', 'arrive_final', 'depart:1', 'start']);

  // Chuyến đã kết thúc → không đăng ký được nữa
  const late = await viewer.request.post(`/api/t/${token}/push`, { data: { endpoint, keys: { p256dh: 'p', auth: 'a' } } });
  expect(late.status()).toBe(409);
  await viewerCtx.close();
});
