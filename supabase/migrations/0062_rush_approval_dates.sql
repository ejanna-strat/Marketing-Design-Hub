-- Release 2 part B (owner, Dec 14):
-- 1. Marketing Leads (tag from 0061, given only by Super Admins) are on the
--    Marketing team: they see everything Admins see and, like Admins without
--    a Designer tag, don't change statuses or designers. They approve or
--    decline RUSH requests (decide_rush()).
-- 2. A RUSH request filed by a Business Unit other than Marketing waits for a
--    Marketing Lead (requests.rush_status = 'pending'); nobody can be assigned
--    or take it until then. Declining needs a reason the requester sees; the
--    request stops being RUSH and a Lead Designer proposes dates.
-- 3. Proposed dates (a declined RUSH, or dates that aren't feasible): Super
--    Admins / Lead Designers propose new deadlines (propose_dates()); the
--    requester accepts them (accept_proposed_dates()) or cancels. Work can't
--    start (In progress or later) until they accept.

create or replace function public.is_staff()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = auth.uid() and role in ('super_admin', 'admin', 'marketing_lead', 'lead_designer', 'designer')
  );
$$;

create or replace function public.is_marketing_lead()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.has_role('marketing_lead');
$$;
revoke execute on function public.is_marketing_lead() from public, anon;
grant execute on function public.is_marketing_lead() to authenticated;

-- No status or designer changes: Admins and Marketing Leads with no Designer,
-- Lead Designer or Super Admin role.
create or replace function public.is_admin_only()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select (public.is_admin() or public.has_role('marketing_lead'))
     and not public.is_manager()
     and not exists (select 1 from public.designers d where d.user_id = auth.uid() and d.active);
$$;

-- Same as 0031, plus: only Super Admins give or remove the Marketing Lead tag.
create or replace function public.save_team_member(
  p_email text,
  p_full_name text,
  p_roles public.app_role[],
  p_designer_name text,
  p_copy_lead_emails boolean,
  p_copy_requester_emails boolean
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  member_email text := lower(trim(coalesce(p_email, '')));
  member_name text := trim(coalesce(p_full_name, ''));
  designer_name text := nullif(trim(coalesce(p_designer_name, '')), '');
  old_roles public.app_role[];
  is_designer boolean;
  member_id uuid;
  account_name text;
begin
  if not public.can_manage_members() then
    raise exception 'Only Super Admins, Admins and Lead Designers can manage members.' using errcode = '42501';
  end if;
  if member_email !~ '^[^@\s]+@stratpoint\.com$' then
    raise exception 'Please enter a @stratpoint.com email address.';
  end if;
  if member_name = '' then
    raise exception 'Please enter the member''s name.';
  end if;
  if p_roles is null or cardinality(p_roles) = 0 then
    raise exception 'Please choose at least one tag.';
  end if;
  if 'requester' = any (p_roles) then
    raise exception 'Members are tagged Super Admin, Admin, Marketing Lead, Lead Designer or Designer.';
  end if;

  select roles into old_roles from public.team_members where email = member_email;

  -- Someone who has signed up keeps the name they chose (owner, Nov 6).
  select full_name into account_name from public.profiles where lower(email) = member_email;
  if nullif(trim(account_name), '') is not null then
    member_name := account_name;
  end if;

  -- Only Super Admins can change a Super Admin, or give or remove the tag.
  if not public.has_role('super_admin')
     and ('super_admin' = any (coalesce(old_roles, '{}')) or 'super_admin' = any (p_roles)) then
    raise exception 'Only Super Admins can give, remove or change the Super Admin tag.' using errcode = '42501';
  end if;
  -- A Super Admin can step down, but never the last one (owner, Oct 22).
  if 'super_admin' = any (coalesce(old_roles, '{}')) and not ('super_admin' = any (p_roles))
     and not exists (select 1 from public.team_members
                     where 'super_admin' = any (roles) and email <> member_email) then
    raise exception 'Someone else needs the Super Admin tag first, so the team always has one.';
  end if;
  -- Only Super Admins give or remove the Marketing Lead tag (owner, Dec 14).
  if not public.has_role('super_admin')
     and (('marketing_lead' = any (p_roles)) is distinct from ('marketing_lead' = any (coalesce(old_roles, '{}')))) then
    raise exception 'Only Super Admins can give or remove the Marketing Lead tag.' using errcode = '42501';
  end if;
  -- Super Admins and Admins give or take away the Admin tag.
  if not public.is_admin()
     and (('admin' = any (p_roles)) is distinct from ('admin' = any (coalesce(old_roles, '{}')))) then
    raise exception 'Only Super Admins and Admins can give or remove the Admin tag.' using errcode = '42501';
  end if;
  -- Admins can't remove their own Admin tag (so the team can't lock itself out).
  if member_email = (select lower(email) from public.profiles where id = auth.uid())
     and 'admin' = any (coalesce(old_roles, '{}')) and not ('admin' = any (p_roles)) then
    raise exception 'You can''t remove your own Admin tag. Ask another Admin.';
  end if;

  is_designer := p_roles && array['designer', 'lead_designer']::public.app_role[];
  if is_designer and designer_name is null then
    designer_name := split_part(member_name, ' ', 1);
  end if;

  -- Lead Designers already get the Lead Designer emails.
  insert into public.team_members (email, full_name, roles, designer_display_name, copy_lead_emails, copy_requester_emails)
  values (member_email, member_name, p_roles, case when is_designer then designer_name end,
          coalesce(p_copy_lead_emails, false) and not ('lead_designer' = any (p_roles)),
          coalesce(p_copy_requester_emails, false))
  on conflict (email) do update set
    full_name = excluded.full_name,
    roles = excluded.roles,
    designer_display_name = excluded.designer_display_name,
    copy_lead_emails = excluded.copy_lead_emails,
    copy_requester_emails = excluded.copy_requester_emails;

  -- Designers and Lead Designers appear in the Designer dropdown. Former
  -- designers are hidden, not deleted, so old requests keep their name.
  if is_designer then
    insert into public.designers (email, display_name, active)
    values (member_email, designer_name, true)
    on conflict (email) do update set display_name = excluded.display_name, active = true;
  else
    update public.designers set active = false where email = member_email;
  end if;

  select id into member_id from public.profiles where lower(email) = member_email;
  if member_id is not null then
    perform public.sync_user_roles(member_id);
  end if;
