-- Past requests can be tagged RUSH (owner, Dec 15): the tier and RUSH can also
-- change on Completed requests. Cancelled and Returned stay locked. Same as 0059 otherwise.

create or replace function public.set_request_tier(p_request_id uuid, p_tier smallint, p_rush boolean)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  r public.requests;
begin
  if not public.is_staff() or public.is_admin_only() then
    raise exception 'Only the Design team can change a request''s tier.' using errcode = '42501';
  end if;
  select * into r from public.requests where id = p_request_id for update;
  if not found then raise exception 'Request not found.'; end if;
  if r.status in ('cancelled', 'rejected') then
    raise exception 'Cancelled and Returned requests can''t change.';
  end if;
  if not exists (select 1 from public.tiers where id = p_tier) then
    raise exception 'Please choose a tier.';
  end if;
  if not public.is_manager() and not exists (
    select 1 from public.request_designers rd join public.designers d on d.id = rd.designer_id
    where rd.request_id = r.id and d.user_id = auth.uid()
  ) then
    raise exception 'Only this request''s designers or a Lead Designer can change its tier.' using errcode = '42501';
  end if;

  perform set_config('app.workflow', 'on', true);
  update public.requests set tier = p_tier, is_rush = coalesce(p_rush, r.is_rush) where id = r.id;
  perform set_config('app.workflow', 'off', true);

  if r.tier is distinct from p_tier then
    insert into public.activity_log (request_id, actor_id, action, from_value, to_value)
    values (r.id, auth.uid(), 'tier', r.tier::text, p_tier::text);
  end if;
  if p_rush is not null and p_rush is distinct from r.is_rush then
    insert into public.activity_log (request_id, actor_id, action, from_value, to_value)
    values (r.id, auth.uid(), 'rush',
            case when r.is_rush then 'RUSH' else 'Not rush' end,
            case when p_rush then 'RUSH' else 'Not rush' end);
  end if;
  return jsonb_build_object('id', r.id, 'request_code', r.request_code);
end;
$$;
revoke all on function public.set_request_tier(uuid, smallint, boolean) from public, anon;
grant execute on function public.set_request_tier(uuid, smallint, boolean) to authenticated;
