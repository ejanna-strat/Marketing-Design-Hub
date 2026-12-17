-- Planner: events are Internal or External (owner, Dec 17), shown as a tag on
-- the calendar. Holidays have none; events saved before this have none until
-- edited (the form starts new events on External).

alter table public.social_dates
  add column audience text
  constraint social_dates_audience_check check (audience in ('internal', 'external')),
  add constraint social_dates_audience_events_only check (audience is null or event_type is not null);
