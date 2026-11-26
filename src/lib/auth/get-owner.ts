import 'server-only';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { isOwnerEmail } from './owner';

export interface Owner {
  id: string;
  email: string;
}

export async function getOwner(): Promise<Owner | null> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email || !isOwnerEmail(user.email)) return null;
  return { id: user.id, email: user.email };
}
