-- Social Media Planner (owner, Dec 16): a post can be Cancelled instead of
-- deleted, so it can come back later. It stays on its date (faded) and is
-- left out of reminders and report counts.

alter type public.social_post_status add value if not exists 'cancelled';
