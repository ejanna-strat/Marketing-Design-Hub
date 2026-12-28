-- Content request workflow, step 1 (owner, Dec 29):
-- * "What's your request?" is gone (Asset type replaces it): request_type optional.
-- * The writer Accepts (sets the due date → Confirmed), Returns (with a reason)
--   or Proposes a new deadline; the requester accepts it (→ Confirmed) or
--   cancels. The requester edits their request while it's a New request.
-- * Marketing edits requests, moves the status (date started / completed fill
--   in automatically), adds the editable file and final output links, ticks
--   Published with the website / YouTube links, and links a Creative Hub
--   design request or a template. Completing creates the library item.
-- * Every change goes to the activity log.

alter table public.content_requests
  alter column request_type drop not null,
  drop constraint content_requests_status_check,
  add constraint content_requests_status_check check (status in (
    'new_request', 'confirmed', 'in_progress', 'for_approval', 'revisions', 'approved',
    'completed', 'on_hold', 'cancelled', 'returned'
  )),
  add column due_date date,
  add column confirmed_at timestamptz,
  add column confirmed_by uuid references public.profiles (id) on delete set null,
  add column return_reason text check (char_length(return_reason) <= 2000),
  add column cancel_reason text check (char_length(cancel_reason) <= 2000),
  add column proposed_due date,
  add column proposed_note text check (char_length(proposed_note) <= 2000),
  add column proposed_at timestamptz,
  add column date_started timestamptz,
  add column date_completed timestamptz,
  add column editable_link text check (char_length(editable_link) <= 1000),
  add column final_link text check (char_length(final_link) <= 1000),
  add column published boolean not null default false,
  add column website_link text check (char_length(website_link) <= 1000),
  add column youtube_link text check (char_length(youtube_link) <= 1000),
  add column design_request_id uuid unique references public.requests (id) on delete set null,
  add column design_template_link text check (char_length(design_template_link) <= 1000),
  add column template_status text check (template_status in ('not_started', 'for_review', 'ready')),
  add column library_item_id uuid unique references public.content_items (id) on delete set null;

alter table public.content_items
  add column request_id uuid unique references public.content_requests (id) on delete set null;

-- Dates that follow the status, and what the requester may change.
create or replace function public.content_requests_rules()
returns trigger
language plpgsql set search_path = ''
as $$
declare
  staff boolean := public.is_staff();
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
  if staff then
    return new;
  end if;
  -- Requesters: only while it's a New request; edit details, accept proposed
  -- dates (→ Confirmed with that date) or cancel.
  if old.status <> 'new_request' then
    raise exception 'This request can no longer be changed.' using errcode = '42501';
  end if;
  if new.status = 'confirmed' then
    if old.proposed_due is null or new.due_date is distinct from old.proposed_due then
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
     or new.published is distinct from old.published
     or new.website_link is distinct from old.website_link
     or new.youtube_link is distinct from old.youtube_link
     or new.design_request_id is distinct from old.design_request_id
     or new.design_template_link is distinct from old.design_template_link
     or new.template_status is distinct from old.template_status
     or new.library_item_id is distinct from old.library_item_id
     or (new.status = 'new_request' and (new.due_date is distinct from old.due_date
         or new.proposed_due is distinct from old.proposed_due)) then
    raise exception 'You can''t change that.' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger content_requests_rules before update on public.content_requests
  for each row execute function public.content_requests_rules();

create policy "Requesters edit their new requests" on public.content_requests
  for update to authenticated
  using (requester_id = auth.uid() and status = 'new_request')
  with check (requester_id = auth.uid());
create policy "Marketing edits content requests" on public.content_requests
  for update to authenticated using (public.is_staff()) with check (public.is_staff());
grant update on public.content_requests to authenticated;

-- Activity log -------------------------------------------------------------------

create table public.content_request_log (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.content_requests (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null,
  from_value text,
  to_value text,
  created_at timestamptz not null default now()
);
create index content_request_log_request_idx on public.content_request_log (request_id, created_at);
alter table public.content_request_log enable row level security;
create policy "Read the log of requests you can see" on public.content_request_log
  for select to authenticated using (
    exists (select 1 from public.content_requests r where r.id = request_id)
  );
grant select on public.content_request_log to authenticated;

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
  if new.due_date is distinct from old.due_date then
    insert into public.content_request_log (request_id, actor_id, action, from_value, to_value)
    values (new.id, who, 'due_date', old.due_date::text, new.due_date::text);
  end if;
  if new.proposed_due is distinct from old.proposed_due and new.proposed_due is not null then
    insert into public.content_request_log (request_id, actor_id, action, from_value, to_value)
    values (new.id, who, 'proposed_due', old.needed_by::text, new.proposed_due::text || coalesce(': ' || new.proposed_note, ''));
  end if;
  if new.needed_by is distinct from old.needed_by then
    insert into public.content_request_log (request_id, actor_id, action, from_value, to_value)
    values (new.id, who, 'needed_by', old.needed_by::text, new.needed_by::text);
  end if;
  if new.editable_link is distinct from old.editable_link then
    insert into public.content_request_log (request_id, actor_id, action, from_value, to_value)
    values (new.id, who, 'editable_link', old.editable_link, new.editable_link);
  end if;
  if new.final_link is distinct from old.final_link then
    insert into public.content_request_log (request_id, actor_id, action, from_value, to_value)
    values (new.id, who, 'final_link', old.final_link, new.final_link);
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
create trigger content_requests_log after insert or update on public.content_requests
  for each row execute function public.content_requests_log();
