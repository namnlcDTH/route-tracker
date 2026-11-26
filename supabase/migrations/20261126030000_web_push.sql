-- GĐ3: đăng ký Web Push theo chuyến và nhật ký chống gửi trùng.
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips on delete cascade,
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now(),
  unique (trip_id, endpoint)
);

create table public.trip_notifications (
  trip_id uuid not null references public.trips on delete cascade,
  event_key text not null,
  created_at timestamptz not null default now(),
  primary key (trip_id, event_key)
);

-- Không có policy: chỉ service role (API server) đọc/ghi.
alter table public.push_subscriptions enable row level security;
alter table public.trip_notifications enable row level security;
