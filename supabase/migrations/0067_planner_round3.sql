-- Social Media Planner, round 3 (owner, Dec 16).
--
-- * Status 'scheduled' (queued in the scheduling tool), between planned and
--   published.
-- * Design by template: design_template + design_links (the team makes it
--   themselves from a template) instead of a Creative Hub request.
-- * A linked design request keeps Content finalized ticked.
-- * Date categories (Holiday, Awareness day, Birthday, ... with a colour)
--   replace the fixed holiday / awareness kind.
-- * social_month_themes: the month's theme, shown above the calendar.
-- * notification_subscriptions: who gets which reminder emails (first topic:
--   planner_reminders); built to take other topics later.
-- * notifications_log: once-only emails with no request (planner reminders)
--   are deduplicated by key.

alter type public.social_post_status add value if not exists 'scheduled' after 'planned';

alter table public.social_posts
  add column if not exists design_template boolean not null default false,
  add column if not exists design_links text[] not null default '{}';
alter table public.social_posts
  add constraint social_posts_design_links check (cardinality(design_links) <= 5);

-- Who and when, plus: a linked request means the content was finalized.
create or replace function public.social_posts_touch()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := auth.uid();
    new.created_at := now();
  else
    new.created_by := old.created_by;
    new.created_at := old.created_at;
  end if;
  new.updated_by := auth.uid();
  new.updated_at := now();
  if new.design_request_id is not null then
    new.content_finalized := true;
  end if;
  return new;
end;
$$;

-- Same as 0066, plus the template and its links.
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
     or (new.status in ('scheduled', 'published') and old.status = 'idea') then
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
  if new.design_template is distinct from old.design_template then
    insert into public.social_post_activity (post_id, actor_id, action)
    values (new.id, actor, case when new.design_template then 'template_on' else 'template_off' end);
  end if;
  if new.design_links is distinct from old.design_links then
    insert into public.social_post_activity (post_id, actor_id, action)
    values (new.id, actor, 'design_links');
  end if;
  if new.published_links is distinct from old.published_links then
    insert into public.social_post_activity (post_id, actor_id, action)
    values (new.id, actor, 'links');
  end if;
  return null;
end;
$$;

-- Date categories ------------------------------------------------------------

create table public.social_date_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(name) between 1 and 60),
  color text not null default '#64748b' check (color ~ '^#[0-9a-f]{6}$'),
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
alter table public.social_date_categories enable row level security;
create policy "Team reads date categories" on public.social_date_categories
  for select to authenticated using (public.is_staff());
create policy "Team adds date categories" on public.social_date_categories
  for insert to authenticated with check (public.is_staff());
create policy "Team edits date categories" on public.social_date_categories
  for update to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "Team deletes date categories" on public.social_date_categories
  for delete to authenticated using (public.is_staff());
grant select, insert, update, delete on public.social_date_categories to authenticated;

insert into public.social_date_categories (name, color, sort_order) values
  ('Holiday', '#ef4444', 10),
  ('Awareness day', '#8b5cf6', 20),
  ('Birthday', '#eab308', 30);

alter table public.social_dates add column if not exists category_id uuid
  references public.social_date_categories (id) on delete restrict;
update public.social_dates d set category_id = c.id
from public.social_date_categories c
where c.name = case d.kind when 'awareness' then 'Awareness day' else 'Holiday' end;
alter table public.social_dates alter column category_id set not null;
alter table public.social_dates drop column kind;

-- Month themes --------------------------------------------------------------

create table public.social_month_themes (
  month text primary key check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  theme text not null check (char_length(theme) <= 500),
  updated_by uuid references public.profiles (id) on delete set null default auth.uid(),
  updated_at timestamptz not null default now()
);
alter table public.social_month_themes enable row level security;
create policy "Team reads themes" on public.social_month_themes
  for select to authenticated using (public.is_staff());
create policy "Team adds themes" on public.social_month_themes
  for insert to authenticated with check (public.is_staff());
create policy "Team edits themes" on public.social_month_themes
  for update to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "Team deletes themes" on public.social_month_themes
  for delete to authenticated using (public.is_staff());
grant select, insert, update, delete on public.social_month_themes to authenticated;

-- Reminder subscriptions -----------------------------------------------------

create table public.notification_subscriptions (
  user_id uuid not null references public.profiles (id) on delete cascade,
  topic text not null check (topic in ('planner_reminders')),
  added_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  primary key (user_id, topic)
);
alter table public.notification_subscriptions enable row level security;
create policy "Team reads subscriptions" on public.notification_subscriptions
  for select to authenticated using (public.is_staff());
create policy "Team adds subscriptions" on public.notification_subscriptions
  for insert to authenticated with check (public.is_staff());
create policy "Team removes subscriptions" on public.notification_subscriptions
  for delete to authenticated using (public.is_staff());
grant select, insert, delete on public.notification_subscriptions to authenticated;

-- Once-only emails with no request (e.g. the planner's daily reminder).
create unique index if not exists notifications_log_once_only_general
  on public.notifications_log (notification_key)
  where request_id is null and once_only and status in ('pending', 'sent');
