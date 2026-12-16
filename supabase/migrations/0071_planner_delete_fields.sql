-- Social Media Planner (owner, Dec 16): the team can delete a post-form field
-- that no post has answered (the app checks; fields with answers are hidden
-- instead so old answers stay).

create policy "Team deletes planner fields" on public.social_fields
  for delete to authenticated using (public.is_staff());
grant delete on public.social_fields to authenticated;
