-- Planner: a link per platform once a post is published (owner, Dec 17).
-- platform_links = { "<Platforms answer>": "https://…" }; the app shows a box
-- for each ticked platform except Google Chat, saved one at a time from the
-- post details. Changes are logged ('platform_link', detail JSON with the
-- platform and the link before and after). The rest of social_posts_log is
-- as in 0077.

alter table public.social_posts
  add column platform_links jsonb not null default '{}'::jsonb
  constraint social_posts_platform_links_object check (jsonb_typeof(platform_links) = 'object');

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
  return null;
end;
$$;
