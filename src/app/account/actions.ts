'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { getOwner } from '@/lib/auth/get-owner';
import { getCurrentSession, revokeSession } from '@/lib/auth/sessions';
import { createSupabaseServerClient } from '@/lib/supabase/server';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function requireOwner() {
  const owner = await getOwner();
  if (!owner) redirect('/login');
  return owner;
}

/** Đăng xuất một thiết bị cụ thể (xoá phiên của nó). */
export async function revokeDevice(formData: FormData) {
  const owner = await requireOwner();
  const id = String(formData.get('session_id') ?? '');
  if (!UUID_RE.test(id)) redirect('/account?notice=error');

  const current = await getCurrentSession();
  if (id === current.id) {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut({ scope: 'local' });
    redirect('/login?signed_out=1');
  }
  const ok = await revokeSession(owner.id, id);
  revalidatePath('/account');
  redirect(ok ? '/account?notice=revoked' : '/account?notice=gone');
}

/** Giữ thiết bị này, đăng xuất mọi thiết bị khác. */
export async function signOutOthers() {
  await requireOwner();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signOut({ scope: 'others' });
  revalidatePath('/account');
  redirect(error ? '/account?notice=error' : '/account?notice=others');
}

/** Đăng xuất khỏi mọi thiết bị, kể cả thiết bị này. */
export async function signOutEverywhere() {
  await requireOwner();
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut({ scope: 'global' });
  redirect('/login?signed_out=1');
}
