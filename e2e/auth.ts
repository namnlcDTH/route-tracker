import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';
import { expect, type Page } from '@playwright/test';

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const BASE = 'http://localhost:3000';

export const admin = createClient(URL, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
export const OWNER = process.env.E2E_OWNER_EMAIL!;

/**
 * App chỉ đăng nhập bằng Google, test không đi qua Google được. Thay vào đó tạo phiên thật cho owner
 * bằng service role (generateLink + verifyOtp, provider Email vẫn bật ở local), ghi cookie phiên
 * đúng định dạng @supabase/ssr vào trình duyệt test, rồi mở trang chủ.
 */
export async function login(page: Page, email: string = OWNER) {
  await admin.auth.admin.createUser({ email, email_confirm: true }); // bỏ qua lỗi "đã tồn tại"
  const { data, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email });
  if (error) throw error;

  const jar = new Map<string, string>();
  // Như app thật: phiên ghi nhận User-Agent của trình duyệt (trang Tài khoản hiện đúng thiết bị).
  const userAgent = await page.evaluate(() => navigator.userAgent);
  const supabase = createServerClient(URL, ANON, {
    global: { headers: { 'User-Agent': userAgent } },
    cookies: {
      getAll: () => [...jar].map(([name, value]) => ({ name, value })),
      setAll: (list) => list.forEach(({ name, value }) => (value ? jar.set(name, value) : jar.delete(name))),
    },
  });
  const { error: verifyError } = await supabase.auth.verifyOtp({ type: 'magiclink', token_hash: data.properties.hashed_token });
  if (verifyError) throw verifyError;

  await page.context().addCookies([...jar].map(([name, value]) => ({ name, value, url: BASE, sameSite: 'Lax' as const })));
  await page.goto('/');
  await expect(page).toHaveURL(`${BASE}/`, { timeout: 30_000 });
}
