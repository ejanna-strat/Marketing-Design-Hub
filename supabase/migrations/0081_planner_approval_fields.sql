-- Planner approvals as fields (owner, Dec 17): the two approvals from 0080
-- become post-form fields (social_fields keys bu_approval / lead_approval,
-- dropdowns placed just before Notes), so their label, description and
-- options are edited in Planner Settings like Platforms. "Approved" and
-- "Go without approval" can't be removed or renamed, the fields can't be
-- hidden or deleted, and the answers live in social_posts.fields. The notes
-- stay columns. Existing answers move over (without touching who / when or
-- the history), then the old columns go.

insert into public.social_fields (key, label, help_text, field_type, options, sort_order)
select v.key, v.label, v.help, 'select',
  '["Approved", "Pending approval", "Asked for revisions", "Go without approval"]'::jsonb,
  coalesce((select sort_order from public.social_fields where key = 'notes'), 1000) - v.before
from (values
  ('bu_approval', 'Final Content Approval (Business Unit)', 'Is the content to be promoted already approved by the BU?', 2),
  ('lead_approval', 'Marketing Lead''s Final GO', 'Has the Marketing Lead already given final approval to post this?', 1)
) as v(key, label, help, before)
where not exists (select 1 from public.social_fields f where f.key = v.key);

alter table public.social_posts disable trigger social_posts_log;
alter table public.social_posts disable trigger social_posts_touch;
update public.social_posts
set fields = coalesce(fields, '{}'::jsonb) || jsonb_strip_nulls(jsonb_build_object(
  'bu_approval', case bu_approval when 'approved' then 'Approved' when 'pending' then 'Pending approval'
    when 'revisions' then 'Asked for revisions' when 'go_without' then 'Go without approval' end,
  'lead_approval', case lead_approval when 'approved' then 'Approved' when 'pending' then 'Pending approval'
    when 'revisions' then 'Asked for revisions' when 'go_without' then 'Go without approval' end))
where bu_approval is not null or lead_approval is not null;
alter table public.social_posts enable trigger social_posts_log;
alter table public.social_posts enable trigger social_posts_touch;

alter table public.social_posts drop constraint social_posts_go_without_note;
alter table public.social_posts drop column bu_approval, drop column lead_approval;
alter table public.social_posts add constraint social_posts_go_without_note check (
  (fields ->> 'bu_approval' is distinct from 'Go without approval' or nullif(btrim(bu_approval_note), '') is not null)
  and (fields ->> 'lead_approval' is distinct from 'Go without approval' or nullif(btrim(lead_approval_note), '') is not null)
);

create or replace function public.social_posts_approvals_gate()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.status in ('scheduled', 'published')
     and (tg_op = 'INSERT' or old.status is distinct from new.status)
     and not (coalesce(new.fields ->> 'bu_approval', '') in ('Approved', 'Go without approval')
              and coalesce(new.fields ->> 'lead_approval', '') in ('Approved', 'Go without approval')) then
    raise exception 'Both approvals (BU and Marketing Lead) must be Approved or Go without approval before the post can be Scheduled or Published.'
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
  -- on them); no connected options, Other or Not applicable.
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
    new.allow_na := false;
  end if;
  return new;
end;
$$;

create or replace function public.social_fields_keep_approvals()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if old.key in ('bu_approval', 'lead_approval') then
    raise exception 'The approval fields can''t be deleted.';
  end if;
  return old;
end;
$$;

create trigger social_fields_keep_approvals
  before delete on public.social_fields
  for each row execute function public.social_fields_keep_approvals();

create or replace function public.social_posts_log()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  code text;
  k text;
