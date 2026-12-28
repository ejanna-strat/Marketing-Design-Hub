-- Content Hub, step 1 (owner, Dec 28): library, Account-Based Marketing
-- records, hub settings, and the content request form (workflow comes later).

create or replace function public.is_sales()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.has_role('sales');
$$;
revoke execute on function public.is_sales() from public, anon;
grant execute on function public.is_sales() to authenticated;

create or replace function public.is_content_writer()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.has_role('content_writer');
$$;
revoke execute on function public.is_content_writer() from public, anon;
grant execute on function public.is_content_writer() to authenticated;

-- Hub settings: one row --------------------------------------------------------

create table public.content_settings (
  id int primary key default 1 check (id = 1),
  -- Revision rounds per request; null = no limit (owner, Dec 28).
  revision_limit int check (revision_limit between 1 and 20),
  -- Hidden library items for people outside Marketing (owner: off at first).
  show_hidden_to_all boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null
);
insert into public.content_settings (id) values (1);
alter table public.content_settings enable row level security;
create policy "Signed-in users read content settings" on public.content_settings
  for select to authenticated using (true);
create policy "Marketing edits content settings" on public.content_settings
  for update to authenticated using (public.is_staff()) with check (public.is_staff());
grant select, update on public.content_settings to authenticated;

