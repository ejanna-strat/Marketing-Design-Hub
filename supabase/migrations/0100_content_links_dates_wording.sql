-- Content Hub round, Dec 29 (owner):
-- * Up to 3 editable file links and 3 final output links, each with an
--   optional name (needed once there are 2 or more), like Creative Hub.
--   editable_link / final_link stay as the first link for older code.
-- * Date Needed (needed_by) is the one deadline: Due date is no longer used
--   (its value moves into needed_by). Marketing can propose a later date on a
--   New or Accepted request; the requester accepts it (needed_by becomes that
--   date) or cancels. Nothing moves to In progress while a proposal is open.
-- * dates_settled_at, like Creative Hub: the first time the request is
--   accepted with no proposal open, or when the requester accepts a proposed
--   date on accepted work. Turnaround counts from it.
-- * Links before review: the editable file link before any review status, the
--   final output link before Completed (content_needs_editable_link /
--   content_needs_final_link, redefined when the statuses change).
-- * content_fixed_fields: the request form's wording, edited in Hub settings.

alter table public.content_requests
  add column editable_links jsonb not null default '[]'::jsonb
    check (jsonb_typeof(editable_links) = 'array' and jsonb_array_length(editable_links) <= 3),
  add column final_links jsonb not null default '[]'::jsonb
    check (jsonb_typeof(final_links) = 'array' and jsonb_array_length(final_links) <= 3),
  add column dates_settled_at timestamptz;

alter table public.content_requests disable trigger content_requests_rules;
alter table public.content_requests disable trigger content_requests_log;
update public.content_requests
  set editable_links = jsonb_build_array(jsonb_build_object('url', editable_link, 'label', ''))
  where editable_link is not null;
update public.content_requests
  set final_links = jsonb_build_array(jsonb_build_object('url', final_link, 'label', ''))
  where final_link is not null;
update public.content_requests set needed_by = due_date where due_date is not null and due_date <> needed_by;
update public.content_requests
  set dates_settled_at = coalesce(confirmed_at, created_at)
  where status not in ('new_request', 'cancelled', 'returned') or (status = 'cancelled' and confirmed_at is not null);
alter table public.content_requests enable trigger content_requests_rules;
alter table public.content_requests enable trigger content_requests_log;

create or replace function public.content_needs_editable_link(s text)
returns boolean language sql immutable set search_path = ''
as $$ select s in ('for_approval', 'revisions', 'approved', 'completed') $$;
create or replace function public.content_needs_final_link(s text)
returns boolean language sql immutable set search_path = ''
as $$ select s = 'completed' $$;

create or replace function public.content_requests_rules()
returns trigger
language plpgsql set search_path = ''
as $$
declare
  staff boolean := public.is_staff();
  -- What a requester accepting a proposed date may change.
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
  -- A closed request has no open proposal.
  if new.status in ('completed', 'cancelled', 'returned') then
    new.proposed_due := null;
    new.proposed_note := null;
    new.proposed_at := null;
  end if;
  if new.proposed_due is not null and new.status not in ('new_request', 'confirmed', 'on_hold') then
    raise exception 'The requester hasn''t answered the proposed date yet.' using errcode = '42501';
  end if;
  -- Dates settled: first accepted with no proposal open, or a proposed date accepted on accepted work.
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
  end if;
  if staff then
    return new;
  end if;
  -- Requesters: accept a proposed date on accepted work, or cancel.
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
  -- Otherwise only while it's a New request: edit details, accept the
  -- proposed date (→ Accepted with that date) or cancel.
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
     or (new.status = 'new_request' and new.proposed_due is distinct from old.proposed_due) then
    raise exception 'You can''t change that.' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop policy "Requesters edit their new requests" on public.content_requests;
create policy "Requesters edit their new requests" on public.content_requests
  for update to authenticated
  using (requester_id = auth.uid() and (status = 'new_request' or (status = 'confirmed' and proposed_due is not null)))
  with check (requester_id = auth.uid());

-- The log follows the link lists instead of the first link.
create or replace function public.content_link_text(links jsonb)
returns text language sql immutable set search_path = ''
as $$
  select nullif(string_agg(coalesce(nullif(l ->> 'label', '') || ': ', '') || (l ->> 'url'), ', '), '')
  from jsonb_array_elements(coalesce(links, '[]'::jsonb)) l
$$;

