-- Owner, Dec 14: the request form follows the Brand & Creatives Creative Brief
-- (Release 1 of 3).
-- 1. General questions every type answers, stored in form_questions with no
--    type and a `section`: overview (Objective, How will you know it worked?,
--    Where will it be used?), audience (Audience and Message), timeline (Fixed
--    external date) and common (Common Creative Inputs). The per-type copies of
--    Target Audience, Copy, Mandatory graphics, Design pegs and Other important
--    information are retired (old requests keep their answers).
-- 2. New per-type questions and option changes from the brief; HubSpot
--    landing page removed (no longer used).
-- 3. Tiers (5, from the brief) and the tier mapping (Output Needed option →
--    tier), edited in Hub settings → Tiers by Designers, Lead Designers and
--    Super Admins. The form estimates the tier; a request whose deadlines are
--    shorter than the tier's turnaround is RUSH and needs the BU Head's name
--    and email (recorded only).
-- 4. The requester's acknowledgement before submitting (acknowledged_at).
-- 5. "Final Deadline" is now "Final Delivery Deadline" in messages.
-- Every new question is required; requesters write N/A when it doesn't apply.

-- ── Questions ───────────────────────────────────────────────────────────────

alter table public.form_questions
  add column section text check (section in ('overview', 'audience', 'timeline', 'common')),
  add constraint form_questions_section_general check ((request_type_id is null) = (section is not null));

insert into public.form_questions (request_type_id, section, label, help_text, field_type, required, sort_order) values
  (null, 'overview', 'Objective', 'What do you want to achieve with this design?', 'long_text', true, 101),
  (null, 'overview', 'How will you know it worked?', 'e.g. registrations, leads, engagement, internal turnout', 'long_text', true, 102),
  (null, 'overview', 'Where will the final design be used or published?', null, 'short_text', true, 103),
  (null, 'audience', 'Target audience', 'Who is this for?', 'short_text', true, 201),
  (null, 'audience', 'Key message', 'The one thing the audience should take away.', 'long_text', true, 202),
  (null, 'audience', 'Desired tone and feel', 'e.g. professional, festive, bold, friendly', 'short_text', true, 203),
  (null, 'audience', 'Call to action', 'What should the audience do next?', 'short_text', true, 204),
  (null, 'audience', 'Mandatory brand or legal elements',
   'Logos, disclaimers, partner marks, tagline. All designs follow the Stratpoint brand guidelines; off-brand elements will be removed.',
   'long_text', true, 205),
  (null, 'timeline', 'Fixed external date this request depends on',
   'e.g. event date, campaign launch, print deadline or client meeting. If none, put N/A.', 'short_text', true, 301),
  (null, 'common', 'Copy / content',
   'Place the final text here or link to the document or slides file. Copy must be final and approved.', 'long_text', true, 401),
  (null, 'common', 'Mandatory graphics',
   'Any required element (e.g. logos). Provide file links. If irrelevant, put N/A.', 'long_text', true, 402),
  (null, 'common', 'Design pegs / references',
   'Suggest a specific design or link to existing assets. If not applicable, put N/A.', 'long_text', true, 403),
  (null, 'common', 'What to avoid', 'Looks, colors or styles you do not want. If none, put N/A.', 'long_text', true, 404),
  (null, 'common', 'Other important information', 'If irrelevant, put N/A.', 'long_text', true, 405);

-- Now asked once for every type.
update public.form_questions set active = false
where request_type_id is not null
  and label in ('Target Audience', 'Copy', 'Copy/Content', 'Mandatory graphics', 'Design pegs/graphics',
                'Other important information');

