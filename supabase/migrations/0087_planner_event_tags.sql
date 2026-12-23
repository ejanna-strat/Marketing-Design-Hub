-- Company event tags (owner, Dec 23): Type of event, Related service and
-- Industry on company events (social_dates with an event_type), for the
-- Reports breakdown of events joined / held.
--   External: Type of event (the entry form's Events sub-campaigns, without
--   Company-Hosted Event), Service (the entry form's Service list, several,
--   Not applicable allowed) and Industry (the entry form's Industry list).
--   Internal: Type of event (social_internal_event_types) and Service.
-- Required on save in the app; older events stay empty ("Not answered").
-- Answers are saved as text like entry answers ("Other: …", "N/A").

alter table public.social_dates
  add column event_kind text check (char_length(event_kind) <= 120),
  add column event_services text[] check (cardinality(event_services) <= 20),
  add column event_industry text check (char_length(event_industry) <= 120);

alter table public.social_dates
  add constraint social_dates_event_tags_events_only check (
    event_type is not null or (event_kind is null and event_services is null and event_industry is null)
  );

comment on column public.social_dates.event_kind is 'Company events: Type of event (owner, Dec 23).';
comment on column public.social_dates.event_services is 'Company events: Related service(s) (owner, Dec 23).';
comment on column public.social_dates.event_industry is 'External company events: Industry (owner, Dec 23).';

-- Types of internal company events (owner, Dec 23), edited on Key dates.
create table public.social_internal_event_types (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(name) between 1 and 60),
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
alter table public.social_internal_event_types enable row level security;
create policy "Team reads internal event types" on public.social_internal_event_types
  for select to authenticated using (public.is_staff());
create policy "Team adds internal event types" on public.social_internal_event_types
  for insert to authenticated with check (public.is_staff());
create policy "Team edits internal event types" on public.social_internal_event_types
  for update to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "Team deletes internal event types" on public.social_internal_event_types
  for delete to authenticated using (public.is_staff());
grant select, insert, update, delete on public.social_internal_event_types to authenticated;

insert into public.social_internal_event_types (name, sort_order) values
  ('Company Culture & Activities', 10),
  ('Employer Branding & Recruitment', 20);