create or replace function public.content_requests_log()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  who uuid := auth.uid();
begin
  if tg_op = 'INSERT' then
    insert into public.content_request_log (request_id, actor_id, action, to_value)
    values (new.id, who, 'filed', new.request_code);
    return new;
  end if;
  if new.status is distinct from old.status then
    insert into public.content_request_log (request_id, actor_id, action, from_value, to_value)
    values (new.id, who, 'status', old.status,
            new.status || case when new.status = 'returned' then ': ' || coalesce(new.return_reason, '')
                               when new.status = 'cancelled' then ': ' || coalesce(new.cancel_reason, '') else '' end);
  end if;
  if new.proposed_due is distinct from old.proposed_due and new.proposed_due is not null then
    insert into public.content_request_log (request_id, actor_id, action, from_value, to_value)
    values (new.id, who, 'proposed_due', old.needed_by::text, new.proposed_due::text || coalesce(': ' || new.proposed_note, ''));
  end if;
  if new.needed_by is distinct from old.needed_by then
    insert into public.content_request_log (request_id, actor_id, action, from_value, to_value)
    values (new.id, who, 'needed_by', old.needed_by::text, new.needed_by::text);
  end if;
  if new.editable_links is distinct from old.editable_links then
    insert into public.content_request_log (request_id, actor_id, action, from_value, to_value)
    values (new.id, who, 'editable_link', public.content_link_text(old.editable_links), public.content_link_text(new.editable_links));
  end if;
  if new.final_links is distinct from old.final_links then
    insert into public.content_request_log (request_id, actor_id, action, from_value, to_value)
    values (new.id, who, 'final_link', public.content_link_text(old.final_links), public.content_link_text(new.final_links));
  end if;
  if new.published is distinct from old.published then
    insert into public.content_request_log (request_id, actor_id, action, to_value)
    values (new.id, who, 'published', case when new.published then 'yes' else 'no' end);
  end if;
  if new.website_link is distinct from old.website_link then
    insert into public.content_request_log (request_id, actor_id, action, from_value, to_value)
    values (new.id, who, 'website_link', old.website_link, new.website_link);
  end if;
  if new.youtube_link is distinct from old.youtube_link then
    insert into public.content_request_log (request_id, actor_id, action, from_value, to_value)
    values (new.id, who, 'youtube_link', old.youtube_link, new.youtube_link);
  end if;
  if new.design_request_id is distinct from old.design_request_id then
    insert into public.content_request_log (request_id, actor_id, action, to_value)
    values (new.id, who, 'design_request', (select r.request_code from public.requests r where r.id = new.design_request_id));
  end if;
  if new.design_template_link is distinct from old.design_template_link or new.template_status is distinct from old.template_status then
    insert into public.content_request_log (request_id, actor_id, action, to_value)
    values (new.id, who, 'template', coalesce(new.template_status, ''));
  end if;
  if (new.title, new.campaign, new.sub_campaign, new.campaign_notes, new.asset_type, new.objectives, new.audience,
      new.industry, new.services, new.channels, new.draft_format, new.word_count, new.draft_link, new.template_link,
      new.content_references, new.mandatories, new.notes, new.needs_bu_approval, new.bu_head_name, new.bu_head_email,
      new.reviewers, new.team_id, new.requester_name)
     is distinct from
     (old.title, old.campaign, old.sub_campaign, old.campaign_notes, old.asset_type, old.objectives, old.audience,
      old.industry, old.services, old.channels, old.draft_format, old.word_count, old.draft_link, old.template_link,
      old.content_references, old.mandatories, old.notes, old.needs_bu_approval, old.bu_head_name, old.bu_head_email,
      old.reviewers, old.team_id, old.requester_name) then
    insert into public.content_request_log (request_id, actor_id, action)
    values (new.id, who, 'edited');
  end if;
  return new;
end;
$$;
revoke execute on function public.content_requests_log() from public, anon, authenticated;

-- The request form's wording (Hub settings → Request form). Only changed
-- wording is stored; the app has the defaults.
create table public.content_fixed_fields (
  key text primary key check (key ~ '^[a-z_]{1,40}$'),
  label text not null check (char_length(label) between 1 and 300),
  help_text text check (char_length(help_text) <= 1000),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null
);
alter table public.content_fixed_fields enable row level security;
create policy "Signed-in users read content form wording" on public.content_fixed_fields
  for select to authenticated using (true);
create policy "Marketing adds content form wording" on public.content_fixed_fields
  for insert to authenticated with check (public.is_staff());
create policy "Marketing edits content form wording" on public.content_fixed_fields
  for update to authenticated using (public.is_staff()) with check (public.is_staff());
grant select, insert, update on public.content_fixed_fields to authenticated;
