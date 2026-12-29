-- Library items (owner, Dec 29): a YouTube link next to the page (website)
-- link, and items made from completed requests get the writer (who accepted
-- the request) and approvers (who approved the final output, else the Main
-- approver). Items already made from requests are filled in now.

alter table public.content_items
  add column youtube_link text check (char_length(youtube_link) <= 1000);

update public.content_items i set
  youtube_link = r.youtube_link,
  page_link = case when r.website_link is not null then r.website_link
                   when i.page_link = r.youtube_link then null else i.page_link end
from public.content_requests r
where r.id = i.request_id and (r.youtube_link is not null or r.website_link is not null);

update public.content_items i set
  writer = coalesce(i.writer, (select p.full_name from public.profiles p where p.id = r.confirmed_by)),
  approvers = coalesce(i.approvers, (
    select string_agg(distinct a.approver_name, ', ') from public.content_approvals a
    where a.request_id = r.id and a.stage = 'final'
  ), r.main_approver_name)
from public.content_requests r
where r.id = i.request_id;
