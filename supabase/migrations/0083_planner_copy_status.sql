-- Planner: Artwork Copy Status (owner, Dec 17) replaces the "Content
-- finalized" tick. It's a post-form field (key copy_status) shown in the
-- Design box, edited in Planner Settings like the others; each option can
-- allow filing a design request / using a template (design_options).
-- Not started · In progress · For review · Approved; For review and Approved
-- allow it to start. Posts with Content finalized ticked become Approved
-- (without touching who / when or the history). content_finalized stays as a
-- column but the app no longer uses it. The field can't be hidden or deleted.

alter table public.social_fields
  add column design_options jsonb not null default '[]'::jsonb
  constraint social_fields_design_options_check check (jsonb_typeof(design_options) = 'array');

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
  new.design_options := coalesce((
    select jsonb_agg(x) from jsonb_array_elements_text(new.design_options) x where new.options ? x
  ), '[]'::jsonb);
  if new.key <> 'copy_status' then
    new.design_options := '[]'::jsonb;
  end if;
  return new;
end;
$$;

insert into public.social_fields (key, label, field_type, options, design_options, sort_order)
select 'copy_status', 'Artwork Copy Status', 'select',
  '["Not started", "In progress", "For review", "Approved"]'::jsonb,
  '["For review", "Approved"]'::jsonb,
  coalesce((select max(sort_order) from public.social_fields), 0) + 10
where not exists (select 1 from public.social_fields where key = 'copy_status');

alter table public.social_posts disable trigger social_posts_log;
alter table public.social_posts disable trigger social_posts_touch;
update public.social_posts
set fields = coalesce(fields, '{}'::jsonb) || '{"copy_status": "Approved"}'::jsonb
where content_finalized and not (coalesce(fields, '{}'::jsonb) ? 'copy_status');
alter table public.social_posts enable trigger social_posts_log;
alter table public.social_posts enable trigger social_posts_touch;

create or replace function public.social_fields_keep_approvals()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if old.key in ('bu_approval', 'lead_approval', 'copy_status') then
    raise exception 'This field can''t be deleted (the planner depends on it).';
  end if;
  return old;
end;
$$;
