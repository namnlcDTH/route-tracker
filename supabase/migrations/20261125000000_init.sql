create table public.trips (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users on delete cascade,
  title text not null,
  source_url text,
  status text not null default 'planned' check (status in ('planned', 'active', 'finished')),
  share_token text not null unique,
  planned_start_at timestamptz,
  started_at timestamptz,
  finished_at timestamptz,
  route jsonb not null,
  total_distance_m int not null,
  total_duration_s int not null,
  created_at timestamptz not null default now()
);
create index trips_owner_created on public.trips (owner_id, created_at desc);

create table public.stops (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips on delete cascade,
  seq int not null,
  name text not null,
  lat double precision not null,
  lng double precision not null,
  planned_dwell_min int not null default 0,
  route_index int not null,
  arrived_at timestamptz,
  departed_at timestamptz,
  unique (trip_id, seq)
);

create table public.positions (
  id bigint generated always as identity primary key,
  trip_id uuid not null references public.trips on delete cascade,
  lat double precision not null,
  lng double precision not null,
  speed_kmh real,
  heading real,
  accuracy_m real,
  recorded_at timestamptz not null,
  received_at timestamptz not null default now()
);
create index positions_trip_recorded on public.positions (trip_id, recorded_at);

create table public.trip_progress (
  trip_id uuid primary key references public.trips on delete cascade,
  lat double precision,
  lng double precision,
  speed_kmh real,
  heading real,
  last_fix_at timestamptz,
  distance_done_m int not null default 0,
  current_stop_seq int,
  next_stop_seq int,
  off_route boolean not null default false,
  off_route_streak int not null default 0,
  eta_next_at timestamptz,
  eta_final_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.trips enable row level security;
alter table public.stops enable row level security;
alter table public.positions enable row level security;
alter table public.trip_progress enable row level security;

create policy "owner_all" on public.trips for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy "owner_all" on public.stops for all to authenticated
  using (exists (select 1 from public.trips t where t.id = trip_id and t.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.trips t where t.id = trip_id and t.owner_id = (select auth.uid())));

create policy "owner_all" on public.positions for all to authenticated
  using (exists (select 1 from public.trips t where t.id = trip_id and t.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.trips t where t.id = trip_id and t.owner_id = (select auth.uid())));

create policy "owner_all" on public.trip_progress for all to authenticated
  using (exists (select 1 from public.trips t where t.id = trip_id and t.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.trips t where t.id = trip_id and t.owner_id = (select auth.uid())));
