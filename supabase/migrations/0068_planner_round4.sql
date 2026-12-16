-- Social Media Planner, round 4 (owner, Dec 16).
--
-- * template_status: a design made from a template is Not started (set when
--   Use template is clicked), For review or Ready.
-- * social_fields.allow_other: dropdowns / choices offer "Other: ___".
-- * social_fields.depends_on + option_parents: connected fields, e.g.
--   Sub-campaign shows only the options under the chosen Campaign
--   (option_parents = { "<sub option>": "<campaign option>" }).
-- * social_posts_log: same as 0067, plus template status changes.

alter table public.social_posts
  add column if not exists template_status text
    check (template_status is null or template_status in ('not_started', 'for_review', 'ready'));
update public.social_posts set template_status = 'not_started' where design_template and template_status is null;

alter table public.social_fields
  add column if not exists allow_other boolean not null default false,
  add column if not exists depends_on text,
  add column if not exists option_parents jsonb not null default '{}'::jsonb
    check (jsonb_typeof(option_parents) = 'object');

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
  return new;
end;
$$;

create or replace function public.social_posts_log()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  code text;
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
    insert into public.social_post_activity (post_id, actor_id, action, detail)
    values (new.id, actor, 'status', new.status::text);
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
  return null;
end;
$$;