end;
$$;

-- RUSH approval and proposed dates ------------------------------------------

alter table public.requests
  add column rush_status text check (rush_status in ('pending', 'approved', 'declined')),
  add column rush_decided_by uuid references public.profiles (id) on delete set null,
  add column rush_decided_at timestamptz,
  add column rush_decline_reason text,
  add column proposed_first_draft_due date,
  add column proposed_date_needed date,
  add column proposed_by uuid references public.profiles (id) on delete set null,
  add column proposed_at timestamptz,
  add column proposed_note text;

-- Keeps the RUSH approval and proposed dates in line. Only the functions
-- below change these columns (under app.workflow).
create or replace function public.requests_rush_rules()
returns trigger
language plpgsql set search_path = ''
as $$
declare
  workflow boolean := coalesce(current_setting('app.workflow', true), '') = 'on';
  requester_edit boolean := coalesce(current_setting('app.requester_edit', true), '') = 'on';
  marketing boolean;
begin
  select coalesce(t.is_marketing, false) into marketing from public.teams t where t.id = new.team_id;
  marketing := coalesce(marketing, false);

  if tg_op = 'INSERT' then
    new.rush_status := case when new.is_rush and not marketing then 'pending' end;
    new.rush_decided_by := null;
    new.rush_decided_at := null;
    new.rush_decline_reason := null;
    new.proposed_first_draft_due := null;
    new.proposed_date_needed := null;
    new.proposed_by := null;
    new.proposed_at := null;
    new.proposed_note := null;
    return new;
  end if;

  if not workflow then
    new.rush_status := old.rush_status;
    new.rush_decided_by := old.rush_decided_by;
    new.rush_decided_at := old.rush_decided_at;
    new.rush_decline_reason := old.rush_decline_reason;
    new.proposed_first_draft_due := old.proposed_first_draft_due;
    new.proposed_date_needed := old.proposed_date_needed;
    new.proposed_by := old.proposed_by;
    new.proposed_at := old.proposed_at;
    new.proposed_note := old.proposed_note;
  end if;

  -- A requester's edit that makes the request RUSH asks for approval again.
  if requester_edit and new.is_rush and not marketing and coalesce(old.rush_status, '') <> 'approved' then
    new.rush_status := 'pending';
  end if;
  -- No longer RUSH, filed by Marketing, or closed: nothing left to approve.
  if new.rush_status = 'pending'
     and (not new.is_rush or marketing or new.status in ('completed', 'cancelled', 'rejected')) then
    new.rush_status := null;
  end if;
  -- A closed request drops its open date proposal.
  if new.status in ('completed', 'cancelled', 'rejected') then
    new.proposed_first_draft_due := null;
    new.proposed_date_needed := null;
    new.proposed_by := null;
    new.proposed_at := null;
    new.proposed_note := null;
  end if;

  -- Work starts only once the requester accepted the proposed dates.
  if new.status is distinct from old.status and new.proposed_date_needed is not null
     and new.status in ('in_progress', 'for_review', 'for_review_v2', 'for_review_v3', 'for_review_v4', 'for_revision', 'completed') then
    raise exception 'Waiting for the requester to accept the proposed dates. Work can start once they do.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger requests_rush_rules
  before insert or update on public.requests
  for each row execute function public.requests_rush_rules();

-- Nobody is assigned to (or takes) a RUSH request still waiting for a
-- Marketing Lead.
create or replace function public.request_designers_rush_wait()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if exists (select 1 from public.requests r where r.id = new.request_id and r.rush_status = 'pending') then
    raise exception 'This RUSH request is waiting for a Marketing Lead''s approval. Designers can be assigned once it''s approved.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger request_designers_rush_wait
  before insert on public.request_designers
  for each row execute function public.request_designers_rush_wait();

