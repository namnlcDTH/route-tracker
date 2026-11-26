-- Dedupe retried batches. The unique index covers the same columns as the old
-- non-unique positions_trip_recorded index, so the old one is redundant.
create unique index positions_trip_recorded_unique on public.positions (trip_id, recorded_at);
drop index public.positions_trip_recorded;
