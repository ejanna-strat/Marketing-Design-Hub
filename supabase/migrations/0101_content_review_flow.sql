-- Content review flow (owner, Dec 29):
-- New request → Accepted → In progress → For review – 1st Draft → For revisions
-- → Revising → For review – Revisions Applied → … → Draft approved → For review
-- – Final Output → (For revisions → Revising → For review – Final Output) →
-- Final output approved → Completed. Hold, Canceled and Returned as before.
-- * Every request has one Main approver: the BU head when BU approval is
--   needed, else the requester or one of the reviewers they listed.
-- * The requester, the BU head and the listed reviewers (by the email they
--   sign in with) can request revisions (one round; others add their notes
--   until the writer clicks Work in progress) or approve. Only the Main
--   approver's approval moves the content on (Draft approved / Final output
--   approved); the others show as a checklist.
-- * The writer: Work in progress (→ Revising), Resolved (→ Revisions Applied,
--   or back to Final Output), and Move to final output without the Main
--   approver's sign-off once at least one reviewer approved the draft.
-- * The Marketing Lead can approve on the Main approver's behalf once a
--   review has waited content_settings.lead_bypass_days working days.
-- * Revision rounds follow the asset type's limit (null = no limit).
-- The automatic statuses are set only by these functions (app.content_flow).

alter table public.content_requests disable trigger content_requests_rules;
alter table public.content_requests disable trigger content_requests_log;
alter table public.content_requests drop constraint content_requests_status_check;
update public.content_requests set status = 'for_review_draft' where status = 'for_approval';
update public.content_requests set status = 'draft_approved' where status in ('approved', 'revisions');
alter table public.content_requests
  add constraint content_requests_status_check check (status in (
    'new_request', 'confirmed', 'in_progress', 'for_review_draft', 'revisions', 'revising', 'for_review_applied',
    'draft_approved', 'for_review_final', 'final_approved', 'completed', 'on_hold', 'cancelled', 'returned'
  )),
  add column main_approver_name text check (char_length(main_approver_name) <= 120),
  add column main_approver_email text check (char_length(main_approver_email) <= 254),
  add column review_round int not null default 0,
  add column review_since timestamptz,
  add column lead_notified_at timestamptz,
  add column final_without_main boolean not null default false;
update public.content_requests set
  main_approver_name = case when needs_bu_approval and bu_head_email is not null then bu_head_name else requester_name end,
  main_approver_email = case when needs_bu_approval and bu_head_email is not null then bu_head_email else requester_email end;
alter table public.content_requests enable trigger content_requests_rules;
alter table public.content_requests enable trigger content_requests_log;

alter table public.content_settings
  add column lead_bypass_days int not null default 3 check (lead_bypass_days between 1 and 30);

-- Status groups ------------------------------------------------------------------

create or replace function public.content_review_stage(s text)
returns text language sql immutable set search_path = ''
as $$
  select case when s in ('for_review_final', 'final_approved') then 'final'
              when s in ('for_review_draft', 'for_review_applied', 'draft_approved') then 'draft' end
$$;
create or replace function public.content_is_review(s text)
returns boolean language sql immutable set search_path = ''
as $$ select s in ('for_review_draft', 'for_review_applied', 'for_review_final') $$;
create or replace function public.content_needs_editable_link(s text)
returns boolean language sql immutable set search_path = ''
as $$ select s in ('for_review_draft', 'revisions', 'revising', 'for_review_applied', 'draft_approved',
                   'for_review_final', 'final_approved', 'completed') $$;
create or replace function public.content_needs_final_link(s text)
returns boolean language sql immutable set search_path = ''
as $$ select s in ('for_review_final', 'final_approved', 'completed') $$;