-- A new per-type question, placed by type name.
create temporary table new_questions (
  type_name text, label text, help_text text, field_type public.field_type, options jsonb,
  is_output_needed boolean, sort_order int
) on commit drop;
insert into new_questions values
  ('Presentation Deck', 'Number of slides', null, 'short_text', '[]', false, 4),
  ('Presentation Deck', 'Is the script / messaging complete and signed off?', null, 'single_select', '["Yes","No"]', false, 5),
  ('Presentation Deck', 'Chart data provided', 'If any charts are needed.', 'single_select', '["Yes","N/A"]', false, 6),
  ('Social Media Materials (static)', 'Number of pieces and sizes', 'e.g. 3 tiles, 1080 × 1080 px', 'short_text', '[]', false, 4),
  ('Social Media Materials (static)', 'Publish / posting date', 'If not yet set, put N/A.', 'short_text', '[]', false, 5),
  ('Social Media Materials (dynamic)', 'Script and storyboard link',
   'Storyboard sign-off is mandatory before animation rendering.', 'short_text', '[]', false, 6),
  ('Social Media Materials (dynamic)', 'Voiceover or audio track link', 'If irrelevant, put N/A.', 'short_text', '[]', false, 7),
  ('External Event Collaterals', 'Event name and date', null, 'short_text', '[]', false, 0),
  ('External Event Collaterals', 'Vendor mechanical specs / print template attached', 'Required for physical items.',
   'single_select', '["Yes","N/A"]', false, 10),
  ('Stratpoint Website Assets / Development', 'Target page URL or placement', null, 'short_text', '[]', false, 5),
  ('Newsletters / Emails', 'Final email subject and body copy provided', null, 'single_select', '["Yes","N/A"]', false, 6),
  ('Newsletters / Emails', 'Wireframe or layout reference link', 'If irrelevant, put N/A.', 'short_text', '[]', false, 7),
  ('Newsletters / Emails', 'Send / publish date', 'If not yet set, put N/A.', 'short_text', '[]', false, 8),
  ('Internal Company / Holiday Event Material', 'Event name and date', null, 'short_text', '[]', false, 3),
  ('Marketing Print and Digital Publications', 'Page count or length', null, 'short_text', '[]', false, 6),
  ('Marketing Print and Digital Publications', 'Print specifications (if printed)',
   'Size, paper, finish, quantity. If not printed, put N/A.', 'long_text', '[]', false, 7),
  ('New Merchandise Design', 'Quantity and supplier / vendor', null, 'short_text', '[]', false, 6),
  ('New Merchandise Design', 'Vendor mechanical specs attached', 'Missing vendor mechanical specs will pause the request.',
   'single_select', '["Yes","No"]', false, 7),
  ('Others / Stratpoint Initiatives', 'What is the material?', null, 'short_text', '[]', true, 0);

insert into public.form_questions (request_type_id, label, help_text, field_type, options, required, is_output_needed, sort_order)
select rt.id, n.label, n.help_text, n.field_type, n.options, true, n.is_output_needed, n.sort_order
from new_questions n join public.request_types rt on rt.name = n.type_name;

-- Brief order for existing questions that move.
update public.form_questions fq set sort_order = 4
from public.request_types rt
where rt.id = fq.request_type_id and rt.name = 'Internal Company / Holiday Event Material' and fq.label = 'Theme';

-- Option and label wording from the brief. Old answers keep their text.
update public.form_questions fq set options =
  '["Landing page header","Icons","Images","Blog header","Wireframe","WordPress blog page development","WordPress landing page development"]'
from public.request_types rt
where rt.id = fq.request_type_id and rt.name = 'Stratpoint Website Assets / Development' and fq.is_output_needed;

update public.form_questions fq set options =
  '["Email layout","Marketing Hub page","LinkedIn newsletter article","Timesheet pop-ups","Wookie push notification","Wookie in-app notification","Email PDF","Email header"]'
from public.request_types rt
where rt.id = fq.request_type_id and rt.name = 'Newsletters / Emails' and fq.is_output_needed;

-- HubSpot landing page removed (owner, Dec 14: HubSpot is no longer used).
update public.form_questions fq set options = '["One-pager (print / PDF)","Brochure","Case study PDF","E-book / Whitepaper"]'
from public.request_types rt
where rt.id = fq.request_type_id and rt.name = 'Marketing Print and Digital Publications' and fq.is_output_needed;

update public.form_questions fq set label = 'Type of merchandise'
from public.request_types rt
where rt.id = fq.request_type_id and rt.name = 'New Merchandise Design' and fq.is_output_needed;

-- ── Tiers ───────────────────────────────────────────────────────────────────

-- Designers, Lead Designers and Super Admins edit tiers and the mapping.
create or replace function public.can_edit_tiers()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = auth.uid() and role in ('super_admin', 'lead_designer', 'designer')
  );
$$;

create table public.tiers (
  id smallint primary key check (id between 1 and 5),
  name text not null check (length(trim(name)) between 1 and 80),
  deliverables text not null default '' check (length(deliverables) <= 500),
  first_draft_days smallint not null check (first_draft_days between 1 and 60),
  final_days smallint not null check (final_days between 1 and 60),
  -- Revision rounds after the 1st draft; V4 is the last review status.
  revision_rounds smallint not null check (revision_rounds between 0 and 3),
  wip_points smallint not null check (wip_points between 1 and 10),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,
  check (first_draft_days <= final_days)
);

