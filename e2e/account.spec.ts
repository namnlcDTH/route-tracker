import { expect, test } from '@playwright/test';
import { login, OWNER } from './auth';

test('trang đăng nhập chỉ có Google, không còn form gửi link', async ({ page }) => {
  await page.goto('/login');
  await expect(page.getByRole('button', { name: 'Đăng nhập bằng Google' })).toBeVisible();
  await expect(page.getByRole('textbox')).toHaveCount(0);
  const confirm = await page.request.get('/auth/confirm?token_hash=x&type=email', { maxRedirects: 0 });
  expect(confirm.status()).toBe(404);
});

test('góc phải hiện người đăng nhập; quản lý và thu hồi phiên trên thiết bị khác', async ({ page, browser }) => {
  // Thiết bị 2 đăng nhập trước, thiết bị 1 (page) đăng nhập sau.
  const other = await browser.newContext({
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  });
  const otherPage = await other.newPage();
  await login(otherPage);
  await login(page);

  // Góc phải: menu tài khoản của đúng người đăng nhập
  const trigger = page.getByRole('button', { name: `Tài khoản: ${OWNER}` });
  await expect(trigger).toBeVisible();
  await trigger.click();
  await expect(page.getByRole('menu')).toContainText(OWNER);
  await page.getByRole('menuitem', { name: 'Tài khoản & phiên đăng nhập' }).click();
  await expect(page).toHaveURL(/\/account$/);

  // Phiên của thiết bị này đứng đầu; có phiên iPhone của thiết bị 2
  const rows = page.getByTestId('session-row');
  await expect(rows.first()).toContainText('Thiết bị này');
  const iphone = rows.filter({ hasText: 'Safari trên iPhone' });
  await expect(iphone).toHaveCount(1);

  // Thu hồi phiên iPhone (xác nhận hộp thoại)
  page.on('dialog', (d) => d.accept());
  await iphone.getByRole('button', { name: 'Đăng xuất' }).click();
  await expect(page.getByRole('status')).toContainText('Đã đăng xuất thiết bị đó');
  await expect(page.getByTestId('session-row').filter({ hasText: 'Safari trên iPhone' })).toHaveCount(0);

  // Thiết bị 2 bị đưa về trang đăng nhập ở lần tải trang kế tiếp
  await otherPage.goto('/');
  await expect(otherPage).toHaveURL(/\/login/);

  // Thiết bị này vẫn đăng nhập
  await page.goto('/');
  await expect(page).toHaveURL('http://localhost:3000/');
  await other.close();
});

test('đăng xuất từ menu đưa về trang đăng nhập', async ({ page }) => {
  await login(page);
  await page.getByRole('button', { name: `Tài khoản: ${OWNER}` }).click();
  await page.getByRole('menuitem', { name: 'Đăng xuất' }).click();
  await expect(page).toHaveURL(/\/login\?signed_out=1/);
  await expect(page.getByRole('status')).toContainText('Đã đăng xuất');
  await page.goto('/');
  await expect(page).toHaveURL(/\/login/);
});
