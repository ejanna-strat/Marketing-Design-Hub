-- Release 2, part A (owner, Dec 14):
-- 1. The last review round follows the tier: 1 + its revision rounds (Tiers
--    1–3 stop at V3, Tiers 4–5 at V4; no tier = V3).
-- 2. set_request_tier(): the request's designers and Lead Designers / Super
--    Admins set or change the tier (Accept & assign, Take, or later), and
--    keep or change RUSH. Tagging RUSH after acceptance needs no approval.
-- 3. On hold needs a reason (put_on_hold()), which the requester sees.

create or replace function public.last_review_round(p_tier smallint)
returns int
language sql stable security definer set search_path = ''
as $$
  select least(4, greatest(1, 1 + coalesce((select revision_rounds from public.tiers where id = p_tier), 2)));
$$;
revoke all on function public.last_review_round(smallint) from public, anon;
grant execute on function public.last_review_round(smallint) to authenticated;

create or replace function public.requests_review_rounds()
returns trigger
language plpgsql set search_path = ''
as $$
declare
  stage int;
  last int;
  workflow boolean := coalesce(current_setting('app.workflow', true), '') = 'on';
begin
  -- Only this trigger moves these two.
  new.review_round := old.review_round;
  new.first_draft_at := old.first_draft_at;

  if (new.first_draft_due is distinct from old.first_draft_due or new.date_needed is distinct from old.date_needed)
     and new.first_draft_due is not null and new.first_draft_due > new.date_needed then
    raise exception 'The First Draft Deadline must be on or before the Final Delivery Deadline.';
  end if;
  if new.first_draft_due is distinct from old.first_draft_due then
    insert into public.activity_log (request_id, actor_id, action, from_value, to_value)
    values (new.id, auth.uid(), 'first_draft_due', old.first_draft_due::text, new.first_draft_due::text);
  end if;

  if new.status is distinct from old.status then
    last := public.last_review_round(new.tier);
    stage := case new.status::text
      when 'for_review' then 1 when 'for_review_v2' then 2 when 'for_review_v3' then 3 when 'for_review_v4' then 4 end;
    if stage is not null then
      if stage > old.review_round + 1 then
        raise exception '%', case stage
          when 2 then 'Please send the 1st draft for review first.'
          when 3 then 'Please send V2 for review first.'
          else 'Please send V3 for review first.' end
          using errcode = '42501';
      end if;
      if stage > last and not workflow then
        raise exception 'This request''s tier allows review rounds up to %.',
          case last when 1 then 'the 1st draft' else 'V' || last end
          using errcode = '42501';
      end if;
      if stage < old.review_round and not workflow and not public.is_manager()
         and not exists (
           select 1 from public.request_designers rd join public.designers d on d.id = rd.designer_id
           where rd.request_id = old.id and d.user_id = auth.uid() and rd.response = 'accepted'
         ) then
        raise exception 'This request is already past that review round. Its designers or a Lead Designer can correct it.'
          using errcode = '42501';
      end if;
      new.review_round := stage;
      if stage = 1 and old.first_draft_at is null then
        new.first_draft_at := now();
      end if;
    elsif old.review_round >= last and new.status in ('in_progress', 'for_revision') and not workflow then
      raise exception '% is the last review round for this request''s tier. From here it can only be Completed, put On hold or cancelled.',
        case last when 1 then 'The 1st draft' else 'V' || last end
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

-- Tier and RUSH from the staff side ----------------------------------------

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
  if r.status in ('completed', 'cancelled', 'rejected') then
    raise exception 'This request is closed, so its tier can''t change.';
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

-- On hold with a reason -----------------------------------------------------

alter table public.requests add column on_hold_reason text;

create or replace function public.put_on_hold(p_request_id uuid, p_reason text)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  r public.requests;
  reason text := trim(coalesce(p_reason, ''));
