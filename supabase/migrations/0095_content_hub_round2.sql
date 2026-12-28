-- Content Hub round 2 (owner, Dec 28):
-- 1. Request form: Request Title, Campaign + Sub-campaign (the planner's
--    lists) + Campaign remarks/notes (e.g. event or award name) instead of
--    "Campaign alignment", Industry and Service (the planner's lists).
--    Purpose and objective / Target audience reuse objectives / audience.
-- 2. The form's choice lists are editable in Hub settings → Request form.
-- 3. Revision rounds per asset type (null = no limit), Hub settings →
--    Revision rounds.
-- 4. Feedback on library content: Content, Design/Layout and Process (1–5
--    stars like Creative Hub's) plus optional comments. Process only applies
--    to content someone requested; Design/Layout may be Not applicable.

alter table public.content_requests
  drop constraint content_requests_campaigns_check,
  add column title text check (char_length(title) between 1 and 200),
  add column campaign text check (char_length(campaign) <= 160),
  add column sub_campaign text check (char_length(sub_campaign) <= 160),
  add column campaign_notes text check (char_length(campaign_notes) <= 1000),
  add column industry text check (char_length(industry) <= 160),
  add column services text[] not null default '{}' check (cardinality(services) <= 20);
alter table public.content_requests
  add constraint content_requests_campaigns_max check (cardinality(campaigns) <= 20);

create table public.content_form_options (
  id uuid primary key default gen_random_uuid(),
  list_key text not null check (list_key in ('request_type', 'channel', 'draft_format')),
  value text not null check (char_length(value) between 1 and 160),
  sort_order int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (list_key, value)
);
alter table public.content_form_options enable row level security;
create policy "Signed-in users read content form options" on public.content_form_options
  for select to authenticated using (true);
create policy "Marketing adds content form options" on public.content_form_options
  for insert to authenticated with check (public.is_staff());
create policy "Marketing edits content form options" on public.content_form_options
  for update to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "Marketing deletes content form options" on public.content_form_options
  for delete to authenticated using (public.is_staff());
grant select, insert, update, delete on public.content_form_options to authenticated;

insert into public.content_form_options (list_key, value, sort_order)
select 'request_type', v, n * 10 from unnest(array[
  'Proofread/copy edit existing work', 'Blog', 'Whitepaper', 'EDM', 'Case study (PDF and webpage draft)',
  'Client success story (slide)', 'PR/News article', 'Video script', 'Wireframe/new webpage draft',
  'Industry Research', 'Account Research'
]) with ordinality as t (v, n);
insert into public.content_form_options (list_key, value, sort_order)
select 'channel', v, n * 10 from unnest(array[
  'Facebook', 'Instagram', 'LinkedIn', 'TikTok', 'X (Twitter)', 'YouTube', 'Email', 'Website blog',
  'Website (existing/new webpage)', 'Print', 'PDF attachment'
]) with ordinality as t (v, n);
insert into public.content_form_options (list_key, value, sort_order)
select 'draft_format', v, n * 10 from unnest(array['Google Docs', 'Google Slides', 'Google Sheets']) with ordinality as t (v, n);

alter table public.content_asset_types
  add column revision_limit int check (revision_limit between 1 and 20);

create table public.content_feedback (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.content_items (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  content_rating int not null check (content_rating between 1 and 5),
  -- null = Not applicable (no design)
  design_rating int check (design_rating between 1 and 5),
  -- null = not a request this person filed
  process_rating int check (process_rating between 1 and 5),
  comments text check (char_length(comments) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (item_id, user_id)
);
alter table public.content_feedback enable row level security;
create policy "Read own feedback, Marketing reads all" on public.content_feedback
  for select to authenticated using (user_id = auth.uid() or public.is_staff());
-- Feedback only on items the person can see, and only completed ones.
create policy "Give feedback on visible completed items" on public.content_feedback
  for insert to authenticated with check (
    user_id = auth.uid()
    and exists (select 1 from public.content_items i where i.id = item_id and i.stage = 'completed')
  );
create policy "Change own feedback" on public.content_feedback
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update on public.content_feedback to authenticated;