insert into public.tiers (id, name, deliverables, first_draft_days, final_days, revision_rounds, wip_points) values
  (1, 'Rapid Production',
   'Static social posts, single banners, physical event posters, virtual booth cards, basic deck cleanup, photo touch-ups, copy edits',
   2, 3, 2, 1),
  (2, 'Standard Campaign', 'Multi-tile carousels, newsletters / emails, landing page headers, event backgrounds', 3, 5, 2, 1),
  (3, 'Complex Collaterals',
   'Event visual identity, internal company materials, booth setups, pull-up banners, acrylic stands, virtual booths, brochures, case study PDFs, website-related requests, new merchandise',
   4, 6, 2, 1),
  (4, 'Enterprise Decks and Multi-Page Documents',
   'Major deck revamps (15 to 30+ slides), deck templates, e-books, whitepapers', 5, 8, 3, 2),
  (5, 'Dynamic, Motion and Other Initiatives',
   'Corporate videos, event videos, animated reels, motion product sliders, internal marketing tasks', 6, 10, 3, 2);

-- One row per Output Needed option; option '' = the type's default (an
-- "Other: …" answer, or anything not listed).
create table public.tier_mapping (
  request_type_id uuid not null references public.request_types (id) on delete cascade,
  option text not null default '',
  tier smallint not null references public.tiers (id),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,
  primary key (request_type_id, option)
);

-- Owner, Dec 14: pre-filled from Claude's draft; the team corrects it in
-- Hub settings → Tiers.
insert into public.tier_mapping (request_type_id, option, tier)
select rt.id, m.option, m.tier
from (values
  ('Presentation Deck', 'Deck Template - no content, design only', 4),
  ('Presentation Deck', 'Deck Enhancement - already has content, need help to enhance the look', 1),
  ('Presentation Deck', '', 4),
  ('Social Media Materials (static)', 'Single artwork', 1),
  ('Social Media Materials (static)', 'Rectangle artwork (e.g. text-heavy infographic)', 1),
  ('Social Media Materials (static)', 'Multi-image tiles', 2),
  ('Social Media Materials (static)', 'Story post', 1),
  ('Social Media Materials (static)', '', 1),
  ('Social Media Materials (dynamic)', 'GIF artwork', 5),
  ('Social Media Materials (dynamic)', 'Video with static images', 5),
  ('Social Media Materials (dynamic)', 'Video with stock videos', 5),
  ('Social Media Materials (dynamic)', 'Full video production VI (for new video projects)', 5),
  ('Social Media Materials (dynamic)', 'First cut of full video production (for Brand team)', 5),
  ('Social Media Materials (dynamic)', 'Final cut of full video production', 5),
  ('Social Media Materials (dynamic)', 'Video assets/supers', 5),
  ('Social Media Materials (dynamic)', 'Reel/dynamic story', 5),
  ('Social Media Materials (dynamic)', 'Minor video update/cutting', 1),
  ('Social Media Materials (dynamic)', '', 5),
  ('External Event Collaterals', 'Event video', 5),
  ('External Event Collaterals', 'Booth backdrop (physical)', 3),
  ('External Event Collaterals', 'Pull-up banner (physical)', 3),
  ('External Event Collaterals', 'Acrylic stand (physical)', 3),
  ('External Event Collaterals', 'Google form header', 1),
  ('External Event Collaterals', 'Virtual booth', 3),
  ('External Event Collaterals', 'Social media post', 1),
  ('External Event Collaterals', 'Presentation deck template', 4),
  ('External Event Collaterals', '', 3),
  ('Stratpoint Website Assets / Development', 'Landing page header', 2),
  ('Stratpoint Website Assets / Development', 'Icons', 3),
  ('Stratpoint Website Assets / Development', 'Images', 3),
  ('Stratpoint Website Assets / Development', 'Blog header', 2),
  ('Stratpoint Website Assets / Development', 'Wireframe', 3),
  ('Stratpoint Website Assets / Development', 'WordPress blog page development', 3),
  ('Stratpoint Website Assets / Development', 'WordPress landing page development', 3),
  ('Stratpoint Website Assets / Development', '', 3),
  ('Newsletters / Emails', 'Email layout', 2),
  ('Newsletters / Emails', 'Marketing Hub page', 2),
  ('Newsletters / Emails', 'LinkedIn newsletter article', 2),
  ('Newsletters / Emails', 'Timesheet pop-ups', 1),
  ('Newsletters / Emails', 'Wookie push notification', 1),
  ('Newsletters / Emails', 'Wookie in-app notification', 1),
  ('Newsletters / Emails', 'Email PDF', 2),
  ('Newsletters / Emails', 'Email header', 1),
  ('Newsletters / Emails', '', 2),
  ('Internal Company / Holiday Event Material', 'Full visual identity', 3),
  ('Internal Company / Holiday Event Material', 'Event announcement card', 1),
  ('Internal Company / Holiday Event Material', 'Event slides', 3),
  ('Internal Company / Holiday Event Material', 'Event background', 2),
  ('Internal Company / Holiday Event Material', '', 3),
  ('Marketing Print and Digital Publications', 'One-pager (print / PDF)', 3),
  ('Marketing Print and Digital Publications', 'Brochure', 3),
  ('Marketing Print and Digital Publications', 'Case study PDF', 3),
  ('Marketing Print and Digital Publications', 'E-book / Whitepaper', 4),
  ('Marketing Print and Digital Publications', '', 3),
  ('New Merchandise Design', 'Shirt', 3),
  ('New Merchandise Design', 'Stickers', 3),
  ('New Merchandise Design', 'Totebag', 3),
  ('New Merchandise Design', 'Cap', 3),
  ('New Merchandise Design', 'ID lace', 3),
  ('New Merchandise Design', 'Notebook', 3),
  ('New Merchandise Design', 'Ballpen', 3),
  ('New Merchandise Design', '', 3),
  ('Others / Stratpoint Initiatives', '', 5)
) as m (type_name, option, tier)
join public.request_types rt on rt.name = m.type_name;

