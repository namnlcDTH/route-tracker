import { loadEnvConfig } from '@next/env';
import { createClient } from '@supabase/supabase-js';
import { isOwnerEmail } from '../src/lib/auth/owner';

async function main() {
  loadEnvConfig(process.cwd());
  const args = process.argv.slice(2);
  const force = args.includes('--force');
  const email = args.find((a) => !a.startsWith('--'));
  if (!email) throw new Error('Cách dùng: npx tsx scripts/create-owner.ts <email> [--force]');

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url) throw new Error('Thiếu biến môi trường NEXT_PUBLIC_SUPABASE_URL');
  if (!serviceKey) throw new Error('Thiếu biến môi trường SUPABASE_SERVICE_ROLE_KEY');

  if (!isOwnerEmail(email) && !force) {
    throw new Error(`${email} không nằm trong OWNER_EMAILS; thêm vào OWNER_EMAILS hoặc dùng --force.`);
  }

  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
  const { data, error } = await admin.auth.admin.createUser({ email, email_confirm: true });
  if (error) throw error;
  console.log('Đã tạo user', data.user.id, data.user.email);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
