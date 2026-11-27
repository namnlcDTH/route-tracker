import { expect, test, type Page } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
import { EXPECTED_STOPS, FIXTURE_EXPANDED_URL } from '../src/lib/gmaps-link/__fixtures__/links';

const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false },
});
const OWNER = process.env.E2E_OWNER_EMAIL!;

async function login(page: Page) {
  await admin.auth.admin.createUser({ email: OWNER, email_confirm: true }); // bỏ qua lỗi "đã tồn tại"
  const { data, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email: OWNER });
  if (error) throw error;
  await page.goto(`/auth/confirm?token_hash=${data.properties.hashed_token}&type=magiclink`);
  // Trang xác nhận chỉ tiêu token khi bấm nút (chống trình quét link email)
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  await expect(page).toHaveURL('http://localhost:3000/');
}

// Ba điểm cách nhau ~1,1 km để phép chiếu GPS (giới hạn tốc độ hợp lý) và điều kiện tới nơi đều thoả.
const A = { name: 'Điểm A', lat: 10.0, lng: 106.0, dwell: 0 };
const B = { name: 'Điểm B', lat: 10.0, lng: 106.01, dwell: 15 };
const C = { name: 'Điểm C', lat: 10.0, lng: 106.02, dwell: 0 };

test('đọc link Google Maps ra 6 điểm', async ({ page }) => {
  await login(page);
  await page.goto('/trips/new');
  await page.getByLabel('Link Google Maps').fill(FIXTURE_EXPANDED_URL);
  await page.getByRole('button', { name: 'Đọc link' }).click();
  await expect(page.getByTestId('stop-row')).toHaveCount(6);
  await expect(page.getByLabel('Tên điểm 1')).toHaveValue(EXPECTED_STOPS[0].name);
});

test('tạo chuyến, chạy, người thân theo dõi, kết thúc', async ({ browser }) => {
  const driverCtx = await browser.newContext({
    permissions: ['geolocation'],
    geolocation: { latitude: A.lat, longitude: A.lng, accuracy: 20 },
  });
  const page = await driverCtx.newPage();
  await login(page);

  // Nhập 3 điểm thủ công
  await page.goto('/trips/new');
  await page.getByRole('button', { name: 'Tìm theo tên địa điểm' }).click();
  await page.getByRole('button', { name: 'Thêm điểm' }).click();
  await expect(page.getByTestId('stop-row')).toHaveCount(3);
  for (const [i, s] of [A, B, C].entries()) {
    const n = i + 1;
    await page.getByLabel(`Tên điểm ${n}`, { exact: true }).fill(s.name);
    await page.getByLabel(`Vĩ độ ${n}`, { exact: true }).fill(s.lat.toFixed(6));
    await page.getByLabel(`Kinh độ ${n}`, { exact: true }).fill(s.lng.toFixed(6));
    await page.getByLabel(`Nghỉ ${n}`, { exact: true }).fill(String(s.dwell));
  }
  await page.getByLabel('Tiêu đề').fill('E2E');
  await page.getByRole('button', { name: 'Tạo chuyến' }).click();
  // Dev server biên dịch /api/trips và /trips/[id] lần đầu có thể mất vài giây
  await expect(page).toHaveURL(/\/trips\/[0-9a-f-]{36}$/, { timeout: 30_000 });
  const shareUrl = await page.getByTestId('share-url').inputValue();

  // Người thân mở link, chưa khởi hành
  const viewerCtx = await browser.newContext();
  const viewer = await viewerCtx.newPage();
  await viewer.goto(shareUrl);
  await expect(viewer.getByTestId('signal')).toHaveText('Chưa khởi hành');

  // Tài xế bắt đầu và chạy từ A tới B
  await page.getByRole('link', { name: 'Mở trang tài xế' }).click();
  await page.getByRole('button', { name: 'Bắt đầu chuyến' }).click();
  await expect(page.getByTestId('send-status')).toContainText('Đã gửi', { timeout: 20_000 });
  // Dẫn đường: routing giả có một chỗ rẽ phải giữa mỗi chặng.
  await expect(page.getByTestId('nav-banner')).toContainText('Đường giả 1', { timeout: 20_000 });

  await page.waitForTimeout(15_000);
  await driverCtx.setGeolocation({ latitude: A.lat, longitude: (A.lng + B.lng) / 2, accuracy: 20 });
  await page.waitForTimeout(15_000);
  await driverCtx.setGeolocation({ latitude: B.lat, longitude: B.lng, accuracy: 20 });

  await expect(viewer.getByTestId('timeline-0')).toContainText('Đã qua lúc', { timeout: 30_000 });
  await expect(viewer.getByTestId('timeline-1')).toContainText('Đang nghỉ từ', { timeout: 30_000 });
  await expect(viewer.getByTestId('timeline-2')).toContainText('Dự kiến', { timeout: 30_000 });
  await expect(viewer.getByTestId('signal')).toContainText('Cập nhật');

  // Kết thúc (xác nhận 2 bước) — nút nằm trong ngăn chi tiết của thanh dưới
  await page.getByRole('button', { name: 'Chi tiết chuyến' }).click();
  await page.getByRole('button', { name: 'Kết thúc chuyến' }).click();
  await page.getByRole('button', { name: 'Bấm lần nữa để kết thúc' }).click();
  await expect(page.getByText('Chuyến đã kết thúc.')).toBeVisible();

  await expect(viewer.getByText('Tóm tắt chuyến đi')).toBeVisible({ timeout: 30_000 });
  await expect(viewer.getByTestId('trip-map')).toHaveCount(0);

  await viewerCtx.close();
  await driverCtx.close();
});

