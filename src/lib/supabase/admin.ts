import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { publicEnv, requireServerEnv } from '@/lib/env';

let client: SupabaseClient | null = null;

/** Service role: bỏ qua RLS. Chỉ gọi sau khi đã kiểm tra quyền. */
export function createSupabaseAdmin(): SupabaseClient {
  client ??= createClient(publicEnv.supabaseUrl, requireServerEnv('SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}