alter table public.tiers enable row level security;
alter table public.tier_mapping enable row level security;

-- Everyone signed in reads them (the form estimates the tier).
create policy "tiers: read" on public.tiers for select to authenticated using (true);
create policy "tiers: edit" on public.tiers for update to authenticated
  using ((select public.can_edit_tiers())) with check ((select public.can_edit_tiers()));
create policy "tier mapping: read" on public.tier_mapping for select to authenticated using (true);
create policy "tier mapping: add" on public.tier_mapping for insert to authenticated
  with check ((select public.can_edit_tiers()));
create policy "tier mapping: edit" on public.tier_mapping for update to authenticated
  using ((select public.can_edit_tiers())) with check ((select public.can_edit_tiers()));

grant select, update on public.tiers to authenticated;
grant select, insert, update on public.tier_mapping to authenticated;

-- The tier an Output Needed answer maps to (the type's default otherwise).
create or replace function public.estimate_tier(p_type uuid, p_output text)
returns smallint
language sql stable set search_path = ''
as $$
  select coalesce(
    (select tier from public.tier_mapping where request_type_id = p_type and option = p_output and option <> ''),
    (select tier from public.tier_mapping where request_type_id = p_type and option = '')
  );
$$;

-- Working days (Mon–Fri, Manila) after today up to and including the date.
create or replace function public.working_days_until(p_date date)
returns int
language sql stable set search_path = ''
as $$
  select count(*)::int
  from generate_series((now() at time zone 'Asia/Manila')::date + 1, p_date, interval '1 day') as d
  where extract(isodow from d) < 6;
$$;

-- RUSH: either deadline is sooner than the tier's turnaround.
create or replace function public.is_rush_for(p_tier smallint, p_first date, p_final date)
returns boolean
language sql stable set search_path = ''
as $$
  select coalesce((
    select (p_first is not null and public.working_days_until(p_first) < t.first_draft_days)
        or public.working_days_until(p_final) < t.final_days
    from public.tiers t where t.id = p_tier
  ), false);
$$;

-- ── Requests ────────────────────────────────────────────────────────────────

alter table public.requests
  add column tier smallint references public.tiers (id),
  add column is_rush boolean not null default false,
  add column bu_head_name text check (length(bu_head_name) <= 200),
  add column bu_head_email text check (length(bu_head_email) <= 200),
  add column acknowledged_at timestamptz;

-- The form's checks, now with the general questions, the tier estimate and
-- RUSH. Staff spec edits pass staff_specs = true: answers aren't required (old
-- requests don't have the new questions) and RUSH isn't re-checked.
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

    if q.field_type = 'multi_select' then
      if jsonb_typeof(v) <> 'array' then raise exception 'Please check your answer to: %', q.label; end if;
      for item in select jsonb_array_elements_text(v) loop
        if not (q.options ? item or (q.allow_other and item ~ '^Other: \S')) then
          raise exception 'Please check your answer to: %', q.label;
        end if;
      end loop;
    else
      if jsonb_typeof(v) <> 'string' then raise exception 'Please check your answer to: %', q.label; end if;
      v := to_jsonb(trim(v #>> '{}'));
      if q.field_type = 'single_select'
         and not (q.options ? (v #>> '{}') or (q.allow_other and (v #>> '{}') ~ '^Other: \S')) then
        raise exception 'Please check your answer to: %', q.label;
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
    if rush then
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

create or replace function public.submit_request(payload jsonb)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  req_type public.request_types;
  c jsonb;
  new_id uuid;
  new_code text;
begin
  if uid is null then
    raise exception 'Please sign in first.' using errcode = '42501';
  end if;
  select * into req_type from public.request_types
  where id = nullif(payload ->> 'request_type_id', '')::uuid and active;
  if not found then raise exception 'Please choose a type of design request.'; end if;
  if not coalesce((payload ->> 'acknowledged')::boolean, false) then
    raise exception 'Please read and tick the Requester Acknowledgement before submitting.';
  end if;

  -- New requests always need the First Draft Deadline and every answer.
  c := public.clean_request_payload(
    payload - 'require_first_draft' - 'keep_first_draft' - 'staff_specs' - 'require_overview', req_type.id);

  insert into public.requests (
    title, requester_id, requester_name, requester_email, team_id, request_type_id,
    output_needed, date_needed, first_draft_due, final_approver_name, final_approver_email,
    is_deal, deal_name, deal_size, project_overview,
    tier, is_rush, bu_head_name, bu_head_email, acknowledged_at
  ) values (
    c ->> 'title', uid, c ->> 'requester_name', (select email from public.profiles where id = uid),
    (c ->> 'team_id')::uuid, req_type.id, c ->> 'output_needed', (c ->> 'date_needed')::date,
    (c ->> 'first_draft_due')::date,
    c ->> 'approver_name', c ->> 'approver_email',
    (c ->> 'is_deal')::boolean, c ->> 'deal_name', (c ->> 'deal_size')::bigint, c ->> 'project_overview',
    (c ->> 'tier')::smallint, (c ->> 'is_rush')::boolean, c ->> 'bu_head_name', c ->> 'bu_head_email', now()
  )
  returning id, request_code into new_id, new_code;

  insert into public.request_answers (request_id, question_id, question_label_snapshot, value)
  select new_id, fq.id, fq.label, a.value
  from jsonb_each(c -> 'answers') as a
  join public.form_questions fq on fq.id::text = a.key;

  insert into public.activity_log (request_id, actor_id, action, to_value)
  values (new_id, uid, 'created', 'new_request');

  update public.profiles set team_id = (c ->> 'team_id')::uuid where id = uid;

  return jsonb_build_object('id', new_id, 'request_code', new_code);
end;
$$;

create or replace function public.update_request(p_request_id uuid, payload jsonb)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  r public.requests;
  c jsonb;
begin
  if uid is null then
    raise exception 'Please sign in first.' using errcode = '42501';
  end if;
  select * into r from public.requests where id = p_request_id for update;
  if not found or r.requester_id <> uid then
    raise exception 'Request not found.';
  end if;
  if r.status <> 'new_request' or r.assigned_designer_id is not null then
    raise exception 'This request has already been accepted, so it can no longer be edited. Please contact the Design team for changes.';
  end if;

  c := public.clean_request_payload(
    (payload - 'require_first_draft' - 'staff_specs' - 'require_overview')
      || jsonb_build_object('keep_first_draft', r.first_draft_due),
    r.request_type_id,
    r.date_needed
  );

  perform set_config('app.requester_edit', 'on', true);
  update public.requests set
    requester_name = c ->> 'requester_name',
    title = c ->> 'title',
    team_id = (c ->> 'team_id')::uuid,
    date_needed = (c ->> 'date_needed')::date,
    first_draft_due = (c ->> 'first_draft_due')::date,
    final_approver_name = c ->> 'approver_name',
    final_approver_email = c ->> 'approver_email',
    output_needed = c ->> 'output_needed',
    is_deal = (c ->> 'is_deal')::boolean,
    deal_name = c ->> 'deal_name',
    deal_size = (c ->> 'deal_size')::bigint,
    project_overview = c ->> 'project_overview',
    tier = (c ->> 'tier')::smallint,
    is_rush = (c ->> 'is_rush')::boolean,
    bu_head_name = c ->> 'bu_head_name',
    bu_head_email = c ->> 'bu_head_email'
  where id = r.id;
  perform set_config('app.requester_edit', 'off', true);

  delete from public.request_answers where request_answers.request_id = r.id;
  insert into public.request_answers (request_id, question_id, question_label_snapshot, value)
  select r.id, fq.id, fq.label, a.value
  from jsonb_each(c -> 'answers') as a
  join public.form_questions fq on fq.id::text = a.key;

  insert into public.activity_log (request_id, actor_id, action, note)
  values (r.id, uid, 'edited', 'Updated the request details');

  update public.profiles set team_id = (c ->> 'team_id')::uuid where id = uid;

  return jsonb_build_object('id', r.id, 'request_code', r.request_code);
end;
$$;

-- Staff spec edits: only the answers to today's questions are replaced, so
-- older requests keep their answers to retired questions (e.g. Copy).
create or replace function public.update_request_specs(p_request_id uuid, p_answers jsonb)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  r public.requests;
  c jsonb;
begin
  if not public.is_staff() then
    raise exception 'Only the Marketing team can change specifications.' using errcode = '42501';
  end if;
  select * into r from public.requests where id = p_request_id for update;
  if not found then raise exception 'Request not found.'; end if;

  c := public.clean_request_payload(
    jsonb_build_object(
      'requester_name', r.requester_name, 'title', r.title, 'team_id', r.team_id,
      'date_needed', r.date_needed::text, 'final_approver', 'other',
      'approver_name', r.final_approver_name, 'approver_email', r.final_approver_email,
      'is_deal', r.is_deal, 'deal_name', r.deal_name, 'deal_size', r.deal_size::text,
      'project_overview', r.project_overview, 'require_overview', false,
      'first_draft_due', r.first_draft_due::text, 'keep_first_draft', r.first_draft_due::text,
      'require_first_draft', false, 'staff_specs', true,
      'answers', coalesce(p_answers, '{}'::jsonb)
    ),
    r.request_type_id,
    r.date_needed
  );

  update public.requests set output_needed = c ->> 'output_needed' where id = r.id;

  delete from public.request_answers ra
  using public.form_questions fq
  where ra.request_id = r.id and fq.id = ra.question_id and fq.active
    and (fq.request_type_id = r.request_type_id or fq.request_type_id is null);
  insert into public.request_answers (request_id, question_id, question_label_snapshot, value)
  select r.id, fq.id, fq.label, a.value
  from jsonb_each(c -> 'answers') as a
  join public.form_questions fq on fq.id::text = a.key;

  insert into public.activity_log (request_id, actor_id, action, note)
  values (r.id, auth.uid(), 'specs', 'Updated the request specifications');

  return jsonb_build_object('id', r.id, 'request_code', r.request_code);
end;
$$;

-- Same as 0050 with the new deadline name in the message.
create or replace function public.requests_review_rounds()
returns trigger
language plpgsql set search_path = ''
as $$
declare
  stage int;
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
    stage := case new.status::text
      when 'for_review' then 1 when 'for_review_v2' then 2 when 'for_review_v3' then 3 end;
    if stage is not null then
      if stage > old.review_round + 1 then
        raise exception '%', case stage
          when 2 then 'Please send the 1st draft for review first.'
          else 'Please send V2 for review first.' end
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
    elsif old.review_round >= 3 and new.status in ('in_progress', 'for_revision') and not workflow then
      raise exception 'V3 is the last review round. From here the request can only be Completed, put On hold or cancelled.'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

-- The 5-year privacy clean-up also clears the BU Head (same as 0024 otherwise).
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
      when q.field_type in ('short_text', 'long_text') then to_jsonb(removed)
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

-- Helpers are for signed-in use only.
revoke all on function public.can_edit_tiers() from public, anon;
revoke all on function public.estimate_tier(uuid, text) from public, anon;
revoke all on function public.working_days_until(date) from public, anon;
revoke all on function public.is_rush_for(smallint, date, date) from public, anon;
grant execute on function public.can_edit_tiers() to authenticated;
grant execute on function public.estimate_tier(uuid, text) to authenticated;
grant execute on function public.working_days_until(date) to authenticated;
grant execute on function public.is_rush_for(smallint, date, date) to authenticated;
