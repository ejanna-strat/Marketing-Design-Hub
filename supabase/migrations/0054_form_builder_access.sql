-- Request form settings in the app and per-person Access tick boxes
-- (owner, Dec 15, Release 1.5 of the Creative Brief).
--
-- 1. New response types: email and number (min/max), plus "Not applicable"
--    (allow_na): requesters tick it instead of typing N/A; saved as "N/A".
-- 2. setting_access: Super Admins tick who can edit the Request form, Tiers,
--    Requester FAQs and Announcements (Settings → Access). Super Admins always
--    can. Replaces announcement_posters. Starts as today's access.
-- 3. Safety rules in the database: answered questions can't be deleted (only
--    hidden) or change type or move to another type; renaming an Output Needed
--    option moves its tier; a new type gets a default tier (3).

alter type public.field_type add value if not exists 'email';
alter type public.field_type add value if not exists 'number';

alter table public.form_questions
  add column allow_na boolean not null default false,
  add column min_value numeric,
  add column max_value numeric,
  add constraint form_questions_min_max check (min_value is null or max_value is null or min_value <= max_value),
  add constraint form_questions_na_not_output check (not (allow_na and is_output_needed)),
  add constraint form_questions_label_length check (length(trim(label)) between 1 and 300),
  add constraint form_questions_help_length check (help_text is null or length(help_text) <= 1000);

alter table public.request_types
  add constraint request_types_name_length check (length(trim(name)) between 1 and 100);

-- "Not applicable" on for questions that don't apply to every request.
update public.form_questions set allow_na = true
where active and not is_output_needed and label in (
  'Call to action',
  'Mandatory brand or legal elements',
  'Mandatory graphics',
  'Design pegs / references',
  'What to avoid',
  'Other important information',
  'Fixed external date this request depends on',
  'Link to existing deck',
  'Mandatory video requirements',
  'Script and storyboard link',
  'Voiceover or audio track link',
  'Link to website content reference file',
  'Link to wireframes',
  'Link to existing content reference file',
  'Wireframe or layout reference link',
  'Publish / posting date',
  'Send / publish date',
  'Print specifications (if printed)'
);

-- Who can edit which settings ---------------------------------------------

create table public.setting_access (
  user_id uuid not null references public.profiles (id) on delete cascade,
  area text not null check (area in ('request_form', 'tiers', 'faqs', 'announcements')),
  added_by uuid references public.profiles (id) on delete set null,
  added_at timestamptz not null default now(),
  primary key (user_id, area)
);
alter table public.setting_access enable row level security;

-- Super Admins always; others when ticked and still on the team.
create or replace function public.has_setting_access(p_area text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.user_roles where user_id = auth.uid() and role = 'super_admin')
      or (exists (select 1 from public.setting_access where user_id = auth.uid() and area = p_area)
          and exists (select 1 from public.user_roles
                      where user_id = auth.uid() and role in ('admin', 'lead_designer', 'designer')));
$$;
revoke all on function public.has_setting_access(text) from public, anon;
grant execute on function public.has_setting_access(text) to authenticated;

create policy "setting_access: read" on public.setting_access for select to authenticated
  using (user_id = (select auth.uid()) or (select public.can_manage_members()) or (select public.is_super_admin()));
create policy "setting_access: super admin insert" on public.setting_access for insert to authenticated
  with check ((select public.is_super_admin()));
create policy "setting_access: super admin delete" on public.setting_access for delete to authenticated
  using ((select public.is_super_admin()));
grant select, insert, delete on public.setting_access to authenticated;

-- Today's access: Lead Designers edit the form, tiers and FAQs; Designers the
-- tiers; the ticked announcement posters keep posting.
insert into public.setting_access (user_id, area)
select distinct ur.user_id, a.area
from public.user_roles ur
cross join (values ('request_form'), ('tiers'), ('faqs')) as a (area)
where ur.role = 'lead_designer'
on conflict do nothing;

