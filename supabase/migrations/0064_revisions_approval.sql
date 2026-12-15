-- Release 3 (owner, Dec 14): revision requests, Approve final output and
-- automatic closing after an unanswered review.
--
-- * revision_requests: one row = one revision round, written by the requester
--   (or by the request's designers / Lead Designers on their behalf). It can
--   list many points. Requesting moves the request to For revision; the
--   requester can edit it until a designer clicks Work in progress
--   (start_revision); Resolved (resolve_revision, optional note) moves the
--   request to the next review round. Only possible while rounds are left
--   (last_review_round() of the tier). No direct writes: functions only.
-- * approve_final_output(): the requester marks the request Completed while
--   it's for review. Staff can still set Completed as before.
-- * requests.review_since: when the current review round started (kept by a
--   trigger). The daily job sends two follow-ups 2 working days apart and
--   then completes the request (auto_complete_review(), server only).
-- * anonymize_old_data(): copied from 0059, plus revision texts, the RUSH
--   decline reason and the proposed-dates note removed after 5 years.

create type public.revision_status as enum ('open', 'in_progress', 'resolved');

create table public.revision_requests (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests (id) on delete cascade,
  round smallint not null check (round between 1 and 4),
  body text not null check (char_length(body) between 1 and 5000),
  status public.revision_status not null default 'open',
  created_by uuid references public.profiles (id) on delete set null,
  on_behalf boolean not null default false,
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  started_by uuid references public.profiles (id) on delete set null,
  started_at timestamptz,
  resolved_by uuid references public.profiles (id) on delete set null,
  resolved_at timestamptz,
  resolved_note text check (resolved_note is null or char_length(resolved_note) <= 2000)
);
create index revision_requests_request on public.revision_requests (request_id, created_at);
-- At most one unresolved revision per request.
create unique index revision_requests_one_open on public.revision_requests (request_id) where status <> 'resolved';

alter table public.revision_requests enable row level security;
create policy "Team and the requester read revisions" on public.revision_requests
  for select to authenticated
  using (
    public.is_staff()
    or exists (select 1 from public.requests r where r.id = request_id and r.requester_id = auth.uid())
  );
grant select on public.revision_requests to authenticated;

-- A request's accepted designer, or a Super Admin / Lead Designer.
create or replace function public.is_request_team(p_request_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.is_manager() or exists (
    select 1 from public.request_designers rd join public.designers d on d.id = rd.designer_id
    where rd.request_id = p_request_id and d.user_id = auth.uid() and rd.response = 'accepted'
  );
$$;
revoke execute on function public.is_request_team(uuid) from public, anon;
grant execute on function public.is_request_team(uuid) to authenticated;

create or replace function public.review_stage_status(p_round int)
returns public.request_status
language sql immutable set search_path = ''
as $$
  select (case p_round when 1 then 'for_review' when 2 then 'for_review_v2'
                       when 3 then 'for_review_v3' when 4 then 'for_review_v4' end)::public.request_status;
$$;

-- When the current review round started.
alter table public.requests add column if not exists review_since timestamptz;

create or replace function public.requests_track_review()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.status::text like 'for_review%' then
    if new.status is distinct from old.status then
      new.review_since := now();
    else
      new.review_since := old.review_since;
    end if;
  else
    new.review_since := null;
  end if;
  return new;
end;
$$;
drop trigger if exists requests_track_review on public.requests;
create trigger requests_track_review
  before update on public.requests
  for each row execute function public.requests_track_review();

-- Leaving For revision for a review round or Completed some other way (the
-- Status dropdown) closes the open revision too.
create or replace function public.requests_close_revisions()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if old.status = 'for_revision' and new.status is distinct from old.status
     and (new.status::text like 'for_review%' or new.status = 'completed') then
    update public.revision_requests
    set status = 'resolved', resolved_at = now(), resolved_by = auth.uid()
    where request_id = new.id and status <> 'resolved';
  end if;
  return null;
end;
$$;
drop trigger if exists requests_close_revisions on public.requests;
create trigger requests_close_revisions
  after update of status on public.requests
  for each row execute function public.requests_close_revisions();

create or replace function public.request_revision(p_request_id uuid, p_body text)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  r public.requests;
  mine boolean;
  v_body text := trim(coalesce(p_body, ''));
  new_id uuid;
begin
  select * into r from public.requests where id = p_request_id for update;
  if not found then raise exception 'Request not found.' using errcode = '42501'; end if;
  mine := r.requester_id = auth.uid();
  if not mine and not public.is_request_team(r.id) then
    raise exception 'Only the requester, the request''s designers or a Lead Designer can request revisions.'
      using errcode = '42501';
  end if;
  if r.status::text not like 'for_review%' then
    raise exception 'Revisions can be requested while the output is for review.';
  end if;
  if r.review_round >= public.last_review_round(r.tier) then
    raise exception 'No revision rounds are left for this request. Please approve the final output or coordinate with the designer.';
  end if;
  if v_body = '' then raise exception 'Please write the revisions you need.'; end if;
  if char_length(v_body) > 5000 then raise exception 'Please keep the revisions under 5,000 characters.'; end if;

  insert into public.revision_requests (request_id, round, body, created_by, on_behalf)
  values (r.id, r.review_round, v_body, auth.uid(), not mine)
  returning id into new_id;

  perform set_config('app.workflow', 'on', true);
  update public.requests set status = 'for_revision' where id = r.id;
  perform set_config('app.workflow', 'off', true);

  insert into public.activity_log (request_id, actor_id, action, to_value, note)
  values (r.id, auth.uid(), 'revision_requested', r.review_round::text,
          case when mine then null else 'On the requester''s behalf' end);
  return jsonb_build_object('id', r.id, 'request_code', r.request_code, 'revision_id', new_id, 'round', r.review_round);
end;
$$;

create or replace function public.update_revision(p_revision_id uuid, p_body text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v public.revision_requests;
  v_body text := trim(coalesce(p_body, ''));
begin
  select v2.* into v from public.revision_requests v2 join public.requests r on r.id = v2.request_id
  where v2.id = p_revision_id and (v2.created_by = auth.uid() or r.requester_id = auth.uid())
  for update of v2;
  if not found then raise exception 'Revision not found.' using errcode = '42501'; end if;
  if v.status <> 'open' then
    raise exception 'The designer is already working on these revisions, so they can''t be edited. Please coordinate with the designer.';
  end if;
  if v_body = '' then raise exception 'Please write the revisions you need.'; end if;
  if char_length(v_body) > 5000 then raise exception 'Please keep the revisions under 5,000 characters.'; end if;
  if v_body = v.body then return; end if;
  update public.revision_requests set body = v_body, edited_at = now() where id = v.id;
  insert into public.activity_log (request_id, actor_id, action, to_value)
  values (v.request_id, auth.uid(), 'revision_edited', v.round::text);
end;
$$;

create or replace function public.start_revision(p_revision_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v public.revision_requests;
begin
  select * into v from public.revision_requests where id = p_revision_id for update;
  if not found or not public.is_request_team(v.request_id) then
    raise exception 'Only the request''s designers or a Lead Designer can do this.' using errcode = '42501';
  end if;
  if v.status <> 'open' then raise exception 'These revisions are already in progress or resolved.'; end if;
  update public.revision_requests set status = 'in_progress', started_by = auth.uid(), started_at = now()
  where id = v.id;
  insert into public.activity_log (request_id, actor_id, action, to_value)
  values (v.request_id, auth.uid(), 'revision_started', v.round::text);
end;
$$;

create or replace function public.resolve_revision(p_revision_id uuid, p_note text)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v public.revision_requests;
  r public.requests;
  v_note text := nullif(trim(coalesce(p_note, '')), '');
begin
  select * into v from public.revision_requests where id = p_revision_id for update;
  if not found or not public.is_request_team(v.request_id) then
    raise exception 'Only the request''s designers or a Lead Designer can do this.' using errcode = '42501';
  end if;
  if v.status = 'resolved' then raise exception 'These revisions are already resolved.'; end if;
  if char_length(v_note) > 2000 then raise exception 'Please keep the note under 2,000 characters.'; end if;
  select * into r from public.requests where id = v.request_id for update;
  if r.status <> 'for_revision' then
    raise exception 'The request isn''t For revision any more. Please refresh the page.';
  end if;

  update public.revision_requests set
    status = 'resolved', resolved_by = auth.uid(), resolved_at = now(), resolved_note = v_note,
    started_by = coalesce(started_by, auth.uid()), started_at = coalesce(started_at, now())
  where id = v.id;

  perform set_config('app.workflow', 'on', true);
  update public.requests set status = public.review_stage_status(r.review_round + 1) where id = r.id;
  perform set_config('app.workflow', 'off', true);

  insert into public.activity_log (request_id, actor_id, action, to_value, note)
  values (r.id, auth.uid(), 'revision_resolved', v.round::text, v_note);
  return jsonb_build_object('id', r.id, 'request_code', r.request_code, 'round', r.review_round + 1);
end;
$$;

create or replace function public.approve_final_output(p_request_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  r public.requests;
begin
  select * into r from public.requests where id = p_request_id and requester_id = auth.uid() for update;
  if not found then raise exception 'Request not found.' using errcode = '42501'; end if;
  if r.status::text not like 'for_review%' then
    raise exception 'The output can be approved while it''s for review.';
  end if;
  perform set_config('app.workflow', 'on', true);
  update public.requests set status = 'completed' where id = r.id;
  perform set_config('app.workflow', 'off', true);
  insert into public.activity_log (request_id, actor_id, action)
  values (r.id, auth.uid(), 'final_approved');
  return jsonb_build_object('id', r.id, 'request_code', r.request_code);
end;
$$;

-- Server only (the daily job, with the service role): completes a request
-- whose review went unanswered after two follow-ups.
create or replace function public.auto_complete_review(p_request_id uuid)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  r public.requests;
begin
  select * into r from public.requests where id = p_request_id for update;
  if not found or r.status::text not like 'for_review%' then return false; end if;
  perform set_config('app.workflow', 'on', true);
  update public.requests set status = 'completed' where id = r.id;
  perform set_config('app.workflow', 'off', true);
  insert into public.activity_log (request_id, actor_id, actor_label, action, to_value)
  values (r.id, null, 'System', 'auto_completed', r.status::text);
  return true;
end;
$$;

revoke execute on function public.request_revision(uuid, text) from public, anon;
revoke execute on function public.update_revision(uuid, text) from public, anon;
revoke execute on function public.start_revision(uuid) from public, anon;
revoke execute on function public.resolve_revision(uuid, text) from public, anon;
revoke execute on function public.approve_final_output(uuid) from public, anon;
grant execute on function public.request_revision(uuid, text) to authenticated;
grant execute on function public.update_revision(uuid, text) to authenticated;
grant execute on function public.start_revision(uuid) to authenticated;
grant execute on function public.resolve_revision(uuid, text) to authenticated;
grant execute on function public.approve_final_output(uuid) to authenticated;
revoke execute on function public.auto_complete_review(uuid) from public, anon, authenticated;
grant execute on function public.auto_complete_review(uuid) to service_role;

-- Requests already for review: their round started at the last status change.
alter table public.requests disable trigger user;
update public.requests q set review_since = coalesce(
  (select max(a.created_at) from public.activity_log a
    where a.request_id = q.id and a.action = 'status' and a.to_value = q.status::text),
  q.updated_at)
where q.status::text like 'for_review%';
alter table public.requests enable trigger user;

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

    update public.revision_requests set
      body = removed,
      resolved_note = case when resolved_note is null then null else removed end
    where request_id = any(ids);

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
      rush_decline_reason = case when r.rush_decline_reason is not null then removed end,
      proposed_note = case when r.proposed_note is not null then removed end,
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