-- Marketing Leads approve or decline a RUSH request. Declining needs a reason
-- (the requester sees it); the request stops being RUSH.
create or replace function public.decide_rush(p_request_id uuid, p_approve boolean, p_reason text)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  r public.requests;
  reason text := nullif(trim(coalesce(p_reason, '')), '');
begin
  if not public.is_marketing_lead() then
    raise exception 'Only Marketing Leads approve RUSH requests.' using errcode = '42501';
  end if;
  select * into r from public.requests where id = p_request_id for update;
  if not found then raise exception 'Request not found.'; end if;
  if coalesce(r.rush_status, '') <> 'pending' then
    raise exception 'This request isn''t waiting for a RUSH approval anymore.';
  end if;
  if not coalesce(p_approve, false) and reason is null then
    raise exception 'Please add the reason for declining the RUSH request.';
  end if;
  if length(coalesce(reason, '')) > 1000 then raise exception 'Please keep the reason under 1,000 characters.'; end if;

  perform set_config('app.workflow', 'on', true);
  update public.requests set
    rush_status = case when p_approve then 'approved' else 'declined' end,
    rush_decided_by = auth.uid(),
    rush_decided_at = now(),
    rush_decline_reason = case when p_approve then null else reason end,
    is_rush = case when p_approve then true else false end
  where id = r.id;
  perform set_config('app.workflow', 'off', true);

  insert into public.activity_log (request_id, actor_id, action, note)
  values (r.id, auth.uid(), case when p_approve then 'rush_approved' else 'rush_declined' end, reason);
  return jsonb_build_object('id', r.id, 'request_code', r.request_code);
end;
$$;
revoke all on function public.decide_rush(uuid, boolean, text) from public, anon;
grant execute on function public.decide_rush(uuid, boolean, text) to authenticated;

-- Super Admins / Lead Designers propose new deadlines before work starts.
create or replace function public.propose_dates(p_request_id uuid, p_first date, p_final date, p_note text)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  r public.requests;
  today date := (now() at time zone 'Asia/Manila')::date;
  note text := nullif(trim(coalesce(p_note, '')), '');
begin
  if not public.is_manager() then
    raise exception 'Only Super Admins and Lead Designers propose new dates.' using errcode = '42501';
  end if;
  select * into r from public.requests where id = p_request_id for update;
  if not found then raise exception 'Request not found.'; end if;
  if r.status not in ('new_request', 'designer_assigned') then
    raise exception 'New dates can be proposed only before work starts.';
  end if;
  if r.rush_status = 'pending' then
    raise exception 'This RUSH request is still waiting for a Marketing Lead''s decision.';
  end if;
  if p_first is null or p_final is null then raise exception 'Please choose both dates.'; end if;
  if p_first < today or p_final < today then raise exception 'The dates can''t be in the past.'; end if;
  if p_first > p_final then
    raise exception 'The First Draft Deadline must be on or before the Final Delivery Deadline.';
  end if;
  if length(coalesce(note, '')) > 1000 then raise exception 'Please keep the note under 1,000 characters.'; end if;

  perform set_config('app.workflow', 'on', true);
  update public.requests set
    proposed_first_draft_due = p_first,
    proposed_date_needed = p_final,
    proposed_by = auth.uid(),
    proposed_at = now(),
    proposed_note = note
  where id = r.id;
  perform set_config('app.workflow', 'off', true);

  insert into public.activity_log (request_id, actor_id, action, from_value, to_value, note)
  values (r.id, auth.uid(), 'dates_proposed',
          coalesce(r.first_draft_due::text, '') || ' / ' || r.date_needed::text,
          p_first::text || ' / ' || p_final::text, note);
  return jsonb_build_object('id', r.id, 'request_code', r.request_code);
end;
$$;
revoke all on function public.propose_dates(uuid, date, date, text) from public, anon;
grant execute on function public.propose_dates(uuid, date, date, text) to authenticated;

-- The requester accepts the proposed dates: they become the deadlines.
-- (Not accepting = cancelling, through cancel_my_request().)
create or replace function public.accept_proposed_dates(p_request_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  r public.requests;
begin
  select * into r from public.requests where id = p_request_id and requester_id = auth.uid() for update;
  if not found then raise exception 'Request not found.' using errcode = '42501'; end if;
  if r.proposed_date_needed is null then raise exception 'There are no proposed dates to accept.'; end if;

  perform set_config('app.workflow', 'on', true);
  update public.requests set
    first_draft_due = r.proposed_first_draft_due,
    date_needed = r.proposed_date_needed,
    proposed_first_draft_due = null,
    proposed_date_needed = null,
    proposed_by = null,
    proposed_at = null,
    proposed_note = null
  where id = r.id;
  perform set_config('app.workflow', 'off', true);

  insert into public.activity_log (request_id, actor_id, action, to_value)
  values (r.id, auth.uid(), 'dates_accepted',
          r.proposed_first_draft_due::text || ' / ' || r.proposed_date_needed::text);
  return jsonb_build_object('id', r.id, 'request_code', r.request_code);
end;
$$;
revoke all on function public.accept_proposed_dates(uuid) from public, anon;
grant execute on function public.accept_proposed_dates(uuid) to authenticated;
