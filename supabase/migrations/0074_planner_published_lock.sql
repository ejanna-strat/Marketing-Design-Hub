-- Social Media Planner (owner, Dec 16):
-- * A published post can't be rescheduled or moved back to Ideas; untick
--   Published first (social_posts_published_lock).
-- * The history says "unpublished" / "unscheduled" when those are taken back
--   (social_posts_log: same as 0068 otherwise).

create or replace function public.social_posts_published_lock()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if old.status = 'published' and new.status = 'published'
     and (new.publish_date is distinct from old.publish_date or new.publish_time is distinct from old.publish_time) then
    raise exception 'This post is published, so its date and time can''t change. Untick Published first.';
  end if;
  if old.status = 'published' and new.status = 'idea' then
    raise exception 'This post is published, so it can''t go back to Ideas. Untick Published first.';
  end if;
  return new;
end;
$$;
drop trigger if exists social_posts_published_lock on public.social_posts;
create trigger social_posts_published_lock
  before update on public.social_posts
  for each row execute function public.social_posts_published_lock();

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
    -- Taking back Published / Scheduled reads as such (owner, Dec 16).
    insert into public.social_post_activity (post_id, actor_id, action, detail)
    values (new.id, actor,
      case when old.status = 'published' and new.status <> 'published' then 'unpublished'
           when old.status = 'scheduled' and new.status in ('planned', 'placeholder') then 'unscheduled'
           else 'status' end,
      new.status::text);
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
