// Content Hub (owner, Dec 28): the library of marketing content, Account-Based
// Marketing records, and content requests. Shared by the pages, actions and
// the CSV import.

export type ContentStage = "in_progress" | "completed";

export type ContentItem = {
  id: string;
  title: string;
  stage: ContentStage;
  services: string[];
  asset_type: string | null;
  industry: string | null;
  published_on: string | null;
  published_year: number | null;
  page_link: string | null;
  final_link: string | null;
  editable_link: string | null;
  campaign: string | null;
  client: string | null;
  partner: string | null;
  format: string | null;
  award_name: string | null;
  event_name: string | null;
  notes: string | null;
  publicly_available: boolean;
  hidden: boolean;
  writer: string | null;
  approvers: string | null;
  source: string;
  created_at: string;
  updated_at: string;
};

export const ITEM_COLUMNS =
  "id, title, stage, services, asset_type, industry, published_on, published_year, page_link, final_link, editable_link, campaign, client, partner, format, award_name, event_name, notes, publicly_available, hidden, writer, approvers, source, created_at, updated_at";

// The note on hidden items (owner, Dec 28).
export const HIDDEN_NOTE = "Not publicly available, but can be shared externally.";

// The year an item counts under: its date, else the year alone.
export const itemYear = (i: Pick<ContentItem, "published_on" | "published_year">) =>
  i.published_on ? Number(i.published_on.slice(0, 4)) : i.published_year;

// Everything shown in the library table is searchable (owner, Dec 28: like
// the Design Pipeline). Every word must match somewhere.
export function itemSearchText(i: ContentItem): string {
  return [
    i.title,
    i.services.join(" "),
    i.asset_type,
    i.industry,
    itemYear(i),
    i.campaign,
    i.client,
    i.partner,
    i.format,
    i.award_name,
    i.event_name,
    i.notes,
    i.page_link,
    i.final_link,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

export const searchWords = (q: string) => q.toLowerCase().split(/\s+/).filter(Boolean);

// Account-Based Marketing (owner, Dec 28) ---------------------------------------

export const ABM_CHANNELS = [
  { value: "email", label: "Email" },
  { value: "meeting", label: "Meeting / presentation" },
  { value: "linkedin", label: "LinkedIn message" },
  { value: "event", label: "Event" },
  { value: "proposal", label: "Proposal" },
  { value: "other", label: "Other" },
] as const;
export type AbmChannel = (typeof ABM_CHANNELS)[number]["value"];
export const abmChannelLabel = (v: string) => ABM_CHANNELS.find((c) => c.value === v)?.label ?? v;

export type Stakeholder = { name: string; role: string };
export type AbmRecord = {
  id: string;
  item_id: string;
  account: string;
  stakeholders: Stakeholder[];
  channel: AbmChannel;
  used_on: string | null;
  sent_by: string | null;
  notes: string | null;
  created_by: string;
  created_at: string;
};

// Content requests --------------------------------------------------------------
// Fields and choices follow the content writer's Google Form (owner, Dec 28),
// for her to check on staging. "Social media caption" is left out: social
// posts go through the planner and the future Social Requests space.

export const CAMPAIGN_ALIGNMENT = [
  "Corporate brand (Umbrella campaigns)",
  "Software Services",
  "QA",
  "Cloud",
  "Data",
  "AI",
  "Employer branding",
  "Internal",
  "ABM",
];

export const CONTENT_REQUEST_TYPES = [
  "Proofread/copy edit existing work",
  "Blog",
  "Whitepaper",
  "EDM",
  "Case study (PDF and webpage draft)",
  "Client success story (slide)",
  "PR/News article",
  "Video script",
  "Wireframe/new webpage draft",
  "Industry Research",
  "Account Research",
];

export const CONTENT_CHANNELS = [
  "Facebook",
  "Instagram",
  "LinkedIn",
  "TikTok",
  "X (Twitter)",
  "YouTube",
  "Email",
  "Website blog",
  "Website (existing/new webpage)",
  "Print",
  "PDF attachment",
];

export const DRAFT_FORMATS = ["Google Docs", "Google Slides", "Google Sheets"];

// Statuses from the business plan; the workflow that moves them comes later.
export const CONTENT_STATUS_LABELS: Record<string, string> = {
  new_request: "New request",
  confirmed: "Confirmed",
  in_progress: "In progress",
  for_approval: "For approval",
  revisions: "Revisions",
  approved: "Approved",
  completed: "Completed",
  on_hold: "Hold",
  cancelled: "Canceled",
};

export type Reviewer = { name: string; email: string };

export type ContentRequest = {
  id: string;
  request_code: string;
  requester_id: string;
  requester_name: string;
  requester_email: string;
  team_id: string | null;
  campaigns: string[];
  request_type: string;
  objectives: string;
  audience: string;
  channels: string[];
  draft_format: string;
  word_count: string;
  draft_link: string;
  template_link: string;
  content_references: string;
  mandatories: string;
  notes: string;
  needed_by: string;
  needs_bu_approval: boolean;
  bu_head_name: string | null;
  bu_head_email: string | null;
  reviewers: Reviewer[];
  status: string;
  created_at: string;
};

export const REQUEST_COLUMNS =
  "id, request_code, requester_id, requester_name, requester_email, team_id, campaigns, request_type, objectives, audience, channels, draft_format, word_count, draft_link, template_link, content_references, mandatories, notes, needed_by, needs_bu_approval, bu_head_name, bu_head_email, reviewers, status, created_at";

// "Other: …" answers, like the planner's.
export const OTHER = "Other: ";
export const isOtherAnswer = (v: string) => v.startsWith(OTHER);

export const isHttp = (v: string) => /^https?:\/\/\S+$/i.test(v.trim());