insert into public.setting_access (user_id, area)
select distinct user_id, 'tiers' from public.user_roles where role = 'designer'
on conflict do nothing;

insert into public.setting_access (user_id, area, added_by, added_at)
select user_id, 'announcements', added_by, added_at from public.announcement_posters
on conflict do nothing;

create or replace function public.can_post_announcements()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.has_setting_access('announcements');
$$;

create or replace function public.can_edit_tiers()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.has_setting_access('tiers');
$$;

drop table public.announcement_posters;

-- FAQs: the ticked people (was Super Admins and Lead Designers).
drop policy "faqs: manager delete" on public.faqs;
drop policy "faqs: manager insert" on public.faqs;
drop policy "faqs: manager update" on public.faqs;
drop policy "faqs: read" on public.faqs;
create policy "faqs: editor delete" on public.faqs for delete to authenticated
  using ((select public.has_setting_access('faqs')));
create policy "faqs: editor insert" on public.faqs for insert to authenticated
  with check ((select public.has_setting_access('faqs')));
create policy "faqs: editor update" on public.faqs for update to authenticated
  using ((select public.has_setting_access('faqs'))) with check ((select public.has_setting_access('faqs')));
create policy "faqs: read" on public.faqs for select to authenticated
  using (visible or (select public.has_setting_access('faqs')));

-- Request form and types: the ticked people (was Admins, with no screen).
drop policy "form_questions: admin delete" on public.form_questions;
drop policy "form_questions: admin insert" on public.form_questions;
drop policy "form_questions: admin update" on public.form_questions;
create policy "form_questions: editor delete" on public.form_questions for delete to authenticated
  using ((select public.has_setting_access('request_form')));
create policy "form_questions: editor insert" on public.form_questions for insert to authenticated
  with check ((select public.has_setting_access('request_form')));
create policy "form_questions: editor update" on public.form_questions for update to authenticated
  using ((select public.has_setting_access('request_form')))
  with check ((select public.has_setting_access('request_form')));

-- Types are hidden, never deleted (old requests keep theirs).
drop policy "request_types: admin delete" on public.request_types;
drop policy "request_types: admin insert" on public.request_types;
drop policy "request_types: admin update" on public.request_types;
create policy "request_types: editor insert" on public.request_types for insert to authenticated
  with check ((select public.has_setting_access('request_form')));
create policy "request_types: editor update" on public.request_types for update to authenticated
  using ((select public.has_setting_access('request_form')))
  with check ((select public.has_setting_access('request_form')));
revoke delete on public.request_types from authenticated;

-- Safety rules ------------------------------------------------------------

create or replace function public.form_questions_guard()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  answered boolean;
  kind text;
begin
  if tg_op = 'DELETE' then
    if exists (select 1 from public.request_answers where question_id = old.id) then
      raise exception 'This question already has answers, so it can only be hidden, not deleted.';
    end if;
    return old;
  end if;

  kind := new.field_type::text;
  new.label := trim(new.label);
  new.help_text := nullif(trim(coalesce(new.help_text, '')), '');

  if kind in ('single_select', 'multi_select') then
    new.options := coalesce((select jsonb_agg(o) from (
      select trim(e) as o from jsonb_array_elements_text(new.options) e where trim(e) <> ''
    ) s), '[]'::jsonb);
    if jsonb_array_length(new.options) = 0 then
      raise exception 'Please add at least one option to: %', new.label;
    end if;
    if (select count(distinct lower(e)) from jsonb_array_elements_text(new.options) e)
       <> jsonb_array_length(new.options) then
      raise exception 'Each option can only be listed once in: %', new.label;
    end if;
  else
    new.options := '[]'::jsonb;
    new.allow_other := false;
  end if;
  if kind <> 'number' then
    new.min_value := null;
    new.max_value := null;
  end if;
  -- The Output Needed star belongs to a type's own choice or text question.
  if new.request_type_id is null or kind not in ('single_select', 'short_text') then
    new.is_output_needed := false;
  end if;
  if new.is_output_needed then
    new.allow_na := false;
    new.required := true;
  end if;

  if tg_op = 'UPDATE' then
    answered := exists (select 1 from public.request_answers where question_id = old.id);
    if answered and new.field_type is distinct from old.field_type then
      raise exception 'This question already has answers, so its response type can''t change. Hide it and add a new question instead.';
    end if;
    if answered and new.request_type_id is distinct from old.request_type_id then
      raise exception 'This question already has answers, so it can''t move to another type of request.';
    end if;
  end if;
  return new;
