-- Social Media Planner, step 1 (owner, Dec 16): a planner in the Marketing
-- Support Hub for the Marketing team only (anyone with a team tag,
-- is_staff()). Replaces the yearly Google Sheet.
--
-- * social_posts: one planned post. Title, publish date and release time are
--   built in; every other detail is a field from social_fields, saved in
--   `fields` (jsonb, keyed by the field's key), so fields can be added or
--   removed later without a migration. An idea is a post with no date
--   (status 'idea'); dragging it onto the calendar gives it a date.
--   design_request_id links a Creative Hub request (step 2).
-- * social_fields: the post form's fields (label, help, type, options,
--   required, order, active). Seeded here; an editor comes in step 3.

create type public.social_post_status as enum ('idea', 'planned', 'published');

create table public.social_fields (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (key ~ '^[a-z][a-z0-9_]{1,40}$'),
  label text not null check (char_length(label) between 1 and 120),
  help_text text check (help_text is null or char_length(help_text) <= 500),
  -- suggest = free text that suggests values used on earlier posts.
  field_type text not null check (field_type in ('text', 'long_text', 'url', 'suggest', 'select', 'multi_select')),
  options jsonb not null default '[]'::jsonb check (jsonb_typeof(options) = 'array'),
  required boolean not null default false,
  sort_order int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.social_posts (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 200),
  status public.social_post_status not null default 'idea',
  publish_date date,
  publish_time time,
  fields jsonb not null default '{}'::jsonb check (jsonb_typeof(fields) = 'object'),
  -- Order of the ideas list (smaller first).
  position double precision not null default 0,
  design_request_id uuid references public.requests (id) on delete set null,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Ideas have no date; planned and published posts have one.
  constraint social_posts_date_status check ((status = 'idea') = (publish_date is null))
);
create index social_posts_date on public.social_posts (publish_date);
create index social_posts_request on public.social_posts (design_request_id);

-- Who and when are set here, not by the client.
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
  return new;
end;
$$;
create trigger social_posts_touch
  before insert or update on public.social_posts
  for each row execute function public.social_posts_touch();

alter table public.social_fields enable row level security;
alter table public.social_posts enable row level security;

create policy "Team reads planner fields" on public.social_fields
  for select to authenticated using (public.is_staff());

create policy "Team reads posts" on public.social_posts
  for select to authenticated using (public.is_staff());
create policy "Team adds posts" on public.social_posts
  for insert to authenticated with check (public.is_staff());
create policy "Team edits posts" on public.social_posts
  for update to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "Team deletes posts" on public.social_posts
  for delete to authenticated using (public.is_staff());

grant select on public.social_fields to authenticated;
grant select, insert, update, delete on public.social_posts to authenticated;

insert into public.social_fields (key, label, help_text, field_type, options, sort_order) values
  ('campaign', 'Campaign', null, 'suggest', '[]', 10),
  ('sub_campaign', 'Sub-campaign', null, 'suggest', '[]', 20),
  ('asset_type', 'Asset Type', 'e.g. Single image, Carousel, Video, Reel, Story', 'suggest', '[]', 30),
  ('platforms', 'Platforms', null, 'multi_select',
    '["Facebook", "LinkedIn", "Instagram", "X (Twitter)", "TikTok", "YouTube"]', 40),
  ('copy_link', 'Link to SocMed Copy', null, 'url', '[]', 50),
  ('content_type', 'Type of Content Promoted', 'e.g. Blog, Whitepaper, Case study, Event', 'suggest', '[]', 60),
  ('content_link', 'Content Link', 'Link to the blog, whitepaper or page being promoted', 'url', '[]', 70),
  ('notes', 'Notes', null, 'long_text', '[]', 80);