begin
  if not public.is_staff() then
    raise exception 'Only the Marketing team can put requests on hold.' using errcode = '42501';
  end if;
  if public.is_admin_only() then
    raise exception 'Only the Design team can put requests on hold.' using errcode = '42501';
  end if;
  if reason = '' then raise exception 'Please add the reason for putting the request on hold.'; end if;
  if length(reason) > 1000 then raise exception 'Please keep the reason under 1,000 characters.'; end if;
  select * into r from public.requests where id = p_request_id for update;
  if not found then raise exception 'Request not found.'; end if;
  if r.status = 'on_hold' then raise exception 'This request is already on hold.'; end if;
  if r.status in ('completed', 'cancelled', 'rejected') then
    raise exception 'This request is closed, so it can''t be put on hold.';
  end if;
  if not public.is_manager() and exists (
    select 1 from public.request_designers rd join public.designers d on d.id = rd.designer_id
    where rd.request_id = r.id and d.user_id = auth.uid() and rd.response = 'pending'
  ) then
    raise exception 'Please accept the request first; then you can change its status.' using errcode = '42501';
  end if;

  perform set_config('app.workflow', 'on', true);
  update public.requests set status = 'on_hold', on_hold_reason = reason where id = r.id;
  perform set_config('app.workflow', 'off', true);

  insert into public.activity_log (request_id, actor_id, action, note)
  values (r.id, auth.uid(), 'on_hold_reason', reason);
  return jsonb_build_object('id', r.id, 'request_code', r.request_code);
end;
$$;
revoke all on function public.put_on_hold(uuid, text) from public, anon;
grant execute on function public.put_on_hold(uuid, text) to authenticated;

-- Signed-in people put requests on hold only through put_on_hold(). Leaving
-- On hold clears the reason.
create or replace function public.requests_on_hold_note()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.status = 'on_hold' and old.status <> 'on_hold' and auth.uid() is not null
     and coalesce(current_setting('app.workflow', true), '') <> 'on' then
    raise exception 'Please add the reason for putting the request on hold.' using errcode = '42501';
  end if;
  if old.status = 'on_hold' and new.status <> 'on_hold' then
    new.on_hold_reason := null;
  end if;
  return new;
end;
$$;

create trigger requests_on_hold_note
  before update on public.requests
  for each row execute function public.requests_on_hold_note();

-- The 5-year privacy clean-up also clears the On hold reason (copied from 0054).
create or replace function public.anonymize_old_data()
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  cutoff constant timestamptz := now() - interval '5 years';
  removed constant text := 'Removed after 5 years';
  former_designer uuid := (select id from public.designers where email = 'former-designer@example.invalid');
  ids uuid[];
  gone uuid;
  accounts int := 0;