end;
$$;

create trigger form_questions_guard
before insert or update or delete on public.form_questions
for each row execute function public.form_questions_guard();

-- Renaming an Output Needed option keeps its tier: options that changed in
-- place (same count, the old name gone and the new one new) move their row.
create or replace function public.form_questions_move_tiers()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  old_opts text[] := array(select jsonb_array_elements_text(old.options));
  new_opts text[] := array(select jsonb_array_elements_text(new.options));
  i int;
begin
  if not (old.is_output_needed and new.is_output_needed)
     or new.request_type_id is null
     or coalesce(array_length(old_opts, 1), 0) <> coalesce(array_length(new_opts, 1), 0) then
    return null;
  end if;
  for i in 1 .. coalesce(array_length(new_opts, 1), 0) loop
    if old_opts[i] <> new_opts[i] and not (old_opts[i] = any (new_opts)) and not (new_opts[i] = any (old_opts)) then
      update public.tier_mapping set option = new_opts[i], updated_at = now(), updated_by = auth.uid()
      where request_type_id = new.request_type_id and option = old_opts[i]
        and not exists (select 1 from public.tier_mapping
                        where request_type_id = new.request_type_id and option = new_opts[i]);
    end if;
  end loop;
  return null;
end;
$$;

create trigger form_questions_move_tiers
after update of options on public.form_questions
for each row when (old.options is distinct from new.options)
execute function public.form_questions_move_tiers();

-- A new type of request starts at Tier 3 until someone sets it in Tiers.
create or replace function public.request_types_default_tier()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.tier_mapping (request_type_id, option, tier, updated_by)
  values (new.id, '', 3, auth.uid())
  on conflict do nothing;
  return null;
end;
$$;

create trigger request_types_default_tier
after insert on public.request_types
for each row execute function public.request_types_default_tier();

revoke all on function public.form_questions_guard() from public, anon, authenticated;
revoke all on function public.form_questions_move_tiers() from public, anon, authenticated;
revoke all on function public.request_types_default_tier() from public, anon, authenticated;