-- Working days since a moment (weekends and greyed-out holidays not counted).
create or replace function public.content_working_days_since(p timestamptz)
returns int language sql stable set search_path = ''
as $$
  select count(*)::int
  from generate_series((p at time zone 'Asia/Manila')::date + 1, (now() at time zone 'Asia/Manila')::date, interval '1 day') d
  where extract(isodow from d) < 6 and not public.is_holiday(d::date)
$$;

-- Who's who on a request ---------------------------------------------------------

create or replace function public.my_email()
returns text language sql stable security definer set search_path = ''
as $$ select lower(email) from public.profiles where id = auth.uid() $$;
revoke execute on function public.my_email() from public, anon;
grant execute on function public.my_email() to authenticated;

-- 'main', 'reviewer' or null for the signed-in person.
create or replace function public.content_reviewer_kind(p_request uuid)
returns text language plpgsql stable security definer set search_path = ''
as $$
declare
  r public.content_requests;
  me text := public.my_email();
begin
  select * into r from public.content_requests where id = p_request;
  if not found or me is null then
    return null;
  end if;
  if lower(r.main_approver_email) = me then
    return 'main';
  end if;
  if r.requester_id = auth.uid() or lower(r.requester_email) = me
     or (r.needs_bu_approval and lower(r.bu_head_email) = me)
     or exists (select 1 from jsonb_array_elements(coalesce(r.reviewers, '[]'::jsonb)) x where lower(x ->> 'email') = me) then
    return 'reviewer';
  end if;
  return null;
end;
$$;
revoke execute on function public.content_reviewer_kind(uuid) from public, anon;
grant execute on function public.content_reviewer_kind(uuid) to authenticated;

