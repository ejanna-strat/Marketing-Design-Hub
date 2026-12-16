-- Social Media Planner (owner, Dec 16): "Not applicable" per field and a
-- description per option.
--
-- * social_fields.allow_na: the post form shows a "Not applicable" tick box
--   (saved as "N/A"), e.g. for holiday posts or executive greetings.
-- * social_fields.option_help: an optional description per option
--   ({ "<option>": "<description>" }), shown in the post form.

alter table public.social_fields
  add column if not exists allow_na boolean not null default false,
  add column if not exists option_help jsonb not null default '{}'::jsonb
    check (jsonb_typeof(option_help) = 'object');
