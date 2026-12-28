-- Content Hub (owner, Dec 29):
-- * Deal question like Creative Hub's (Yes → Deal Name and Deal Size).
-- * Account-Based Marketing section: "Is this requested for ABM?" (Yes →
--   the ABM questions, edited in Hub settings → Account-Based Marketing,
--   where the section can be hidden from the form; requests that have ABM
--   details keep showing them).
-- * Social Promotion: planner entries linked to a content request.

alter table public.content_requests
  add column is_deal boolean,
  add column deal_name text check (char_length(deal_name) <= 200),
  add column deal_size bigint check (deal_size >= 0),
  add column is_abm boolean,
  add column abm_answers jsonb not null default '{}' check (jsonb_typeof(abm_answers) = 'object');

alter table public.content_settings
  add column show_abm_section boolean not null default true;

create table public.content_form_questions (
  id uuid primary key default gen_random_uuid(),
  section text not null default 'abm' check (section in ('abm')),
  label text not null check (char_length(label) between 1 and 300),
  help_text text check (char_length(help_text) <= 1000),
  field_type text not null check (field_type in ('short_text', 'long_text', 'single_select', 'multi_select', 'date', 'url')),
  options jsonb not null default '[]' check (jsonb_typeof(options) = 'array'),
  allow_other boolean not null default false,
  required boolean not null default true,
  sort_order int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.content_form_questions enable row level security;
create policy "Signed-in users read content form questions" on public.content_form_questions
  for select to authenticated using (true);
create policy "Marketing adds content form questions" on public.content_form_questions
  for insert to authenticated with check (public.is_staff());
create policy "Marketing edits content form questions" on public.content_form_questions
  for update to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "Marketing deletes content form questions" on public.content_form_questions
  for delete to authenticated using (public.is_staff());
grant select, insert, update, delete on public.content_form_questions to authenticated;

insert into public.content_form_questions (label, help_text, field_type, options, allow_other, required, sort_order) values
  ('Target account(s)', 'The company or companies this content is for.', 'short_text', '[]', false, true, 10),
  ('Stakeholder(s) and role(s)', 'Who will receive it, with their role. One per line.', 'long_text', '[]', false, true, 20),
  ('Where it will be used', null, 'multi_select', '["Email", "Meeting / presentation", "LinkedIn message", "Event", "Proposal"]', true, true, 30),
  ('Sales owner', 'The account owner on the Sales team.', 'short_text', '[]', false, false, 40);

alter table public.social_posts
  add column content_request_id uuid references public.content_requests (id) on delete set null;
create index social_posts_content_request_idx on public.social_posts (content_request_id);
