-- Participation on external company events (owner, Dec 23): Sponsor,
-- Attendee, Awardee, Speaker and "Other: …" (several allowed, required in the
-- app). Optional details: the type of sponsorship (Sponsor) and how many
-- attended plus their names and teams (Attendee).

alter table public.social_dates
  add column event_participation text[] check (cardinality(event_participation) <= 10),
  add column event_sponsorship text check (char_length(event_sponsorship) <= 200),
  add column event_attendee_count int check (event_attendee_count between 0 and 10000),
  add column event_attendees text check (char_length(event_attendees) <= 2000);

alter table public.social_dates
  add constraint social_dates_participation_events_only check (
    event_type is not null or (
      event_participation is null and event_sponsorship is null
      and event_attendee_count is null and event_attendees is null
    )
  );

comment on column public.social_dates.event_participation is
  'External company events: sponsor / attendee / awardee / speaker / "Other: …" (owner, Dec 23).';
comment on column public.social_dates.event_attendees is
  'External company events: attendee names and teams (owner, Dec 23).';