begin
  select coalesce(array_agg(id), '{}') into ids
  from public.requests
  where anonymized_at is null
    and status in ('completed', 'cancelled', 'rejected')
    and updated_at < cutoff;

  -- The request rules (locked closed requests, the activity log) would refuse
  -- or log these edits, so they're off until the end of this run. Other
  -- changes wait for the run to finish (the tables are locked meanwhile).
  alter table public.requests disable trigger user;
  alter table public.request_answers disable trigger user;

  if cardinality(ids) > 0 then
    create temporary table anon_tags on commit drop as
    select r.id,
           r.requester_id,
           'Former requester #' || upper(substr(md5(coalesce(r.requester_id, r.id)::text), 1, 6)) as name,
           'former-requester-' || substr(md5(coalesce(r.requester_id, r.id)::text), 1, 6) || '@example.invalid' as email,
           lower(r.final_approver_email) = lower(r.requester_email) as approver_is_requester
    from public.requests r
    where r.id = any(ids);

    update public.activity_log l set
      actor_label = case
        when l.actor_id is null then l.actor_label
        when l.actor_id = t.requester_id then 'Former requester'
        else 'Former team member'
      end,
      actor_id = null,
      from_value = case
        when l.action = 'requester_name' then t.name
        when l.action = 'final_approver' then 'Former approver'
        when l.action in ('designer', 'designer_added', 'designer_removed') then
          case when l.from_value is not null then 'Former designer' end
        when l.action = 'project_overview' then null
        else l.from_value
      end,
      to_value = case
        when l.action = 'requester_name' then t.name
        when l.action = 'final_approver' then 'Former approver'
        when l.action in ('designer', 'designer_added', 'designer_removed') then
          case when l.to_value is not null then 'Former designer' end
        when l.action = 'project_overview' then null
        else l.to_value
      end,
      -- Automatic notes ("Automatic: …", "Took the request", "Added
      -- themselves") hold no names.
      note = case
        when l.note is null or l.note like 'Automatic:%'
          or l.note in ('Took the request', 'Added themselves') then l.note
        else removed
      end
    from anon_tags t
    where l.request_id = t.id;

    update public.request_answers a set value = case
      when q.field_type::text in ('short_text', 'long_text', 'email') then to_jsonb(removed)
      when jsonb_typeof(a.value) = 'string' and a.value #>> '{}' like 'Other:%' then to_jsonb('Other: ' || removed)
      when jsonb_typeof(a.value) = 'array' then coalesce(
        (select jsonb_agg(case when e like 'Other:%' then 'Other: ' || removed else e end)
         from jsonb_array_elements_text(a.value) e),
        '[]'::jsonb)
      else a.value
    end
    from public.form_questions q
    where q.id = a.question_id and a.request_id = any(ids);

    update public.feedback set comments = null where request_id = any(ids);

    update public.notifications_log set recipients = '{}', error = null where request_id = any(ids);

    -- All of a request's designers become one "Former designer" row.
    insert into public.request_designers (request_id, designer_id, response, responded_at, added_at)
    select request_id, former_designer,
           case when bool_or(response = 'accepted') then 'accepted' else 'pending' end,
           min(responded_at), min(added_at)
    from public.request_designers
    where request_id = any(ids) and designer_id <> former_designer
    group by request_id
    on conflict (request_id, designer_id) do nothing;
    delete from public.request_designers where request_id = any(ids) and designer_id <> former_designer;
    update public.request_designers set added_by = null where request_id = any(ids);

    update public.requests r set
      requester_name = t.name,
      requester_email = t.email,
      final_approver_name = case when t.approver_is_requester then t.name else 'Former approver' end,
      final_approver_email = case when t.approver_is_requester then t.email else 'former-approver@example.invalid' end,
      bu_head_name = case when r.bu_head_name is not null then 'Former BU Head' end,
      bu_head_email = case when r.bu_head_email is not null then 'former-bu-head@example.invalid' end,
      assigned_designer_id = case when r.assigned_designer_id is not null then former_designer end,
      designer_ids = case when cardinality(r.designer_ids) > 0 then array[former_designer] else '{}' end,
      project_overview = case when r.project_overview is not null then removed end,
      return_reason = case when r.return_reason is not null then removed end,
      reassign_reason = case when r.reassign_reason is not null then removed end,
      cancel_reason = case when r.cancel_reason is not null then removed end,
      on_hold_reason = case when r.on_hold_reason is not null then removed end,
      returned_by = null,
      cancelled_by = null,
      anonymized_at = now()
    from anon_tags t
    where r.id = t.id;
  end if;

  for gone in
    select u.id
    from auth.users u
    where coalesce(u.last_sign_in_at, u.created_at) < cutoff
      and not exists (select 1 from public.team_members m where m.email = lower(u.email))
      and not exists (select 1 from public.requests r where r.requester_id = u.id and r.anonymized_at is null)
  loop
    -- One account that can't be deleted doesn't stop the rest.
    begin
      update public.requests set requester_id = null where requester_id = gone;
      update public.activity_log set actor_label = coalesce(actor_label, 'Former user'), actor_id = null
      where actor_id = gone;
      delete from auth.users where id = gone;
      accounts := accounts + 1;
    exception when others then
      raise warning 'anonymize_old_data: account % was not deleted: %', gone, sqlerrm;
    end;
  end loop;

  alter table public.requests enable trigger user;
  alter table public.request_answers enable trigger user;

  return jsonb_build_object('requests', cardinality(ids), 'accounts', accounts);
end;
$$;
