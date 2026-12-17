-- Planner approvals (owner, Dec 17): every post and idea carries
--   bu_approval   = Final Content Approval (Business Unit)
--   lead_approval = Marketing Lead's Final GO
-- each approved / pending / revisions (Asked for revisions) / go_without
-- (Go without approval; a note saying why is required). Null = not set yet.
-- A post can't become Scheduled or Published (insert or status change) until
-- both are approved or go_without (social_posts_approvals_gate). Changes are
-- logged ('approval', detail JSON kind / from / to / note). social_posts_log
-- is otherwise as in 0078.

alter table public.social_posts
  add column bu_approval text
    constraint social_posts_bu_approval_check check (bu_approval in ('approved', 'pending', 'revisions', 'go_without')),
  add column bu_approval_note text
    constraint social_posts_bu_approval_note_length check (char_length(bu_approval_note) <= 500),
  add column lead_approval text
    constraint social_posts_lead_approval_check check (lead_approval in ('approved', 'pending', 'revisions', 'go_without')),
  add column lead_approval_note text
    constraint social_posts_lead_approval_note_length check (char_length(lead_approval_note) <= 500),
  add constraint social_posts_go_without_note check (
    (bu_approval is distinct from 'go_without' or nullif(btrim(bu_approval_note), '') is not null)
    and (lead_approval is distinct from 'go_without' or nullif(btrim(lead_approval_note), '') is not null)
  );

create or replace function public.social_posts_approvals_gate()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.status in ('scheduled', 'published')
     and (tg_op = 'INSERT' or old.status is distinct from new.status)
     and not (coalesce(new.bu_approval, '') in ('approved', 'go_without')
              and coalesce(new.lead_approval, '') in ('approved', 'go_without')) then
    raise exception 'Both approvals (BU and Marketing Lead) must be Approved or Go without approval before the post can be Scheduled or Published.'
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger social_posts_approvals_gate
  before insert or update on public.social_posts
  for each row execute function public.social_posts_approvals_gate();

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
  -- Approvals (owner, Dec 17): the BU's final content approval and the
  -- Marketing Lead's final GO, with the note.
  if new.bu_approval is distinct from old.bu_approval or new.bu_approval_note is distinct from old.bu_approval_note then
    insert into public.social_post_activity (post_id, actor_id, action, detail)
    values (new.id, actor, 'approval',
      jsonb_build_object('kind', 'bu', 'from', old.bu_approval, 'to', new.bu_approval, 'note', new.bu_approval_note)::text);
  end if;
  if new.lead_approval is distinct from old.lead_approval or new.lead_approval_note is distinct from old.lead_approval_note then
    insert into public.social_post_activity (post_id, actor_id, action, detail)
    values (new.id, actor, 'approval',
      jsonb_build_object('kind', 'lead', 'from', old.lead_approval, 'to', new.lead_approval, 'note', new.lead_approval_note)::text);
  end if;
  return null;
end;
$$;