-- Answer checks for the new types and "Not applicable" (copied from 0053).
create or replace function public.clean_request_payload(payload jsonb, req_type_id uuid, keep_date date default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  me public.profiles;
  req_team uuid;
  req_title text := trim(coalesce(payload ->> 'title', ''));
  req_name text := trim(coalesce(payload ->> 'requester_name', ''));
  req_date date;
  req_first date;
  approver_name text;
  approver_email text;
  is_deal boolean := coalesce((payload ->> 'is_deal')::boolean, false);
  deal_name text;
  deal_size bigint;
  staff boolean := coalesce((payload ->> 'staff_specs')::boolean, false);
  est_tier smallint;
  rush boolean := false;
  head_name text;
  head_email text;
  -- General Information for every type (owner, Oct 22).
  overview text := trim(coalesce(payload ->> 'project_overview', ''));
  answers jsonb := coalesce(payload -> 'answers', '{}'::jsonb);
  clean jsonb := '{}'::jsonb;
  output_needed text := 'Others';
  q public.form_questions;
  v jsonb;
  item text;
  num numeric;
  is_empty boolean;
  today date := (now() at time zone 'Asia/Manila')::date;
begin
  if uid is null then
    raise exception 'Please sign in first.' using errcode = '42501';
  end if;
  select * into me from public.profiles where id = uid;
  if not found then
    raise exception 'Your profile was not found. Please sign out and sign in again.';
  end if;

  if req_name = '' then raise exception 'Please enter your name.'; end if;
  if req_title = '' then raise exception 'Please enter a request title.'; end if;

  select id into req_team from public.teams
  where id = nullif(payload ->> 'team_id', '')::uuid and active;
  if req_team is null then raise exception 'Please choose your business unit.'; end if;

  req_date := nullif(payload ->> 'date_needed', '')::date;
  if req_date is null then raise exception 'Please choose the Final Delivery Deadline.'; end if;
  if req_date < today and req_date is distinct from keep_date then
    raise exception 'The Final Delivery Deadline cannot be in the past.';
  end if;

  req_first := nullif(payload ->> 'first_draft_due', '')::date;
  if req_first is null then
    if coalesce((payload ->> 'require_first_draft')::boolean, true) then
      raise exception 'Please choose the First Draft Deadline.';
    end if;
  else
    if req_first < today and req_first is distinct from nullif(payload ->> 'keep_first_draft', '')::date then
      raise exception 'The First Draft Deadline cannot be in the past.';
    end if;
    if req_first > req_date then
      raise exception 'The First Draft Deadline must be on or before the Final Delivery Deadline.';
    end if;
  end if;

  if payload ->> 'final_approver' = 'myself' then
    approver_name := req_name;
    approver_email := me.email;
  elsif payload ->> 'final_approver' = 'other' then
    approver_name := trim(coalesce(payload ->> 'approver_name', ''));
    approver_email := lower(trim(coalesce(payload ->> 'approver_email', '')));
    if approver_name = '' then raise exception 'Please enter the approver''s name.'; end if;
    if approver_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
      raise exception 'Please enter a valid approver email.';
    end if;
  else
    raise exception 'Please choose the final approver of the design.';
  end if;

  -- Required when filing or editing; staff spec edits of older requests
  -- (which may not have one) pass require_overview = false.
  if overview = '' and coalesce((payload ->> 'require_overview')::boolean, true) then
    raise exception 'Please answer: Project Overview and Background';
  end if;
  if length(overview) > 5000 then
    raise exception 'Please keep the Project Overview and Background under 5,000 characters.';
  end if;

  -- Deal (owner, Oct 20): name and whole-peso size required when ticked.
  if is_deal then
    deal_name := trim(coalesce(payload ->> 'deal_name', ''));
    if deal_name = '' then raise exception 'Please enter the deal name.'; end if;
    if coalesce(payload ->> 'deal_size', '') !~ '^\d{1,15}$' then
      raise exception 'Please enter the deal size in whole pesos.';
    end if;
    deal_size := (payload ->> 'deal_size')::bigint;
  end if;

  if jsonb_typeof(answers) <> 'object' then
    raise exception 'The answers could not be read. Please try again.';
  end if;
  if exists (
    select 1 from jsonb_object_keys(answers) as k
    where not exists (
      select 1 from public.form_questions fq
      where fq.id::text = k and fq.active and (fq.request_type_id = req_type_id or fq.request_type_id is null)
    )
  ) then
    raise exception 'Some answers do not match this type of request. Please reload the form.';
  end if;

  for q in
    select * from public.form_questions
    where (request_type_id = req_type_id or request_type_id is null) and active
    order by request_type_id is null, sort_order
  loop
    v := answers -> q.id::text;
    is_empty := v is null
      or jsonb_typeof(v) = 'null'
      or (jsonb_typeof(v) = 'string' and trim(v #>> '{}') = '')
      or (jsonb_typeof(v) = 'array' and jsonb_array_length(v) = 0);

    if is_empty then
      if q.required and not staff then raise exception 'Please answer: %', q.label; end if;
      continue;
    end if;

    -- "Not applicable" ticked (owner, Dec 15): saved as "N/A".
    if q.allow_na and jsonb_typeof(v) = 'string' and trim(v #>> '{}') = 'N/A' then
      clean := clean || jsonb_build_object(q.id::text, to_jsonb('N/A'::text));
      continue;
    end if;

    -- Staff spec edits skip the option and min/max checks, so older answers
    -- (renamed options, changed limits) can still be saved.
    if q.field_type = 'multi_select' then
      if jsonb_typeof(v) <> 'array' then raise exception 'Please check your answer to: %', q.label; end if;
      for item in select jsonb_array_elements_text(v) loop
        if not staff and not (q.options ? item or (q.allow_other and item ~ '^Other: \S')) then
          raise exception 'Please check your answer to: %', q.label;
        end if;
      end loop;
    else
      if jsonb_typeof(v) <> 'string' then raise exception 'Please check your answer to: %', q.label; end if;
      v := to_jsonb(trim(v #>> '{}'));
      if q.field_type = 'single_select' then
        if not staff and not (q.options ? (v #>> '{}') or (q.allow_other and (v #>> '{}') ~ '^Other: \S')) then
          raise exception 'Please check your answer to: %', q.label;
        end if;
      elsif q.field_type::text = 'email' then
        if (v #>> '{}') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
          raise exception 'Please enter a valid email address for: %', q.label;
        end if;
      elsif q.field_type::text = 'number' then
        if (v #>> '{}') !~ '^-?\d{1,12}(\.\d{1,4})?$' then
          raise exception 'Please enter a number for: %', q.label;
        end if;
        num := (v #>> '{}')::numeric;
        if not staff and q.min_value is not null and num < q.min_value then
          raise exception 'Please enter % or more for: %', q.min_value, q.label;
        end if;
        if not staff and q.max_value is not null and num > q.max_value then
          raise exception 'Please enter % or less for: %', q.max_value, q.label;
        end if;
      elsif q.field_type = 'date' then
        if (v #>> '{}') !~ '^\d{4}-\d{2}-\d{2}$' then
          raise exception 'Please choose a date for: %', q.label;
        end if;
        perform (v #>> '{}')::date;
      end if;
    end if;

    if q.is_output_needed then
      output_needed := case jsonb_typeof(v)
        when 'array' then (select string_agg(x, ', ') from jsonb_array_elements_text(v) as x)
        else v #>> '{}'
      end;
    end if;

    clean := clean || jsonb_build_object(q.id::text, v);
  end loop;

  -- The tier from the Output Needed answer; RUSH when a deadline is sooner
  -- than its turnaround (owner, Dec 14). The BU Head is recorded only.
  est_tier := public.estimate_tier(req_type_id, output_needed);
  if not staff then
    rush := public.is_rush_for(est_tier, req_first, req_date);
    -- Marketing's own requests are still RUSH, but need no BU Head (owner, Dec 14).
    if rush and not exists (select 1 from public.teams where id = req_team and is_marketing) then
      head_name := trim(coalesce(payload ->> 'bu_head_name', ''));
      head_email := lower(trim(coalesce(payload ->> 'bu_head_email', '')));
      if head_name = '' then raise exception 'Please enter the BU Head''s name (rush request).'; end if;
      if head_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
        raise exception 'Please enter a valid BU Head email (rush request).';
      end if;
    end if;
  end if;

  return jsonb_build_object(
    'requester_name', req_name,
    'title', req_title,
    'team_id', req_team,
    'date_needed', req_date,
    'first_draft_due', req_first,
    'approver_name', approver_name,
    'approver_email', approver_email,
    'output_needed', output_needed,
    'is_deal', is_deal,
    'deal_name', deal_name,
    'deal_size', deal_size,
    'project_overview', nullif(overview, ''),
    'tier', est_tier,
    'is_rush', rush,
    'bu_head_name', head_name,
    'bu_head_email', head_email,
    'answers', clean
  );
end;
$$;

-- Email answers are personal: cleared after 5 years like text (copied from 0052).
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
