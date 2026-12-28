-- Content Hub (owner, Dec 28): the request form asks for the asset type (its
-- revision rounds come from Hub settings → Revision rounds), and each asset
-- type can be shown to requesters outside Marketing or kept Marketing-only
-- (e.g. Ad Hoc, Webinar). Marketing always sees every active type.
alter table public.content_requests
  add column asset_type text check (char_length(asset_type) <= 60);
alter table public.content_asset_types
  add column requester_visible boolean not null default true;
update public.content_asset_types set requester_visible = false where name in ('Ad Hoc', 'Webinar');
