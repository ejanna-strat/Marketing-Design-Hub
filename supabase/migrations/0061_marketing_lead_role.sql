-- Release 2 part B (owner, Dec 14): the Marketing Lead tag. Super Admins give
-- it; Marketing Leads approve or decline RUSH requests. The rules that use it
-- come in 0062 (a new enum value can't be used in the migration that adds it).
alter type public.app_role add value if not exists 'marketing_lead' after 'admin';