test('tìm điểm đi, điểm đến theo tên, chèn điểm dừng, đổi thứ tự rồi tạo chuyến', async ({ page }) => {
  await login(page);
  await page.goto('/trips/new');
  await page.getByRole('button', { name: 'Tìm theo tên địa điểm' }).click();

  const pick = async (n: number, query: string, option: string) => {
    await page.getByRole('combobox', { name: `Tên điểm ${n}`, exact: true }).fill(query);
    await page.getByRole('option', { name: new RegExp(option) }).click();
  };
  await pick(1, 'ben xe', 'Bến xe Giả A');
  await pick(2, 'cong vien', 'Công viên Giả C');
  await expect(page.getByLabel('Tiêu đề')).toHaveValue('Bến xe Giả A → Công viên Giả C');

  // Điểm dừng mới được chèn trước điểm đến
  await page.getByRole('button', { name: 'Thêm điểm dừng' }).click();
  await expect(page.getByTestId('stop-row')).toHaveCount(3);
  await expect(page.getByRole('combobox', { name: 'Tên điểm 3', exact: true })).toHaveValue('Công viên Giả C');
  await pick(2, 'chợ', 'Chợ Giả B');
  await expect(page.getByLabel('Vĩ độ 2', { exact: true })).toHaveValue('10.000000');
  await expect(page.getByLabel('Kinh độ 2', { exact: true })).toHaveValue('106.010000');

  // Đổi thứ tự rồi đổi lại
  await page.getByRole('button', { name: 'Đưa điểm 2 xuống' }).click();
  await expect(page.getByRole('combobox', { name: 'Tên điểm 3', exact: true })).toHaveValue('Chợ Giả B');
  await page.getByRole('button', { name: 'Đưa điểm 3 lên' }).click();
  await expect(page.getByRole('combobox', { name: 'Tên điểm 2', exact: true })).toHaveValue('Chợ Giả B');

  await page.getByRole('button', { name: 'Tạo chuyến' }).click();
  await expect(page).toHaveURL(/\/trips\/[0-9a-f-]{36}$/, { timeout: 30_000 });
  await expect(page.getByText('Chợ Giả B').first()).toBeVisible();
});

test('token sai → 404', async ({ page }) => {
  const res = await page.goto('/t/AAAAAAAAAAAAAAAAAAAAAA');
  expect(res?.status()).toBe(404);
});
