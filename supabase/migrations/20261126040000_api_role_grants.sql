-- Supabase project mới không còn tự cấp SELECT/INSERT/UPDATE/DELETE cho các role API trên bảng
-- do `postgres` tạo (default privileges chỉ còn TRUNCATE/REFERENCES/TRIGGER). Cấp quyền tường minh
-- để hành vi giống nhau ở local (cấu hình cũ) và hosted. RLS vẫn là lớp chặn chính.

-- service_role: API server (bỏ qua RLS) đọc/ghi mọi bảng.
grant select, insert, update, delete on
  public.trips, public.stops, public.positions, public.trip_progress,
  public.push_subscriptions, public.trip_notifications
to service_role;
grant usage, select on all sequences in schema public to service_role;

-- authenticated: owner đăng nhập, bị giới hạn bởi policy "owner_all".
-- Không cấp bảng push (không có policy; chỉ service_role).
grant select, insert, update, delete on
  public.trips, public.stops, public.positions, public.trip_progress
to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- anon: cố ý không cấp gì; người xem link chia sẻ đi qua API server.
