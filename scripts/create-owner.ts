import { loadEnvConfig } from '@next/env';
import { createClient } from '@supabase/supabase-js';

async function main() {
  loadEnvConfig(process.cwd());
  const email = process.argv[2];
  if (!email) throw new Error('Cách dùng: npx tsx scripts/create-owner.ts <email>');
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  });
  const { data, error } = await admin.auth.admin.createUser({ email, email_confirm: true });
  if (error) throw error;
  console.log('Đã tạo user', data.user.id, data.user.email);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
