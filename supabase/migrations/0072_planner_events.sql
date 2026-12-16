-- Social Media Planner events (owner, Dec 16): besides posts and holidays,
-- the calendar holds events (Live, Online or Hybrid) with a "prepare a post"
-- reminder. They're kept with the holidays (same dates and rules) but have
-- an event_type, no category and never grey out the day.

alter table public.social_dates
  add column if not exists event_type text check (event_type is null or event_type in ('live', 'online', 'hybrid'));
alter table public.social_dates alter column category_id drop not null;
alter table public.social_dates add constraint social_dates_event_or_category check (
  (event_type is not null and category_id is null and not blocked)
  or (event_type is null and category_id is not null)
);
