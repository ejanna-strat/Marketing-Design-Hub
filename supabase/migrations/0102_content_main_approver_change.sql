-- Content review (owner, Dec 29): when the Main approver changes while the
-- content is for review and the new Main approver has already approved this
-- round, their approval counts: it's marked as the Main approver's and the
-- content moves on (Draft approved / Final output approved). Requests already
-- in that state are moved on now.

create or replace function public.content_requests_main_changed()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if public.content_is_review(new.status) and exists (
    select 1 from public.content_approvals a
    where a.request_id = new.id and a.round = new.review_round
      and lower(a.approver_email) = lower(new.main_approver_email)
  ) then
    update public.content_approvals set is_main = true
    where request_id = new.id and round = new.review_round
      and lower(approver_email) = lower(new.main_approver_email);
    perform public.content_set_status(
      new.id, case public.content_review_stage(new.status) when 'final' then 'final_approved' else 'draft_approved' end);
  end if;
  return null;
end;
$$;
revoke execute on function public.content_requests_main_changed() from public, anon, authenticated;
create trigger content_requests_main_changed after update of main_approver_email on public.content_requests
  for each row when (new.main_approver_email is distinct from old.main_approver_email)
  execute function public.content_requests_main_changed();

do $$
declare
  r record;
begin
  for r in
    select c.id, c.status from public.content_requests c
    where public.content_is_review(c.status) and exists (
      select 1 from public.content_approvals a
      where a.request_id = c.id and a.round = c.review_round
        and lower(a.approver_email) = lower(c.main_approver_email))
  loop
    update public.content_approvals a set is_main = true
    from public.content_requests c
    where c.id = r.id and a.request_id = c.id and a.round = c.review_round
      and lower(a.approver_email) = lower(c.main_approver_email);
    perform public.content_set_status(
      r.id, case public.content_review_stage(r.status) when 'final' then 'final_approved' else 'draft_approved' end);
  end loop;
end $$;
