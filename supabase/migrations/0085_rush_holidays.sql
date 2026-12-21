-- RUSH counts greyed-out holidays as days off (owner, Dec 21).
--
-- The planner's greyed-out holidays (`social_dates.blocked`) are days off for
-- the whole Marketing Support Hub. The RUSH check (`is_rush_for()` through
-- `working_days_until()`) now skips them as well as Saturdays and Sundays.
--
-- `social_dates` is readable by the Marketing team only, but requesters'
-- forms check RUSH too, so `is_holiday()` / `off_days()` are security
-- definer and give out only the dates (no names or notes).

-- A greyed-out holiday falls on this date (same rules as dateMatches() in
-- src/lib/planner.ts: month + day, or the Nth / last weekday of the month;
-- year set = that year only).
create or replace function public.is_holiday(p_day date)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.social_dates s
    where s.blocked
      and (s.year is null or s.year = extract(year from p_day))
      and s.month = extract(month from p_day)
      and case
        when s.rule = 'date' then s.day = extract(day from p_day)
        when s.nth = -1 then extract(dow from p_day) = s.weekday
          and extract(day from p_day) + 7
            > extract(day from (date_trunc('month', p_day) + interval '1 month - 1 day'))
        else extract(dow from p_day) = s.weekday
          and ceil(extract(day from p_day) / 7.0) = s.nth
      end
  );
$$;

-- The greyed-out holidays between two dates (at most about two years).
create or replace function public.off_days(p_from date, p_to date)
returns setof date
language sql stable security definer set search_path = ''
as $$
  select d::date
  from generate_series(p_from, least(p_to, p_from + 800), interval '1 day') as d
  where public.is_holiday(d::date)
  order by 1;
$$;

-- Working days (Mon–Fri, Manila, not a greyed-out holiday) after today up
-- to and including the date.
create or replace function public.working_days_until(p_date date)
returns int
language sql stable set search_path = ''
as $$
  select count(*)::int
  from generate_series((now() at time zone 'Asia/Manila')::date + 1, p_date, interval '1 day') as d
  where extract(isodow from d) < 6
    and not public.is_holiday(d::date);
$$;

revoke all on function public.is_holiday(date) from public, anon;
revoke all on function public.off_days(date, date) from public, anon;
grant execute on function public.is_holiday(date) to authenticated, service_role;
grant execute on function public.off_days(date, date) to authenticated, service_role;
