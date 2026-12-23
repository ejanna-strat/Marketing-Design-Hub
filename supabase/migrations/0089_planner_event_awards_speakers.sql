-- External company events (owner, Dec 23): optional award(s) received when
-- Awardee is ticked, and speaker name(s) when Speaker is ticked.

alter table public.social_dates
  add column event_awards text check (char_length(event_awards) <= 1000),
  add column event_speakers text check (char_length(event_speakers) <= 1000);

alter table public.social_dates
  add constraint social_dates_awards_speakers_events_only check (
    event_type is not null or (event_awards is null and event_speakers is null)
  );

comment on column public.social_dates.event_awards is 'External company events: award(s) received (owner, Dec 23).';
comment on column public.social_dates.event_speakers is 'External company events: speaker name(s) (owner, Dec 23).';
