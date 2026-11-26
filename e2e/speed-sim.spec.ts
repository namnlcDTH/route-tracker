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

// Fake provider: chặng 1 (A→B) biển 50 thật; chặng 2 (B→C) trunk → 80 ước lượng.
const STOPS = [
  { name: 'Điểm A', lat: 10.0, lng: 106.0, plannedDwellMin: 0 },
  { name: 'Điểm B', lat: 10.0, lng: 106.01, plannedDwellMin: 0 },
  { name: 'Điểm C', lat: 10.0, lng: 106.02, plannedDwellMin: 0 },
];

test('mô phỏng: vượt tốc độ → biển đỏ và đọc cảnh báo; chặng sau là biển ước lượng', async ({ page }) => {
  await page.addInitScript(() => {
    const spoken: string[] = [];
    (window as unknown as { __spoken: string[] }).__spoken = spoken;
    const fake = {
      getVoices: () => [{ lang: 'vi-VN', name: 'Test VI' }],
      speak: (u: SpeechSynthesisUtterance) => {
        if (u.text) spoken.push(u.text);
      },
      cancel: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    };
    Object.defineProperty(window, 'speechSynthesis', { value: fake, configurable: true });
  });

  await login(page);
  const res = await page.request.post('/api/trips', { data: { title: 'E2E tốc độ', stops: STOPS } });
  expect(res.status()).toBe(201);
  const { id } = (await res.json()) as { id: string };

  await page.goto(`/trips/${id}/drive?sim=1`);
  await expect(page.getByText('MÔ PHỎNG — không gửi vị trí')).toBeVisible();

  await page.getByLabel('Tốc độ mô phỏng').fill('70');
  await page.getByLabel('Tua').selectOption('5');
  await page.getByRole('button', { name: 'Bắt đầu mô phỏng' }).click();

  const sign = page.getByTestId('speed-limit');
  await expect(sign).toContainText('50', { timeout: 10_000 });
  await expect(sign).toHaveAttribute('data-estimated', 'false');
  await expect(sign).toHaveAttribute('data-overspeed', 'true', { timeout: 10_000 });
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { __spoken: string[] }).__spoken))
    .toContain('Quá tốc độ, giới hạn 50');

  // Nhảy sang chặng 2 (km 1,6): biển 80 ước lượng, 70 km/h không vượt
  await page.getByRole('button', { name: 'Tạm dừng' }).click();
  await page.getByLabel('Nhảy tới km').fill('1.6');
  await page.getByRole('button', { name: 'Nhảy' }).click();
  await expect(sign).toContainText('80');
  await expect(sign).toContainText('TK');
  await expect(sign).toHaveAttribute('data-estimated', 'true');
});
