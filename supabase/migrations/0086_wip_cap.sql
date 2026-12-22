-- WIP cap (Lead Designer, Dec 22; from the proposed SLA: "A maximum of 4
-- points of active deliverables per designer").
--
-- * Active work = In progress, the review rounds and For revision. A request
--   counts its tier's WIP points (no tier = 1) for every designer on it who
--   has accepted. Designer assigned (not yet started), On hold and Completed
--   don't count.
-- * Starting work (moving a request into an active status from Not started,
--   New request or On hold, Resume included) is refused when it would take any
--   of its accepted designers over the cap. No overrides, RUSH included.
-- * Accepting, taking and assigning stay allowed at the cap.

create or replace function public.wip_cap()
returns int
language sql immutable set search_path = ''
as $$ select 4 $$;

create or replace function public.is_wip_status(p_status text)
returns boolean
language sql immutable set search_path = ''
as $$
  select p_status in ('in_progress', 'for_review', 'for_review_v2', 'for_review_v3', 'for_review_v4', 'for_revision');
$$;

-- A designer's WIP points on active work, leaving out one request.
create or replace function public.designer_wip(p_designer uuid, p_except uuid default null)
returns int
language sql stable set search_path = ''
as $$
  select coalesce(sum(coalesce(t.wip_points, 1)), 0)::int
  from public.request_designers rd
  join public.requests r on r.id = rd.request_id
  left join public.tiers t on t.id = r.tier
  where rd.designer_id = p_designer
    and rd.response = 'accepted'
    and public.is_wip_status(r.status::text)
    and (p_except is null or r.id <> p_except);
$$;

create or replace function public.requests_wip_cap()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  d record;
  adding int;
  total int;
begin
  if not public.is_wip_status(new.status::text) or public.is_wip_status(old.status::text) then
    return new;
  end if;
  adding := coalesce((select t.wip_points from public.tiers t where t.id = new.tier), 1);
  for d in
    select ds.id, ds.display_name
    from public.request_designers rd
    join public.designers ds on ds.id = rd.designer_id
    where rd.request_id = new.id and rd.response = 'accepted'
  loop
    total := public.designer_wip(d.id, new.id) + adding;
    if total > public.wip_cap() then
      raise exception using
        errcode = '42501',
        message = format(
          'Starting this would put %s at %s WIP points (max %s). Put an In progress request on hold or finish one first; this one can stay as Not started for now.',
          d.display_name, total, public.wip_cap()
        );
    end if;
  end loop;
  return new;
end;
$$;

drop trigger if exists requests_wip_cap on public.requests;
create trigger requests_wip_cap
  before update of status on public.requests
  for each row execute function public.requests_wip_cap();

revoke all on function public.designer_wip(uuid, uuid) from public, anon;
grant execute on function public.designer_wip(uuid, uuid) to authenticated, service_role;
revoke all on function public.requests_wip_cap() from public, anon, authenticated;