begin
  if tg_op = 'INSERT' then
    insert into public.social_post_activity (post_id, actor_id, action, detail)
    values (new.id, actor, case when new.status = 'idea' then 'added_idea' else 'added' end,
            case when new.publish_date is null then null else new.publish_date::text end);
    return null;
  end if;

  if new.publish_date is distinct from old.publish_date or new.publish_time is distinct from old.publish_time then
    insert into public.social_post_activity (post_id, actor_id, action, detail)
    values (new.id, actor,
      case when new.publish_date is null then 'moved_to_ideas'
           when old.publish_date is null then 'plotted'
           else 'rescheduled' end,
      case when new.publish_date is null then null
           else new.publish_date::text || coalesce(' ' || to_char(new.publish_time, 'HH24:MI'), '') end);
  end if;
  if new.status is distinct from old.status and new.status <> 'idea' and old.status <> 'idea'
     or (new.status in ('scheduled', 'published') and old.status = 'idea') then
    -- Taking back Published / Scheduled reads as such (owner, Dec 16).
    insert into public.social_post_activity (post_id, actor_id, action, detail)
    values (new.id, actor,
      case when old.status = 'published' and new.status <> 'published' then 'unpublished'
           when old.status = 'scheduled' and new.status in ('planned', 'placeholder') then 'unscheduled'
           else 'status' end,
      new.status::text);
  end if;
  -- Every edit is logged (owner, Dec 17): the title, and each field whose
  -- answer changed, with the answer before and after.
  if new.title is distinct from old.title then
    insert into public.social_post_activity (post_id, actor_id, action, detail)
    values (new.id, actor, 'title', jsonb_build_object('from', old.title, 'to', new.title)::text);
  end if;
  if new.fields is distinct from old.fields then
    for k in
      select key from jsonb_each(coalesce(old.fields, '{}'::jsonb))
      union
      select key from jsonb_each(coalesce(new.fields, '{}'::jsonb))
      order by 1
    loop
      if (old.fields -> k) is distinct from (new.fields -> k) then
        insert into public.social_post_activity (post_id, actor_id, action, detail)
        values (new.id, actor, 'field',
          jsonb_build_object('key', k, 'from', old.fields -> k, 'to', new.fields -> k)::text);
      end if;
    end loop;
  end if;
  if new.content_finalized is distinct from old.content_finalized then
    insert into public.social_post_activity (post_id, actor_id, action)
    values (new.id, actor, case when new.content_finalized then 'content_done' else 'content_reopened' end);
  end if;
  if new.design_request_id is distinct from old.design_request_id then
    select request_code into code from public.requests where id = coalesce(new.design_request_id, old.design_request_id);
    insert into public.social_post_activity (post_id, actor_id, action, detail)
    values (new.id, actor, case when new.design_request_id is null then 'request_unlinked' else 'request_linked' end, code);
  end if;
  if new.design_template is distinct from old.design_template then
    insert into public.social_post_activity (post_id, actor_id, action)
    values (new.id, actor, case when new.design_template then 'template_on' else 'template_off' end);
  end if;
  if new.design_template and new.template_status is distinct from old.template_status and old.design_template then
    insert into public.social_post_activity (post_id, actor_id, action, detail)
    values (new.id, actor, 'template_status', new.template_status);
  end if;
  if new.design_links is distinct from old.design_links then
    insert into public.social_post_activity (post_id, actor_id, action)
    values (new.id, actor, 'design_links');
  end if;
  if new.published_links is distinct from old.published_links then
    insert into public.social_post_activity (post_id, actor_id, action)
    values (new.id, actor, 'links');
  end if;
  -- One link per platform (owner, Dec 17).
  if new.platform_links is distinct from old.platform_links then
    for k in
      select key from jsonb_each(old.platform_links)
      union
      select key from jsonb_each(new.platform_links)
      order by 1
    loop
      if (old.platform_links -> k) is distinct from (new.platform_links -> k) then
        insert into public.social_post_activity (post_id, actor_id, action, detail)
        values (new.id, actor, 'platform_link',
          jsonb_build_object('platform', k, 'from', old.platform_links ->> k, 'to', new.platform_links ->> k)::text);
      end if;
    end loop;
  end if;
  -- Approval notes (owner, Dec 17); the approvals themselves are fields and
  -- are logged with the other fields above.
  if new.bu_approval_note is distinct from old.bu_approval_note and new.bu_approval_note is not null then
    insert into public.social_post_activity (post_id, actor_id, action, detail)
    values (new.id, actor, 'approval_note', jsonb_build_object('key', 'bu_approval', 'note', new.bu_approval_note)::text);
  end if;
  if new.lead_approval_note is distinct from old.lead_approval_note and new.lead_approval_note is not null then
    insert into public.social_post_activity (post_id, actor_id, action, detail)
    values (new.id, actor, 'approval_note', jsonb_build_object('key', 'lead_approval', 'note', new.lead_approval_note)::text);
  end if;
  return null;
end;
$$;
