-- FAQs per hub (owner, Dec 28): Creative Hub's home page and the Content Hub's
-- home page each show their own list. Same editors (Settings → Access → FAQs).
alter table public.faqs
  add column hub text not null default 'creative' check (hub in ('creative', 'content'));
create index faqs_hub_position_idx on public.faqs (hub, position);
