-- Release 2 (owner, Dec 14): a fourth review round, "For review – V4", for
-- tiers with 3 revision rounds (Tiers 4 and 5). The rules that use it come
-- in 0059 (a new enum value can't be used in the migration that adds it).
alter type public.request_status add value if not exists 'for_review_v4' after 'for_review_v3';

alter table public.requests drop constraint requests_review_round_check;
alter table public.requests add constraint requests_review_round_check check (review_round between 0 and 4);
