-- Social Media Planner events (owner, Dec 16): a time (from – to) and a
-- location or platform. Events are on one date (not yearly).

alter table public.social_dates
  add column if not exists start_time time,
  add column if not exists end_time time,
  add column if not exists location text check (location is null or char_length(location) <= 200);
alter table public.social_dates add constraint social_dates_event_times check (
  end_time is null or start_time is null or end_time >= start_time
);
