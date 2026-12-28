-- Content request IDs use MCR-YY-NNNN (owner, Dec 28), like Creative Hub's
-- MDR-YY-NNNN; the number starts again at 0001 every year. Requests filed
-- with the earlier CR- prefix get the new one.
create or replace function public.content_requests_code()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  y int := extract(year from (now() at time zone 'Asia/Manila'))::int;
  n int;
begin
  insert into public.content_request_counters (year, last_number) values (y, 1)
  on conflict (year) do update set last_number = public.content_request_counters.last_number + 1
  returning last_number into n;
  new.request_code := 'MCR-' || lpad((y % 100)::text, 2, '0') || '-' || lpad(n::text, 4, '0');
  new.status := 'new_request';
  new.requester_id := auth.uid();
  new.created_at := now();
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function public.content_requests_code() from public, anon, authenticated;

update public.content_requests set request_code = 'M' || request_code where request_code like 'CR-%';
