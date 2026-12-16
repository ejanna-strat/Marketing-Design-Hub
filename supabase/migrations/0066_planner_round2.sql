-- Social Media Planner, round 2 (owner, Dec 16).
--
-- * Status 'placeholder': on the calendar but the date / time isn't final.
-- * content_finalized: ticked before File Design Request lights up.
-- * published_links: links to the live post(s), after publishing.
-- * One design request per post (owner): unique design_request_id.
-- * social_post_activity: the post's history (added to ideas, plotted,
--   rescheduled, content done, design request filed, design output ready,
--   published, ...), written by triggers, read by the team.
-- * social_dates: holidays and awareness days, every year on the same day:
--   shown on the calendar (optional release time) and / or blocked (shaded,
--   the app asks before plotting there).
-- * social_fields: the whole Marketing team edits the post form (owner):
--   labels, response type, options, option colours (campaign colours on the
--   calendar), required, order, hidden. Campaign becomes a dropdown with
--   colours, seeded from the values already used.

alter type public.social_post_status add value if not exists 'placeholder' before 'planned';

alter table public.social_posts
  add column if not exists content_finalized boolean not null default false,
  add column if not exists published_links text[] not null default '{}';
alter table public.social_posts
  add constraint social_posts_published_links check (cardinality(published_links) <= 10);
create unique index if not exists social_posts_one_request on public.social_posts (design_request_id)
  where design_request_id is not null;

alter table public.social_fields
  add column if not exists option_colors jsonb not null default '{}'::jsonb
    check (jsonb_typeof(option_colors) = 'object');

-- The team edits fields (no deleting: hide them instead, so old values stay).
create policy "Team adds planner fields" on public.social_fields
  for insert to authenticated with check (public.is_staff());
create policy "Team edits planner fields" on public.social_fields
  for update to authenticated using (public.is_staff()) with check (public.is_staff());
grant insert, update on public.social_fields to authenticated;

create or replace function public.social_fields_guard()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.key is distinct from old.key then
    raise exception 'A field''s key can''t change.';
  end if;
  if new.field_type in ('select', 'multi_select') and jsonb_array_length(new.options) = 0 then
    raise exception 'Please add at least one option.';
  end if;
  if new.field_type not in ('select', 'multi_select', 'suggest') then
    new.options := '[]'::jsonb;
  end if;
  if new.field_type <> 'select' then
    new.option_colors := '{}'::jsonb;
  end if;
  return new;
end;
$$;
create trigger social_fields_guard
  before insert or update on public.social_fields
  for each row execute function public.social_fields_guard();

-- Campaign: a dropdown with colours, starting from the values already used.
update public.social_fields f set
  field_type = 'select',
  options = coalesce((
    select jsonb_agg(v order by v) from (
      select distinct trim(p.fields ->> 'campaign') v from public.social_posts p
      where coalesce(trim(p.fields ->> 'campaign'), '') <> ''
    ) s
  ), '["Brand", "Holiday"]'::jsonb)
where f.key = 'campaign';

-- History ------------------------------------------------------------------

create table public.social_post_activity (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.social_posts (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null,
  detail text,
  created_at timestamptz not null default now()
);
create index social_post_activity_post on public.social_post_activity (post_id, created_at);
alter table public.social_post_activity enable row level security;
create policy "Team reads post activity" on public.social_post_activity
  for select to authenticated using (public.is_staff());
grant select on public.social_post_activity to authenticated;

create or replace function public.social_posts_log()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  code text;
begin
  if tg_op = 'INSERT' then
    insert into public.social_post_activity (post_id, actor_id, action, detail)
    values (new.id, actor, case when new.status = 'idea' then 'added_idea' else 'added' end,
            case when new.publish_date is null then null else new.publish_date::text end);
    return null;
  end if;

  if new.publish_date is distinct from old.publish_date or new.publish_time is distinct from old.publish_time then
    insert into public.social_post_activity (post_id, actor_id, action, detail)
    values (new.id, actor,
      case when new.publish_date is null then 'moved_to_ideas'
           when old.publish_date is null then 'plotted'
           else 'rescheduled' end,
      case when new.publish_date is null then null
           else new.publish_date::text || coalesce(' ' || to_char(new.publish_time, 'HH24:MI'), '') end);
  end if;
  if new.status is distinct from old.status and new.status <> 'idea' and old.status <> 'idea'
     or (new.status = 'published' and old.status = 'idea') then
    insert into public.social_post_activity (post_id, actor_id, action, detail)
    values (new.id, actor, 'status', new.status::text);
  end if;
  if new.content_finalized is distinct from old.content_finalized then
    insert into public.social_post_activity (post_id, actor_id, action)
    values (new.id, actor, case when new.content_finalized then 'content_done' else 'content_reopened' end);
  end if;
  if new.design_request_id is distinct from old.design_request_id then
    select request_code into code from public.requests where id = coalesce(new.design_request_id, old.design_request_id);
    insert into public.social_post_activity (post_id, actor_id, action, detail)
    values (new.id, actor, case when new.design_request_id is null then 'request_unlinked' else 'request_linked' end, code);
  end if;
  if new.published_links is distinct from old.published_links then
    insert into public.social_post_activity (post_id, actor_id, action)
    values (new.id, actor, 'links');
  end if;
  return null;
end;
$$;
create trigger social_posts_log
  after insert or update on public.social_posts
  for each row execute function public.social_posts_log();

-- The linked design request's progress shows in the post's history.
create or replace function public.requests_social_activity()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.status is distinct from old.status
     and (new.status::text like 'for_review%' or new.status in ('completed', 'cancelled', 'rejected')) then
    insert into public.social_post_activity (post_id, actor_id, action, detail)
    select p.id, auth.uid(), 'design_status', new.status::text
    from public.social_posts p where p.design_request_id = new.id;
  end if;
  return null;
end;
$$;
create trigger requests_social_activity
  after update of status on public.requests
  for each row execute function public.requests_social_activity();

-- Holidays and awareness days ------------------------------------------------

create table public.social_dates (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 120),
  kind text not null default 'holiday' check (kind in ('holiday', 'awareness')),
  month smallint not null check (month between 1 and 12),
  day smallint not null check (day between 1 and 31),
  on_calendar boolean not null default true,
  release_time time,
  blocked boolean not null default false,
  note text check (note is null or char_length(note) <= 500),
  created_at timestamptz not null default now(),
  constraint social_dates_real_day check (make_date(2024, month, day) is not null)
);
alter table public.social_dates enable row level security;
create policy "Team reads dates" on public.social_dates
  for select to authenticated using (public.is_staff());
create policy "Team adds dates" on public.social_dates
  for insert to authenticated with check (public.is_staff());
create policy "Team edits dates" on public.social_dates
  for update to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "Team deletes dates" on public.social_dates
  for delete to authenticated using (public.is_staff());
grant select, insert, update, delete on public.social_dates to authenticated;
