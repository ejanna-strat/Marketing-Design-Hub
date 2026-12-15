-- Fixed fields: signed-in people read them; editors change only the wording
-- columns (the key, section and order never change, and rows are never
-- added or removed). Replaces Supabase's default table grants.
revoke all on public.form_fixed_fields from anon, authenticated;
grant select on public.form_fixed_fields to authenticated;
grant update (label, help_text, options, updated_at, updated_by) on public.form_fixed_fields to authenticated;