-- Asset types (owner's list, Dec 28), edited in hub settings ------------------

create table public.content_asset_types (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(name) between 1 and 60),
  sort_order int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.content_asset_types enable row level security;
create policy "Signed-in users read asset types" on public.content_asset_types
  for select to authenticated using (true);
create policy "Marketing adds asset types" on public.content_asset_types
  for insert to authenticated with check (public.is_staff());
create policy "Marketing edits asset types" on public.content_asset_types
  for update to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "Marketing deletes asset types" on public.content_asset_types
  for delete to authenticated using (public.is_staff());
grant select, insert, update, delete on public.content_asset_types to authenticated;

insert into public.content_asset_types (name, sort_order) values
  ('Ad Hoc', 10), ('Brochure', 20), ('Case Study', 30), ('Client Success Story/One-slider', 40),
  ('Corporate Profile', 50), ('E-book', 60), ('Events', 70), ('Insights - Blog', 80),
  ('Landing Page', 90), ('Media', 100), ('One-Pager', 110), ('Solutions Brief', 120),
  ('Testimonial', 130), ('Videos', 140), ('Webinar', 150);

-- Library entries --------------------------------------------------------------

create table public.content_items (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 300),
  -- in_progress: being written or reviewed (Marketing, and later the
  -- request's reviewers); completed: the library everyone searches.
  stage text not null default 'completed' check (stage in ('in_progress', 'completed')),
  services text[] not null default '{}' check (cardinality(services) <= 10),
  asset_type text check (char_length(asset_type) <= 60),
  industry text check (char_length(industry) <= 80),
  published_on date,
  -- The year alone when the exact date isn't known.
  published_year int check (published_year between 1990 and 2100),
  page_link text check (char_length(page_link) <= 1000),
  final_link text check (char_length(final_link) <= 1000),
  editable_link text check (char_length(editable_link) <= 1000),
  campaign text check (char_length(campaign) <= 120),
  client text check (char_length(client) <= 120),
  partner text check (char_length(partner) <= 120),
  format text check (char_length(format) <= 120),
  award_name text check (char_length(award_name) <= 200),
  event_name text check (char_length(event_name) <= 200),
  notes text check (char_length(notes) <= 2000),
  -- "Publicly available" (owner's name for Published) and Hidden.
  publicly_available boolean not null default false,
  hidden boolean not null default false,
  writer text check (char_length(writer) <= 120),
  approvers text check (char_length(approvers) <= 500),
  source text not null default 'manual' check (source in ('manual', 'import', 'request')),
  -- Stops the same sheet row from being imported twice.
  import_key text unique,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);
create index content_items_stage_idx on public.content_items (stage, published_on desc nulls last);

create or replace function public.content_items_touch()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  if tg_op = 'INSERT' then
    new.created_by := coalesce(new.created_by, auth.uid());
  end if;
  return new;
end;
$$;
create trigger content_items_touch before insert or update on public.content_items
  for each row execute function public.content_items_touch();

alter table public.content_items enable row level security;
-- Marketing sees everything; everyone else sees completed items, and hidden
-- ones only when the hub setting allows it.
create policy "Read library items" on public.content_items
  for select to authenticated using (
    public.is_staff()
    or (stage = 'completed'
        and (not hidden or (select s.show_hidden_to_all from public.content_settings s where s.id = 1)))
  );
create policy "Marketing adds library items" on public.content_items
  for insert to authenticated with check (public.is_staff());
create policy "Marketing edits library items" on public.content_items
  for update to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "Marketing deletes library items" on public.content_items
  for delete to authenticated using (public.is_staff());
grant select, insert, update, delete on public.content_items to authenticated;

-- Account-Based Marketing records (owner, Dec 28): each record is one use of
-- the item for one account, with one or more stakeholders. Marketing and
-- Sales only; Sales edit their own records.

create table public.content_abm_records (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.content_items (id) on delete cascade,
  account text not null check (char_length(account) between 1 and 160),
  -- [{ "name": "...", "role": "..." }]
  stakeholders jsonb not null default '[]' check (jsonb_typeof(stakeholders) = 'array' and jsonb_array_length(stakeholders) <= 30),
  channel text not null check (channel in ('email', 'meeting', 'linkedin', 'event', 'proposal', 'other')),
  used_on date,
  sent_by text check (char_length(sent_by) <= 120),
  notes text check (char_length(notes) <= 2000),
  created_by uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index content_abm_records_item_idx on public.content_abm_records (item_id);
alter table public.content_abm_records enable row level security;
create policy "Marketing and Sales read ABM records" on public.content_abm_records
  for select to authenticated using (public.is_staff() or public.is_sales());
create policy "Marketing and Sales add ABM records" on public.content_abm_records
  for insert to authenticated with check ((public.is_staff() or public.is_sales()) and created_by = auth.uid());
create policy "Marketing or the author edits ABM records" on public.content_abm_records
  for update to authenticated
  using (public.is_staff() or (public.is_sales() and created_by = auth.uid()))
  with check (public.is_staff() or (public.is_sales() and created_by = auth.uid()));
create policy "Marketing or the author deletes ABM records" on public.content_abm_records
  for delete to authenticated using (public.is_staff() or (public.is_sales() and created_by = auth.uid()));
grant select, insert, update, delete on public.content_abm_records to authenticated;

-- Content requests (owner, Dec 28): the form from the writer's Google Form.
-- Statuses follow the business plan; the workflow functions come later.

create table public.content_request_counters (
  year int primary key,
  last_number int not null default 0
);
alter table public.content_request_counters enable row level security;

create table public.content_requests (
  id uuid primary key default gen_random_uuid(),
  request_code text unique,
  requester_id uuid not null default auth.uid() references public.profiles (id) on delete set null,
  requester_name text not null check (char_length(requester_name) between 1 and 120),
  requester_email text not null,
  team_id uuid references public.teams (id),
  campaigns text[] not null default '{}' check (cardinality(campaigns) between 1 and 20),
  request_type text not null check (char_length(request_type) between 1 and 160),
  objectives text not null check (char_length(objectives) between 1 and 5000),
  audience text not null check (char_length(audience) between 1 and 2000),
  channels text[] not null default '{}' check (cardinality(channels) between 1 and 20),
  draft_format text not null check (char_length(draft_format) between 1 and 160),
  word_count text not null check (char_length(word_count) between 1 and 500),
  draft_link text not null check (char_length(draft_link) between 1 and 1000),
  template_link text not null check (char_length(template_link) between 1 and 1000),
  content_references text not null check (char_length(content_references) between 1 and 5000),
  mandatories text not null check (char_length(mandatories) between 1 and 5000),
  notes text not null check (char_length(notes) between 1 and 5000),
  needed_by date not null,
  needs_bu_approval boolean not null default false,
  bu_head_name text check (char_length(bu_head_name) <= 120),
  bu_head_email text check (char_length(bu_head_email) <= 254),
  -- Other reviewers: [{ "name": "...", "email": "..." }]
  reviewers jsonb not null default '[]' check (jsonb_typeof(reviewers) = 'array' and jsonb_array_length(reviewers) <= 10),
  status text not null default 'new_request' check (status in (
    'new_request', 'confirmed', 'in_progress', 'for_approval', 'revisions', 'approved', 'completed', 'on_hold', 'cancelled'
  )),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (not needs_bu_approval or (bu_head_name is not null and bu_head_email is not null))
);
create index content_requests_requester_idx on public.content_requests (requester_id, created_at desc);

-- CR-YY-NNNN (MCR- since 0093), numbered per year like Creative Hub's MDR codes.
create or replace function public.content_requests_code()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  y int := extract(year from (now() at time zone 'Asia/Manila'))::int;
  n int;
begin
  insert into public.content_request_counters (year, last_number) values (y, 1)
  on conflict (year) do update set last_number = public.content_request_counters.last_number + 1
  returning last_number into n;
  new.request_code := 'CR-' || lpad((y % 100)::text, 2, '0') || '-' || lpad(n::text, 4, '0');
  new.status := 'new_request';
  new.requester_id := auth.uid();
  new.created_at := now();
  new.updated_at := now();
  return new;
end;
$$;
create trigger content_requests_code before insert on public.content_requests
  for each row execute function public.content_requests_code();

alter table public.content_requests enable row level security;
create policy "Read content requests" on public.content_requests
  for select to authenticated using (public.is_staff() or requester_id = auth.uid());
create policy "Signed-in users file content requests" on public.content_requests
  for insert to authenticated with check (requester_id = auth.uid());
grant select, insert on public.content_requests to authenticated;
