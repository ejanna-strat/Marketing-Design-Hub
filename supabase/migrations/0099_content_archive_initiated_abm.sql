-- Content Hub round (owner, Dec 29):
-- 1. Library items are archived, not deleted; archived items are hidden from
--    everyone outside Marketing.
-- 2. Content writers can file their own content ("Marketing initiated"), so
--    the request doesn't read as requested by someone.
-- 3. ABM records: "Where it was used" takes several answers (same date), and
--    the Account comes from a list edited in Hub settings.

alter table public.content_items
  add column archived_at timestamptz,
  add column archived_by uuid references public.profiles (id) on delete set null;

drop policy "Read library items" on public.content_items;
create policy "Read library items" on public.content_items for select to authenticated using (
  public.is_staff()
  or (
    archived_at is null
    and stage = 'completed'
    and (not hidden or (select s.show_hidden_to_all from public.content_settings s where s.id = 1))
  )
);

alter table public.content_requests
  add column marketing_initiated boolean not null default false;

alter table public.content_abm_records
  add column channels text[] not null default '{}';
update public.content_abm_records set channels = array[channel] where channel is not null;
alter table public.content_abm_records
  drop constraint content_abm_records_channel_check,
  alter column channel drop not null,
  add constraint content_abm_records_channels_check check (
    cardinality(channels) between 1 and 6
    and channels <@ array['email', 'meeting', 'linkedin', 'event', 'proposal', 'other']
  );

alter table public.content_form_options
  drop constraint content_form_options_list_key_check,
  add constraint content_form_options_list_key_check
    check (list_key = any (array['request_type', 'channel', 'draft_format', 'abm_account']));

-- Start the Account list with the accounts already used.
insert into public.content_form_options (list_key, value, sort_order)
select 'abm_account', account, row_number() over (order by lower(account))
from (select distinct trim(account) as account from public.content_abm_records) a
on conflict (list_key, value) do nothing;
