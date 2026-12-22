-- Release 2 part C (owner, Dec 15): turnaround counts from when the dates are
-- settled, not from filing.
--
-- requests.dates_settled_at = when the request's deadlines were agreed:
--   * the first time a designer accepts (status leaves New request for
--     Designer assigned or later) with no proposed dates open, or
--   * when the requester accepts proposed dates on accepted work (this moves
--     it to that moment, since the deadlines changed).
-- Kept only by the trigger below; nobody sets it directly. Requests that
-- were returned or cancelled before that never get one ("waiting time" in
-- the app then runs from filing to closing).

alter table public.requests add column if not exists dates_settled_at timestamptz;

create or replace function public.requests_dates_settled()
returns trigger
language plpgsql set search_path = ''
as $$
declare
  accepted boolean;
begin
  if tg_op = 'INSERT' then
    new.dates_settled_at := null;
    return new;
  end if;

  new.dates_settled_at := old.dates_settled_at;
  accepted := new.status::text in (
    'designer_assigned', 'in_progress', 'for_review', 'for_review_v2', 'for_review_v3',
    'for_review_v4', 'for_revision', 'completed', 'on_hold'
  ) and (new.status <> 'on_hold' or coalesce(new.on_hold_from::text, 'new_request') <> 'new_request');

  if not accepted or new.proposed_date_needed is not null then
    return new;
  end if;

  if new.dates_settled_at is null
     or (old.proposed_date_needed is not null and new.date_needed = old.proposed_date_needed) then
    new.dates_settled_at := now();
  end if;
  return new;
end;
$$;

-- "zz" so it runs after the other before-update triggers (they run in name
-- order), seeing the final status and proposal.
drop trigger if exists requests_zz_dates_settled on public.requests;
create trigger requests_zz_dates_settled
  before insert or update on public.requests
  for each row execute function public.requests_dates_settled();

-- Existing requests: the first time they reached Designer assigned or later
-- (activity log), else the first designer acceptance. Skipped while proposed
-- dates are open. Triggers off so updated_at and the log stay as they are.
alter table public.requests disable trigger user;
update public.requests r set dates_settled_at = s.at
from (
  select q.id, coalesce(
    (select min(a.created_at) from public.activity_log a
      where a.request_id = q.id and a.action = 'status'
        and a.to_value in ('designer_assigned', 'in_progress', 'for_review', 'for_review_v2', 'for_review_v3',
                           'for_review_v4', 'for_revision', 'completed')),
    (select min(d.responded_at) from public.request_designers d
      where d.request_id = q.id and d.response = 'accepted')
  ) as at
  from public.requests q
  where q.dates_settled_at is null and q.proposed_date_needed is null
) s
where r.id = s.id and s.at is not null;
alter table public.requests enable trigger user;
