-- Planner approvals: "Not applicable" (owner, Dec 17). Some posts need no BU
-- approval, so an approval field may allow Not applicable (Settings), saved
-- as "N/A" like other fields; it lets the post be Scheduled or Published like
-- Approved. Same functions as 0081 otherwise.

create or replace function public.social_posts_approvals_gate()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.status in ('scheduled', 'published')
     and (tg_op = 'INSERT' or old.status is distinct from new.status)
     and not (coalesce(new.fields ->> 'bu_approval', '') in ('Approved', 'Go without approval', 'N/A')
              and coalesce(new.fields ->> 'lead_approval', '') in ('Approved', 'Go without approval', 'N/A')) then
    raise exception 'Both approvals (BU and Marketing Lead) must be Approved, Go without approval or Not applicable before the post can be Scheduled or Published.'
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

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
  return new;
end;
$$;
