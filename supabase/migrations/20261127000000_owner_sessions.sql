-- Quản lý phiên đăng nhập của chủ chuyến (trang /account).
-- Supabase JS không có API liệt kê/thu hồi từng phiên, nên đọc thẳng auth.sessions.
-- Chỉ service_role được gọi; server đã kiểm tra người gọi là chủ chuyến và truyền đúng user id của họ.

create or replace function public.list_user_sessions(p_user_id uuid)
returns table (
  id uuid,
  created_at timestamptz,
  updated_at timestamptz,
  refreshed_at timestamptz,
  not_after timestamptz,
  user_agent text,
  ip text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    s.id,
    s.created_at,
    s.updated_at,
    s.refreshed_at::timestamptz,
    s.not_after,
    s.user_agent,
    host(s.ip)
  from auth.sessions s
  where s.user_id = p_user_id
    and (s.not_after is null or s.not_after > now())
  order by coalesce(s.refreshed_at::timestamptz, s.updated_at, s.created_at) desc;
$$;

-- Xoá phiên: refresh token của phiên bị xoá theo (on delete cascade), access token còn lại
-- bị GoTrue từ chối ở lần kiểm tra kế tiếp (session_not_found) → thiết bị đó bị đăng xuất.
create or replace function public.revoke_user_session(p_user_id uuid, p_session_id uuid)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  deleted integer;
begin
  delete from auth.sessions s where s.id = p_session_id and s.user_id = p_user_id;
  get diagnostics deleted = row_count;
  return deleted > 0;
end;
$$;

revoke all on function public.list_user_sessions(uuid) from public, anon, authenticated;
revoke all on function public.revoke_user_session(uuid, uuid) from public, anon, authenticated;
grant execute on function public.list_user_sessions(uuid) to service_role;
grant execute on function public.revoke_user_session(uuid, uuid) to service_role;
