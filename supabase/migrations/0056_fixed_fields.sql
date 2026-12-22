-- The form's fixed fields in Hub settings → Request form (owner, Dec 15):
-- their label, help text and option wording can be edited, but they can't
-- be hidden, deleted or change type, because the app's logic uses them
-- (deadlines, RUSH, approver, deal, business unit). Business units can be
-- added, renamed, hidden and reordered by the same people.

create table public.form_fixed_fields (
  key text primary key,
  section text not null check (section in ('requester', 'overview', 'type', 'timeline', 'acknowledgement')),
  sort_order integer not null default 0,
  label text not null check (length(trim(label)) between 1 and 300),
  help_text text check (help_text is null or length(help_text) <= 3000),
  -- Option wording by saved value, e.g. {"myself": "…", "other": "…"}. The
  -- values never change; only what requesters read.
  options jsonb not null default '{}'::jsonb check (jsonb_typeof(options) = 'object'),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);
alter table public.form_fixed_fields enable row level security;

create policy "form_fixed_fields: read" on public.form_fixed_fields for select to authenticated using (true);
create policy "form_fixed_fields: editor update" on public.form_fixed_fields for update to authenticated
  using ((select public.has_setting_access('request_form')))
  with check ((select public.has_setting_access('request_form')));
grant select, update (label, help_text, options, updated_at, updated_by) on public.form_fixed_fields to authenticated;

-- Options keep the same values; only their wording can change.
create or replace function public.form_fixed_fields_guard()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if (select array_agg(k order by k) from jsonb_object_keys(new.options) k)
     is distinct from (select array_agg(k order by k) from jsonb_object_keys(old.options) k) then
    raise exception 'The options of a fixed field can be reworded, not added or removed.';
  end if;
  if exists (select 1 from jsonb_each(new.options) e
             where jsonb_typeof(e.value) <> 'string' or length(trim(e.value #>> '{}')) not between 1 and 200) then
    raise exception 'Please give every option some wording (up to 200 characters).';
  end if;
  new.label := trim(new.label);
  new.help_text := nullif(trim(coalesce(new.help_text, '')), '');
  return new;
end;
$$;

create trigger form_fixed_fields_guard
before update on public.form_fixed_fields
for each row execute function public.form_fixed_fields_guard();
revoke all on function public.form_fixed_fields_guard() from public, anon, authenticated;

insert into public.form_fixed_fields (key, section, sort_order, label, help_text, options) values
  ('requester_name', 'requester', 1, 'Name', null, '{}'),
  ('email', 'requester', 2, 'Email', null, '{}'),
  ('team_id', 'requester', 3, 'Business Unit', null, '{}'),
  ('final_approver', 'requester', 4, 'Final Approver of the Design',
   'The one person who signs off on the design. Feedback from other stakeholders must be gathered by you and given to us as one unified list.',
   '{"myself": "Myself (same as the requester)", "other": "Other"}'),
  ('approver_name', 'requester', 5, 'Approver Name', null, '{}'),
  ('approver_email', 'requester', 6, 'Approver Email', null, '{}'),
  ('title', 'overview', 1, 'Request Title',
   'A short, descriptive title of your request (e.g. "Pitch Deck - GCash", "AICON Event Visual Identity", "Blog Launch: 5 Tips on How to Code")',
   '{}'),
  ('project_overview', 'overview', 2, 'Project Overview and Background',
   'What is this project and why now? A brief background helps the designers understand the context and direction of your request.',
   '{}'),
  ('is_deal', 'overview', 3, 'Is this design request associated with a deal?',
   'Select Yes if this design supports an active sales deal or client opportunity (e.g. a proposal deck or pitch for a prospect). Add the deal name and its estimated size in Philippine pesos.',
   '{"yes": "Yes", "no": "None"}'),
  ('deal_name', 'overview', 4, 'Deal Name Associated', null, '{}'),
  ('deal_size', 'overview', 5, 'Deal Size Associated (PHP)', null, '{}'),
  ('request_type_id', 'type', 1, 'Type of Design Request',
   'Select one type. Submit a separate request for each additional type, and one request per merchandise item.',
   '{}'),
  ('first_draft_due', 'timeline', 1, 'First Draft Deadline',
   'Select the date when you need the first draft to review. It should be on or before the Final Delivery Deadline, so there''s time for revisions.',
   '{}'),
  ('date_needed', 'timeline', 2, 'Final Delivery Deadline',
   'When designers deliver the completed output. Send any final feedback or revisions before this date; after it, the request is marked complete. Turnaround times: see our [SLAs](https://sites.google.com/stratpoint.com/marketing-hub/templates/design-requests/service-level-agreement).',
   '{}'),
  ('bu_head_name', 'timeline', 3, 'BU Head Name', null, '{}'),
  ('bu_head_email', 'timeline', 4, 'BU Head Email', null, '{}'),
  ('acknowledgement', 'acknowledgement', 1, 'I have read and agree to the above.',
   E'By submitting this request, I confirm that I have read and agree to the following.\n\n'
   '- **Consolidated feedback.** All feedback is combined into one unified list per stage. I gather input from all stakeholders before sending.\n'
   '- **Revision cap.** My request includes the maximum number of revision rounds for its tier (see the tier table under Timeline). Further revisions need a new request and re-enter the queue.\n'
   '- **Scope.** Additional items beyond this request need a separate request. Copy revisions of more than 20% restart the SLA timer for standard campaign items. For decks, expansion of more than 5 slides triggers re-estimation.\n'
   '- **Follow-ups and auto-closure.** If I do not respond after two follow-ups from the designer, the request is considered complete. Late feedback requires a new submission.\n'
   '- **Centralized record.** All communications, links and sign-offs are logged in the Creative Hub.',
   '{}');

-- Business units: the people with Request form access (was Admins, with no
-- screen). Hidden, never deleted, so old requests keep theirs.
drop policy "teams: admin insert" on public.teams;
drop policy "teams: admin update" on public.teams;
drop policy "teams: admin delete" on public.teams;
create policy "teams: editor insert" on public.teams for insert to authenticated
  with check ((select public.has_setting_access('request_form')));
create policy "teams: editor update" on public.teams for update to authenticated
  using ((select public.has_setting_access('request_form')))
  with check ((select public.has_setting_access('request_form')));
revoke delete on public.teams from authenticated;
