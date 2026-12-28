-- Content Hub (Dec 28): the request-code trigger function isn't meant to be
-- called directly (security advisor).
revoke execute on function public.content_requests_code() from public, anon, authenticated;
