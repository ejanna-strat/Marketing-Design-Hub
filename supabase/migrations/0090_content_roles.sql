-- Content Hub (owner, Dec 28): two new tags in Settings → Members.
--   content_writer: the Content Hub's writer (Sid); given together with a
--     Marketing tag (Admin etc.), so it adds rights but doesn't make someone
--     Marketing staff by itself.
--   sales: Sales team members; they see and add Account-Based Marketing
--     records on library entries. Not Marketing staff.
-- The rules that use them come in 0091 (a new enum value can't be used in
-- the migration that adds it).
alter type public.app_role add value if not exists 'content_writer' after 'designer';
alter type public.app_role add value if not exists 'sales' after 'content_writer';