create or replace function public.content_is_reviewer(p_request uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select public.content_reviewer_kind(p_request) is not null $$;
revoke execute on function public.content_is_reviewer(uuid) from public, anon;
grant execute on function public.content_is_reviewer(uuid) to authenticated;

create or replace function public.content_can_handle()
returns boolean language sql stable security definer set search_path = ''
as $$ select public.is_content_writer() or public.is_super_admin() $$;
revoke execute on function public.content_can_handle() from public, anon;
grant execute on function public.content_can_handle() to authenticated;

-- Reviewers who didn't file the request can read it.
create policy "Reviewers read their content requests" on public.content_requests
  for select to authenticated using (public.content_is_reviewer(id));

-- Rules ----------------------------------------------------------------------------

create or replace function public.content_requests_rules()
returns trigger
language plpgsql set search_path = ''
as $$
declare
  staff boolean := public.is_staff();
  flow boolean := coalesce(current_setting('app.content_flow', true), '') = 'on';
  accept_cols text[] := array['needed_by', 'proposed_due', 'proposed_note', 'proposed_at', 'status',
                              'confirmed_at', 'updated_at', 'dates_settled_at'];
  cancel_cols text[] := array['status', 'cancel_reason', 'proposed_due', 'proposed_note', 'proposed_at', 'updated_at'];
begin
  new.updated_at := now();
  if new.status = 'in_progress' and new.date_started is null then
    new.date_started := now();
  end if;
  if new.status = 'completed' and old.status <> 'completed' then
    new.date_completed := now();
  elsif new.status <> 'completed' then
    new.date_completed := null;
  end if;
  if new.status in ('completed', 'cancelled', 'returned') then
    new.proposed_due := null;
    new.proposed_note := null;
    new.proposed_at := null;
  end if;
  if new.proposed_due is not null and new.status not in ('new_request', 'confirmed', 'on_hold') then
    raise exception 'The requester hasn''t answered the proposed date yet.' using errcode = '42501';
  end if;
  if new.status not in ('new_request', 'cancelled', 'returned') and new.proposed_due is null then
    if new.dates_settled_at is null then
      new.dates_settled_at := now();
    elsif old.proposed_due is not null and old.status <> 'new_request' then
      new.dates_settled_at := now();
    end if;
  end if;
  if new.status is distinct from old.status then
    if public.content_needs_editable_link(new.status) and jsonb_array_length(new.editable_links) = 0 then
      raise exception 'Add the editable file link first.' using errcode = '42501';
    end if;
    if public.content_needs_final_link(new.status) and jsonb_array_length(new.final_links) = 0 then
      raise exception 'Add the final output link first.' using errcode = '42501';
    end if;
    -- Statuses the review buttons set, and the order of the hand-picked ones.
    if not flow then
      if new.status in ('revisions', 'revising', 'for_review_applied', 'draft_approved', 'final_approved') then
        raise exception 'That status is set by the review buttons.' using errcode = '42501';
      end if;
      if new.status = 'for_review_draft' and old.status not in ('confirmed', 'in_progress', 'on_hold') then
        raise exception 'For review – 1st Draft comes after In progress.' using errcode = '42501';
      end if;
      if new.status = 'for_review_final' and old.status not in ('draft_approved', 'on_hold') then
        raise exception 'The draft needs to be approved first (or use Move to final output).' using errcode = '42501';
      end if;
      if new.status = 'completed' and old.status <> 'final_approved' then
        raise exception 'The final output needs to be approved before it''s completed.' using errcode = '42501';
      end if;
    end if;
    -- A new review round starts the wait for an answer.
    if public.content_is_review(new.status) then
      new.review_round := old.review_round + 1;
      new.review_since := now();
      new.lead_notified_at := null;
    else
      new.review_since := null;
    end if;
  end if;
  -- The app's own jobs (service role, no signed-in person) aren't limited.
  if staff or flow or auth.uid() is null then
    return new;
  end if;
  if old.status = 'confirmed' and old.proposed_due is not null then
    if new.status = 'cancelled' then
      if (to_jsonb(new) - cancel_cols) <> (to_jsonb(old) - cancel_cols) then
        raise exception 'You can only cancel the request.' using errcode = '42501';
      end if;
      return new;
    end if;
    if new.status <> 'confirmed' or new.proposed_due is not null or new.needed_by is distinct from old.proposed_due
       or (to_jsonb(new) - accept_cols) <> (to_jsonb(old) - accept_cols) then
      raise exception 'You can only accept the proposed date.' using errcode = '42501';
    end if;
    return new;
  end if;
  if old.status <> 'new_request' then
    raise exception 'This request can no longer be changed.' using errcode = '42501';
  end if;
  if new.status = 'confirmed' then
    if old.proposed_due is null or new.needed_by is distinct from old.proposed_due then
      raise exception 'There is no proposed date to accept.' using errcode = '42501';
    end if;
  elsif new.status not in ('new_request', 'cancelled') then
    raise exception 'You can''t change the status.' using errcode = '42501';
  end if;
  if new.request_code is distinct from old.request_code
     or new.requester_id is distinct from old.requester_id
     or new.return_reason is distinct from old.return_reason
     or new.editable_link is distinct from old.editable_link
     or new.final_link is distinct from old.final_link
     or new.editable_links is distinct from old.editable_links
     or new.final_links is distinct from old.final_links
     or new.published is distinct from old.published
     or new.website_link is distinct from old.website_link
     or new.youtube_link is distinct from old.youtube_link
     or new.design_request_id is distinct from old.design_request_id
     or new.design_template_link is distinct from old.design_template_link
     or new.template_status is distinct from old.template_status
     or new.library_item_id is distinct from old.library_item_id
     or new.review_round is distinct from old.review_round
     or new.final_without_main is distinct from old.final_without_main
     or (new.status = 'new_request' and new.proposed_due is distinct from old.proposed_due) then
    raise exception 'You can''t change that.' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- Revisions and approvals ------------------------------------------------------------

create table public.content_revisions (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.content_requests (id) on delete cascade,
  round int not null,
  stage text not null check (stage in ('draft', 'final')),
  status text not null default 'open' check (status in ('open', 'in_progress', 'resolved')),
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete set null,
  started_at timestamptz,
  started_by uuid references public.profiles (id) on delete set null,
  resolved_at timestamptz,
  resolved_by uuid references public.profiles (id) on delete set null,
  resolved_note text check (char_length(resolved_note) <= 2000)
);
create index content_revisions_request_idx on public.content_revisions (request_id, created_at);
create unique index content_revisions_one_open on public.content_revisions (request_id) where status <> 'resolved';

create table public.content_revision_notes (
  id uuid primary key default gen_random_uuid(),
  revision_id uuid not null references public.content_revisions (id) on delete cascade,
  author_id uuid references public.profiles (id) on delete set null,
  author_name text not null check (char_length(author_name) <= 200),
  body text not null check (char_length(body) between 1 and 5000),
  on_behalf boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index content_revision_notes_revision_idx on public.content_revision_notes (revision_id, created_at);

create table public.content_approvals (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.content_requests (id) on delete cascade,
  round int not null,
  stage text not null check (stage in ('draft', 'final')),
  approver_id uuid references public.profiles (id) on delete set null,
  approver_name text not null check (char_length(approver_name) <= 200),
  approver_email text not null check (char_length(approver_email) <= 254),
  is_main boolean not null default false,
  on_behalf boolean not null default false,
  note text check (char_length(note) <= 2000),
  created_at timestamptz not null default now(),
  unique (request_id, round, approver_email)
);

alter table public.content_revisions enable row level security;
alter table public.content_revision_notes enable row level security;
alter table public.content_approvals enable row level security;
create policy "Read revisions of requests you can see" on public.content_revisions
  for select to authenticated using (exists (select 1 from public.content_requests r where r.id = request_id));
create policy "Read revision notes of requests you can see" on public.content_revision_notes
  for select to authenticated using (
    exists (select 1 from public.content_revisions v join public.content_requests r on r.id = v.request_id
            where v.id = revision_id)
  );
create policy "Read approvals of requests you can see" on public.content_approvals
  for select to authenticated using (exists (select 1 from public.content_requests r where r.id = request_id));
grant select on public.content_revisions, public.content_revision_notes, public.content_approvals to authenticated;

create or replace function public.content_set_status(p_request uuid, p_status text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform set_config('app.content_flow', 'on', true);
  update public.content_requests set status = p_status where id = p_request;
  perform set_config('app.content_flow', '', true);
end;
$$;
revoke execute on function public.content_set_status(uuid, text) from public, anon, authenticated;

create or replace function public.content_my_name()
returns text language sql stable security definer set search_path = ''
as $$ select coalesce(nullif(trim(full_name), ''), email) from public.profiles where id = auth.uid() $$;
revoke execute on function public.content_my_name() from public, anon, authenticated;

-- A reviewer asks for revisions (or adds their notes to the open round); the
-- writer can add them on a reviewer's behalf.
create or replace function public.content_request_revision(p_request uuid, p_body text, p_on_behalf boolean default false)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  r public.content_requests;
  rev uuid;
  lim int;
  used int;
begin
  select * into r from public.content_requests where id = p_request for update;
  if not found then
    raise exception 'Request not found.' using errcode = '42501';
  end if;
  if p_on_behalf then
    if not public.content_can_handle() then
      raise exception 'Only the content writer can add revisions for a reviewer.' using errcode = '42501';
    end if;
  elsif public.content_reviewer_kind(p_request) is null then
    raise exception 'Only the reviewers of this request can ask for revisions.' using errcode = '42501';
  end if;
  if char_length(trim(coalesce(p_body, ''))) not between 1 and 5000 then
    raise exception 'Please write your revisions (up to 5,000 characters).' using errcode = '22023';
  end if;
  if r.status = 'revisions' then
    select id into rev from public.content_revisions where request_id = r.id and status = 'open';
  elsif public.content_is_review(r.status) then
    select a.revision_limit into lim from public.content_asset_types a where a.name = r.asset_type;
    select count(*) into used from public.content_revisions where request_id = r.id;
    if lim is not null and used >= lim then
      raise exception 'There are no revision rounds left for this request.' using errcode = '42501';
    end if;
    insert into public.content_revisions (request_id, round, stage, created_by)
    values (r.id, r.review_round, public.content_review_stage(r.status), auth.uid())
    returning id into rev;
    perform public.content_set_status(r.id, 'revisions');
  end if;
  if rev is null then
    raise exception 'Revisions can only be asked for while the content is for review.' using errcode = '42501';
  end if;
  insert into public.content_revision_notes (revision_id, author_id, author_name, body, on_behalf)
  values (rev, auth.uid(), coalesce(public.content_my_name(), 'Reviewer'), trim(p_body), p_on_behalf);
  return rev;
end;
$$;

-- The author edits their note until the writer starts on the revisions.
create or replace function public.content_update_revision_note(p_note uuid, p_body text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if char_length(trim(coalesce(p_body, ''))) not between 1 and 5000 then
    raise exception 'Please write your revisions (up to 5,000 characters).' using errcode = '22023';
  end if;
  update public.content_revision_notes n set body = trim(p_body), updated_at = now()
  from public.content_revisions v
  where n.id = p_note and v.id = n.revision_id and v.status = 'open' and n.author_id = auth.uid();
  if not found then
    raise exception 'This note can no longer be edited.' using errcode = '42501';
  end if;
end;
$$;

create or replace function public.content_start_revision(p_request uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not public.content_can_handle() then
    raise exception 'Only the content writer can do that.' using errcode = '42501';
  end if;
  update public.content_revisions set status = 'in_progress', started_at = now(), started_by = auth.uid()
  where request_id = p_request and status = 'open';
  if not found then
    raise exception 'There are no new revisions to start.' using errcode = '42501';
  end if;
  perform public.content_set_status(p_request, 'revising');
end;
$$;

create or replace function public.content_resolve_revision(p_request uuid, p_note text default null)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v public.content_revisions;
begin
  if not public.content_can_handle() then
    raise exception 'Only the content writer can do that.' using errcode = '42501';
  end if;
  if char_length(coalesce(p_note, '')) > 2000 then
    raise exception 'Please keep the note under 2,000 characters.' using errcode = '22023';
  end if;
  select * into v from public.content_revisions where request_id = p_request and status <> 'resolved' for update;
  if not found then
    raise exception 'There are no revisions to resolve.' using errcode = '42501';
  end if;
  update public.content_revisions set status = 'resolved', resolved_at = now(), resolved_by = auth.uid(),
    started_at = coalesce(started_at, now()), started_by = coalesce(started_by, auth.uid()),
    resolved_note = nullif(trim(coalesce(p_note, '')), '')
  where id = v.id;
  perform public.content_set_status(p_request, case v.stage when 'final' then 'for_review_final' else 'for_review_applied' end);
end;
$$;

-- Approve (any reviewer); the Main approver's approval moves it on.
create or replace function public.content_approve(p_request uuid, p_note text default null)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  r public.content_requests;
  kind text := public.content_reviewer_kind(p_request);
  stage text;
begin
  select * into r from public.content_requests where id = p_request for update;
  if not found or kind is null then
    raise exception 'Only the reviewers of this request can approve it.' using errcode = '42501';
  end if;
  if not public.content_is_review(r.status) then
    raise exception 'It can only be approved while it''s for review.' using errcode = '42501';
  end if;
  if char_length(coalesce(p_note, '')) > 2000 then
    raise exception 'Please keep the note under 2,000 characters.' using errcode = '22023';
  end if;
  stage := public.content_review_stage(r.status);
  insert into public.content_approvals (request_id, round, stage, approver_id, approver_name, approver_email, is_main, note)
  values (r.id, r.review_round, stage, auth.uid(), coalesce(public.content_my_name(), 'Reviewer'), public.my_email(),
          kind = 'main', nullif(trim(coalesce(p_note, '')), ''))
  on conflict (request_id, round, approver_email) do nothing;
  if kind = 'main' then
    perform public.content_set_status(r.id, case stage when 'final' then 'final_approved' else 'draft_approved' end);
    return case stage when 'final' then 'final_approved' else 'draft_approved' end;
  end if;
  return r.status;
end;
$$;

-- The Marketing Lead approves on the Main approver's behalf after the wait.
create or replace function public.content_lead_approve(p_request uuid, p_reason text)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  r public.content_requests;
  wait int;
  stage text;
begin
  if not public.is_marketing_lead() then
    raise exception 'Only the Marketing Lead can do that.' using errcode = '42501';
  end if;
  select * into r from public.content_requests where id = p_request for update;
  if not found or not public.content_is_review(r.status) then
    raise exception 'It can only be approved while it''s for review.' using errcode = '42501';
  end if;
  if char_length(trim(coalesce(p_reason, ''))) not between 1 and 2000 then
    raise exception 'Please give the reason.' using errcode = '22023';
  end if;
  select lead_bypass_days into wait from public.content_settings limit 1;
  if r.review_since is null or public.content_working_days_since(r.review_since) < coalesce(wait, 3) then
    raise exception 'This is available after % working days without an answer.', coalesce(wait, 3) using errcode = '42501';
  end if;
  stage := public.content_review_stage(r.status);
  insert into public.content_approvals (request_id, round, stage, approver_id, approver_name, approver_email, is_main, on_behalf, note)
  values (r.id, r.review_round, stage, auth.uid(), coalesce(public.content_my_name(), 'Marketing Lead'),
          coalesce(public.my_email(), ''), true, true, trim(p_reason))
  on conflict (request_id, round, approver_email) do update set is_main = true, on_behalf = true, note = excluded.note;
  perform public.content_set_status(r.id, case stage when 'final' then 'final_approved' else 'draft_approved' end);
  return case stage when 'final' then 'final_approved' else 'draft_approved' end;
end;
$$;

-- The writer moves on to the final output once a reviewer approved the draft.
create or replace function public.content_move_to_final(p_request uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  r public.content_requests;
begin
  if not public.content_can_handle() then
    raise exception 'Only the content writer can do that.' using errcode = '42501';
  end if;
  select * into r from public.content_requests where id = p_request for update;
  if not found or r.status not in ('for_review_draft', 'for_review_applied') then
    raise exception 'Only a draft under review can move on.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.content_approvals a where a.request_id = r.id and a.round = r.review_round) then
    raise exception 'At least one reviewer needs to approve the draft first.' using errcode = '42501';
  end if;
  perform set_config('app.content_flow', 'on', true);
  update public.content_requests set status = 'draft_approved', final_without_main = true where id = r.id;
  perform set_config('app.content_flow', '', true);
end;
$$;

revoke execute on function public.content_request_revision(uuid, text, boolean) from public, anon;
revoke execute on function public.content_update_revision_note(uuid, text) from public, anon;
revoke execute on function public.content_start_revision(uuid) from public, anon;
revoke execute on function public.content_resolve_revision(uuid, text) from public, anon;
revoke execute on function public.content_approve(uuid, text) from public, anon;
revoke execute on function public.content_lead_approve(uuid, text) from public, anon;
revoke execute on function public.content_move_to_final(uuid) from public, anon;
grant execute on function public.content_request_revision(uuid, text, boolean) to authenticated;
grant execute on function public.content_update_revision_note(uuid, text) to authenticated;
grant execute on function public.content_start_revision(uuid) to authenticated;
grant execute on function public.content_resolve_revision(uuid, text) to authenticated;
grant execute on function public.content_approve(uuid, text) to authenticated;
grant execute on function public.content_lead_approve(uuid, text) to authenticated;
grant execute on function public.content_move_to_final(uuid) to authenticated;
