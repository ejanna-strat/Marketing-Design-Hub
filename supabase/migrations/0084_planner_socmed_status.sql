-- Planner: SocMed Copy Status (owner, Dec 17). A post-form dropdown (key
-- socmed_status): Not started · In progress · For review · For revision ·
-- Approved; options edited in Planner Settings, but "Not started" and
-- "Approved" stay. New posts start at Not started (app). Scheduled /
-- Published now also need it on Approved. Existing posts: Scheduled and
-- Published -> Approved, everything else -> Not started (history untouched).
-- A new email topic, planner_socmed_copy (posts within 7 working days still
-- Not started), starts with the same people as planner_reminders.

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
  if new.field_type not in ('select', 'multi_select') then
    new.allow_other := false;
    new.depends_on := null;
  end if;
  if new.depends_on is not null then
    if new.depends_on = new.key or not exists (
      select 1 from public.social_fields p
      where p.key = new.depends_on and p.field_type = 'select' and p.id <> new.id
    ) then
      raise exception 'A field can only depend on another dropdown (choose one).';
    end if;
  else
    new.option_parents := '{}'::jsonb;
  end if;
  -- The approval fields (owner, Dec 17): always a visible dropdown, with
  -- "Approved" and "Go without approval" kept as they are (scheduling depends
  -- on them); no connected options or Other. Not applicable may be allowed
  -- (0082) and then counts like Approved.
  if new.key in ('bu_approval', 'lead_approval') then
    if new.field_type <> 'select' or not new.active then
      raise exception 'The approval fields stay visible dropdowns.';
    end if;
    if not (new.options ? 'Approved' and new.options ? 'Go without approval') then
      raise exception '"Approved" and "Go without approval" can''t be removed or renamed.';
    end if;
    new.depends_on := null;
    new.option_parents := '{}'::jsonb;
    new.allow_other := false;
  end if;
  -- Artwork Copy Status (owner, Dec 17): a visible dropdown shown in the
  -- Design box; design_options = its options that allow filing a design
  -- request or using a template (kept to options that still exist).
  if new.key = 'copy_status' then
    if new.field_type <> 'select' or not new.active then
      raise exception 'Artwork Copy Status stays a visible dropdown.';
    end if;
    new.depends_on := null;
    new.option_parents := '{}'::jsonb;
    new.allow_other := false;
    new.allow_na := false;
  end if;
  -- SocMed Copy Status (owner, Dec 17): a visible dropdown; "Not started"
  -- drives the 7-working-day reminder and "Approved" is needed before
  -- Scheduled / Published, so both stay.
  if new.key = 'socmed_status' then
    if new.field_type <> 'select' or not new.active then
      raise exception 'SocMed Copy Status stays a visible dropdown.';
    end if;
    if not (new.options ? 'Not started' and new.options ? 'Approved') then
      raise exception '"Not started" and "Approved" can''t be removed or renamed.';
    end if;
    new.depends_on := null;
    new.option_parents := '{}'::jsonb;
    new.allow_other := false;
    new.allow_na := false;
  end if;
  new.design_options := coalesce((
    select jsonb_agg(x) from jsonb_array_elements_text(new.design_options) x where new.options ? x
  ), '[]'::jsonb);
  if new.key <> 'copy_status' then
    new.design_options := '[]'::jsonb;
  end if;
  return new;
end;
$$;

insert into public.social_fields (key, label, field_type, options, sort_order)
select 'socmed_status', 'SocMed Copy Status', 'select',
  '["Not started", "In progress", "For review", "For revision", "Approved"]'::jsonb, 55
where not exists (select 1 from public.social_fields where key = 'socmed_status');

alter table public.social_posts disable trigger social_posts_log;
alter table public.social_posts disable trigger social_posts_touch;
update public.social_posts
set fields = coalesce(fields, '{}'::jsonb) || jsonb_build_object(
  'socmed_status', case when status in ('scheduled', 'published') then 'Approved' else 'Not started' end)
where not (coalesce(fields, '{}'::jsonb) ? 'socmed_status');
alter table public.social_posts enable trigger social_posts_log;
alter table public.social_posts enable trigger social_posts_touch;

create or replace function public.social_fields_keep_approvals()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if old.key in ('bu_approval', 'lead_approval', 'copy_status', 'socmed_status') then
    raise exception 'This field can''t be deleted (the planner depends on it).';
  end if;
  return old;
end;
$$;

create or replace function public.social_posts_approvals_gate()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.status in ('scheduled', 'published')
     and (tg_op = 'INSERT' or old.status is distinct from new.status) then
    if not (coalesce(new.fields ->> 'bu_approval', '') in ('Approved', 'Go without approval', 'N/A')
            and coalesce(new.fields ->> 'lead_approval', '') in ('Approved', 'Go without approval', 'N/A')) then
      raise exception 'Both approvals (BU and Marketing Lead) must be Approved, Go without approval or Not applicable before the post can be Scheduled or Published.'
        using errcode = 'P0001';
    end if;
    if coalesce(new.fields ->> 'socmed_status', '') <> 'Approved' then
      raise exception 'SocMed Copy Status must be Approved before the post can be Scheduled or Published.'
        using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;

alter table public.notification_subscriptions drop constraint notification_subscriptions_topic_check;
alter table public.notification_subscriptions add constraint notification_subscriptions_topic_check
  check (topic in ('planner_reminders', 'planner_socmed_copy'));
insert into public.notification_subscriptions (user_id, topic)
select user_id, 'planner_socmed_copy' from public.notification_subscriptions where topic = 'planner_reminders'
on conflict do nothing;
