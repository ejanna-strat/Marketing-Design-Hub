-- Social Media Planner holidays (owner, Dec 16).
--
-- * rule 'nth_weekday': "the Nth <weekday> of <month>" (Mother's Day = 2nd
--   Sunday of May, National Heroes Day = last Monday of August; nth -1 =
--   last). rule 'date' keeps month + day.
-- * year: set for a one-off holiday (e.g. a special non-working day marked
--   from the calendar); null = every year.
-- * blocked (greyed out) is now on by default: holidays grey out the day
--   automatically; on_calendar = "remind us to prepare a post".

alter table public.social_dates
  add column if not exists rule text not null default 'date' check (rule in ('date', 'nth_weekday')),
  add column if not exists nth smallint check (nth is null or nth in (1, 2, 3, 4, -1)),
  add column if not exists weekday smallint check (weekday is null or weekday between 0 and 6),
  add column if not exists year smallint check (year is null or year between 2000 and 2100);
alter table public.social_dates alter column day drop not null;
alter table public.social_dates drop constraint if exists social_dates_real_day;
alter table public.social_dates add constraint social_dates_rule_parts check (
  (rule = 'date' and day is not null and make_date(2024, month, day) is not null)
  or (rule = 'nth_weekday' and nth is not null and weekday is not null)
);
alter table public.social_dates alter column blocked set default true;
