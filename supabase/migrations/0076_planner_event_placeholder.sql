-- Social Media Planner (owner, Dec 17): an event can be a placeholder (its
-- date isn't final yet); it shows dashed on the calendar.

alter table public.social_dates add column if not exists tentative boolean not null default false;
