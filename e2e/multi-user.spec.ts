import { expect, test } from '@playwright/test';
import { admin, login } from './auth';

const OTHER = 'e2e-nguoi-khac@example.com';
const STOPS = [
  { name: 'Điểm A', lat: 10.0, lng: 106.0, plannedDwellMin: 0 },
  { name: 'Điểm B', lat: 10.0, lng: 106.01, plannedDwellMin: 0 },
];

test('Gmail mới đăng nhập được, có tài khoản riêng và không thấy chuyến của người khác', async ({ page, browser }) => {
  // Người A (tài khoản E2E chính) tạo một chuyến
  await login(page);
  const res = await page.request.post('/api/trips', { data: { title: 'Chuyến riêng của A', stops: STOPS } });
  expect(res.status()).toBe(201);
  const { id } = (await res.json()) as { id: string };

  // Người B: email chưa từng dùng, không nằm trong danh sách nào
  await admin.auth.admin.listUsers({ perPage: 1000 }).then(async ({ data }) => {
    const old = data?.users.find((u) => u.email === OTHER);
    if (old) await admin.auth.admin.deleteUser(old.id);
  });
  const ctx = await browser.newContext();
  const other = await ctx.newPage();
  await login(other, OTHER);

  // B vào được trang chủ, danh sách trống, góc phải là B
  await expect(other.getByRole('button', { name: `Tài khoản: ${OTHER}` })).toBeVisible();
  await expect(other.getByText('Chưa có chuyến nào')).toBeVisible();
  await expect(other.getByText('Chuyến riêng của A')).toHaveCount(0);

  // B không mở được chuyến của A, kể cả trang tài xế và API
  expect((await other.goto(`/trips/${id}`))?.status()).toBe(404);
  expect((await other.goto(`/trips/${id}/drive`))?.status()).toBe(404);
  const start = await other.request.post(`/api/trips/${id}/start`);
  expect([403, 404]).toContain(start.status());

  // A vẫn thấy chuyến của mình
  await page.goto('/');
  await expect(page.getByText('Chuyến riêng của A')).toBeVisible();
  await ctx.close();
});
