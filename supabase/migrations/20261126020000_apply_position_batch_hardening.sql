-- Hardening of apply_position_batch:
--  * positions are always written with p_trip (trip_id inside p_positions is ignored);
--  * returns false (writes nothing) when p_progress.trip_id does not match p_trip.
-- Otherwise unchanged: only while the trip is active (row lock serialises against /finish)
-- and only if it advances last_fix_at (rejects stale/out-of-order batches).
create or replace function public.apply_position_batch(
  p_trip uuid,
  p_positions jsonb,
  p_progress jsonb,
  p_stops jsonb
) returns boolean
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_status text;
  v_last timestamptz;
  v_new timestamptz;
begin
  -- Text comparison so a malformed trip_id never raises (just rejects).
  if lower(p_progress->>'trip_id') is distinct from p_trip::text then
    return false;
  end if;

  select status into v_status from public.trips where id = p_trip for update;
  if v_status is distinct from 'active' then
    return false;
  end if;

  select last_fix_at into v_last from public.trip_progress where trip_id = p_trip;
  v_new := (p_progress->>'last_fix_at')::timestamptz;
  if v_last is not null and v_new is not null and v_new <= v_last then
    return false;
  end if;

  insert into public.positions (trip_id, lat, lng, speed_kmh, heading, accuracy_m, recorded_at)
  select p_trip, r.lat, r.lng, r.speed_kmh, r.heading, r.accuracy_m, r.recorded_at
  from jsonb_to_recordset(coalesce(p_positions, '[]'::jsonb)) as r(
    lat double precision, lng double precision, speed_kmh real,
    heading real, accuracy_m real, recorded_at timestamptz
  )
  on conflict (trip_id, recorded_at) do nothing;

  insert into public.trip_progress
  select * from jsonb_populate_record(null::public.trip_progress, p_progress)
  on conflict (trip_id) do update set
    lat = excluded.lat,
    lng = excluded.lng,
    speed_kmh = excluded.speed_kmh,
    heading = excluded.heading,
    last_fix_at = excluded.last_fix_at,
    distance_done_m = excluded.distance_done_m,
    current_stop_seq = excluded.current_stop_seq,
    next_stop_seq = excluded.next_stop_seq,
    off_route = excluded.off_route,
    off_route_streak = excluded.off_route_streak,
    eta_next_at = excluded.eta_next_at,
    eta_final_at = excluded.eta_final_at,
    updated_at = excluded.updated_at;

  update public.stops s
  set arrived_at = x.arrived_at, departed_at = x.departed_at
  from jsonb_to_recordset(coalesce(p_stops, '[]'::jsonb)) as x(id uuid, arrived_at timestamptz, departed_at timestamptz)
  where s.id = x.id and s.trip_id = p_trip;

  return true;
end;
$$;

revoke all on function public.apply_position_batch(uuid, jsonb, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.apply_position_batch(uuid, jsonb, jsonb, jsonb) to service_role;
