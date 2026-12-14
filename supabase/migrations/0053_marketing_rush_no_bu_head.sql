-- Owner, Dec 14: requests from the Marketing business unit are still tagged
-- RUSH when their deadlines are shorter than the tier turnaround, but they
-- don't need the BU Head's name and email. Otherwise the same as 0052.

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
