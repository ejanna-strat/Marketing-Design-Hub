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
  youtube_link: string | null;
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
  // Archived, not deleted (owner, Dec 29); hidden from everyone outside Marketing.
  archived_at: string | null;
  created_at: string;
  updated_at: string;
};

export const ITEM_COLUMNS =
  "id, title, stage, services, asset_type, industry, published_on, published_year, page_link, youtube_link, final_link, editable_link, campaign, client, partner, format, award_name, event_name, notes, publicly_available, hidden, writer, approvers, source, archived_at, created_at, updated_at";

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
    i.youtube_link,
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

// Roles only for now (owner, Dec 29: names held back over data privacy);
// older records may still carry a name, which isn't shown.
export type Stakeholder = { role: string; name?: string };
export type AbmRecord = {
  id: string;
  item_id: string;
  account: string;
  stakeholders: Stakeholder[];
  // Several places on the same date (owner, Dec 29).
  channels: AbmChannel[];
  used_on: string | null;
  sent_by: string | null;
  notes: string | null;
  created_by: string;
  created_at: string;
};

// Content requests --------------------------------------------------------------
// Fields follow the content writer's Google Form (owner, Dec 28), plus Request
// Title, Campaign / Sub-campaign (the planner's lists) with remarks, Industry
// and Service (the planner's lists). The choice lists for request type,
// channels and draft format live in content_form_options (Hub settings →
// Request form). Social posts go through the planner, not here.

// "What's your request?" was dropped (owner, Dec 29): Asset type replaces it.
export const FORM_LISTS = [
  { key: "channel", label: "Channel/s where the content will be released", hint: "Tick all that apply, with Other." },
  { key: "draft_format", label: "Expected format of the draft", hint: "One choice, with Other." },
] as const;
export type FormListKey = (typeof FORM_LISTS)[number]["key"] | "abm_account";

// Statuses (owner, Dec 29: the review flow). Draft rounds: For review – 1st
// Draft → For revisions → Revising → For review – Revisions Applied → … →
// Draft approved; then For review – Final Output (same loop) → Final output
// approved → Completed.
export const CONTENT_STATUS_LABELS: Record<string, string> = {
  new_request: "New request",
  confirmed: "Accepted",
  in_progress: "In progress",
  for_review_draft: "For review – 1st Draft",
  revisions: "For revisions",
  revising: "Revising",
  for_review_applied: "For review – Revisions Applied",
  draft_approved: "Draft approved",
  for_review_final: "For review – Final Output",
  final_approved: "Final output approved",
  completed: "Completed",
  on_hold: "Hold",
  cancelled: "Canceled",
  returned: "Returned",
};

export const CONTENT_STATUS_ORDER = [
  "new_request",
  "confirmed",
  "in_progress",
  "for_review_draft",
  "revisions",
  "revising",
  "for_review_applied",
  "draft_approved",
  "for_review_final",
  "final_approved",
  "on_hold",
  "completed",
  "cancelled",
  "returned",
] as const;
// Requests still moving (owner, Dec 29): the In progress menu and page.
export const MOVING_CONTENT_STATUSES = [
  "confirmed",
  "in_progress",
  "for_review_draft",
  "revisions",
  "revising",
  "for_review_applied",
  "draft_approved",
  "for_review_final",
  "final_approved",
];
export const OPEN_CONTENT_STATUSES = ["new_request", ...MOVING_CONTENT_STATUSES];
// Waiting for the reviewers, and the statuses only the review buttons set.
export const REVIEW_CONTENT_STATUSES = ["for_review_draft", "for_review_applied", "for_review_final"];
export const AUTO_CONTENT_STATUSES = [
  "revisions",
  "revising",
  "for_review_applied",
  "draft_approved",
  "final_approved",
];
// The Review box shows once the content has gone for review (or has revisions).
export const showReview = (req: { review_round: number }, review: { revisions: unknown[] }) =>
  req.review_round > 0 || review.revisions.length > 0;
export const reviewStage = (status: string): "draft" | "final" | null =>
  ["for_review_final", "final_approved"].includes(status)
    ? "final"
    : ["for_review_draft", "for_review_applied", "draft_approved"].includes(status)
      ? "draft"
      : null;
// Content Pipeline views (owner, Dec 29): the left menu's dropdown and the
// page's tabs. "All" = everything but Cancelled / Returned (Inactive Requests).
export const PIPELINE_VIEWS = [
  { key: "new_request", label: "New request" },
  ...MOVING_CONTENT_STATUSES.map((key) => ({ key, label: "" })),
  { key: "all", label: "All" },
].map((v) => ({ ...v, label: v.label || (CONTENT_STATUS_LABELS[v.key] ?? v.key) }));
export type PipelineView = string;
export const INACTIVE_CONTENT_STATUSES = ["cancelled", "returned"];

export const CONTENT_STATUS_STYLES: Record<string, string> = {
  new_request: "bg-sky-100 text-sky-800 dark:bg-sky-900/50 dark:text-sky-200",
  confirmed: "bg-indigo-100 text-indigo-800 dark:bg-indigo-900/50 dark:text-indigo-200",
  in_progress: "bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-200",
  for_review_draft: "bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200",
  revisions: "bg-orange-100 text-orange-800 dark:bg-orange-900/50 dark:text-orange-200",
  revising: "bg-violet-100 text-violet-800 dark:bg-violet-900/50 dark:text-violet-200",
  for_review_applied: "bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200",
  draft_approved: "bg-teal-100 text-teal-800 dark:bg-teal-900/50 dark:text-teal-200",
  for_review_final: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/50 dark:text-yellow-200",
  final_approved: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200",
  on_hold: "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200",
  completed: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200",
  cancelled: "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400",
  returned: "bg-rose-100 text-rose-800 dark:bg-rose-900/50 dark:text-rose-200",
};

// Statuses Marketing can pick in the status dropdown (owner, Dec 29); the
// review buttons set the others. Accepted and Returned come from Accept and
// Return. The order rules (the database checks the same) are in pickBlock().
export const PICKABLE_CONTENT_STATUSES = [
  "confirmed",
  "in_progress",
  "for_review_draft",
  "for_review_final",
  "on_hold",
  "completed",
  "cancelled",
];
// Why a status can't be picked from the current one, or null.
export function pickBlock(from: string, to: string): string | null {
  if (to === "for_review_draft" && !["confirmed", "in_progress", "on_hold"].includes(from)) return "after In progress";
  if (to === "for_review_final" && !["draft_approved", "on_hold"].includes(from)) return "after the draft is approved";
  if (to === "completed" && from !== "final_approved") return "after the final output is approved";
  return null;
}
export const TEMPLATE_STATUS_LABELS: Record<string, string> = {
  not_started: "Not started",
  for_review: "For review",
  ready: "Ready",
};

// Activity log wording (content_request_log.action).
export const LOG_LABELS: Record<string, string> = {
  filed: "Filed the request",
  status: "Changed the status",
  due_date: "Set the due date",
  proposed_due: "Proposed a new Date Needed",
  needed_by: "Changed the Date Needed",
  editable_link: "Changed the editable file links",
  final_link: "Changed the final output links",
  published: "Changed Published",
  website_link: "Changed the website link",
  youtube_link: "Changed the YouTube link",
  design_request: "Linked a design request",
  template: "Changed the design template",
  edited: "Edited the request details",
};

export type Reviewer = { name: string; email: string };

// Editable file / final output links (owner, Dec 29): up to 3 each, like
// Creative Hub's; a name is needed once there are 2 or more.
export type ContentLink = { url: string; label: string };
export const MAX_LINKS = 3;
export const toLinks = (v: unknown): ContentLink[] =>
  Array.isArray(v)
    ? v
        .filter((l): l is ContentLink => !!l && typeof (l as ContentLink).url === "string")
        .map((l) => ({ url: l.url, label: typeof l.label === "string" ? l.label : "" }))
    : [];
// Links before review (owner, Dec 29): the editable file link before any
// review status, the final output link before Completed. The database checks
// the same (content_needs_editable_link / content_needs_final_link).
export const NEEDS_EDITABLE_LINK = [
  "for_review_draft",
  "revisions",
  "revising",
  "for_review_applied",
  "draft_approved",
  "for_review_final",
  "final_approved",
  "completed",
];
export const NEEDS_FINAL_LINK = ["for_review_final", "final_approved", "completed"];
export function linkNeed(status: string, editable: number, final: number): string | null {
  if (NEEDS_EDITABLE_LINK.includes(status) && !editable) return "needs the editable file link";
  if (NEEDS_FINAL_LINK.includes(status) && !final) return "needs the final output link";
  return null;
}

// What a link is called on the page: its name, else "Open link" (one) or "Link N".
export const linkName = (links: ContentLink[], i: number) =>
  links[i]?.label.trim() || (links.length === 1 ? "Open link" : `Link ${i + 1}`);

export type ContentRequest = {
  id: string;
  request_code: string;
  title: string | null;
  campaign: string | null;
  sub_campaign: string | null;
  campaign_notes: string | null;
  industry: string | null;
  services: string[];
  asset_type: string | null;
  requester_id: string;
  requester_name: string;
  requester_email: string;
  team_id: string | null;
  campaigns: string[];
  request_type: string | null;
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
  due_date: string | null;
  return_reason: string | null;
  cancel_reason: string | null;
  proposed_due: string | null;
  proposed_note: string | null;
  date_started: string | null;
  date_completed: string | null;
  editable_link: string | null;
  final_link: string | null;
  editable_links: ContentLink[];
  final_links: ContentLink[];
  dates_settled_at: string | null;
  // The review flow (owner, Dec 29).
  main_approver_name: string | null;
  main_approver_email: string | null;
  review_round: number;
  review_since: string | null;
  final_without_main: boolean;
  published: boolean;
  website_link: string | null;
  youtube_link: string | null;
  design_request_id: string | null;
  design_template_link: string | null;
  template_status: string | null;
  library_item_id: string | null;
  is_deal: boolean | null;
  deal_name: string | null;
  deal_size: number | null;
  is_abm: boolean | null;
  abm_answers: Record<string, string | string[]>;
  // The content writer's own content (owner, Dec 29): no "Requested by".
  marketing_initiated: boolean;
};

// Account-Based Marketing questions (owner, Dec 29), edited in Hub settings.
export type ContentQuestion = {
  id: string;
  label: string;
  help_text: string | null;
  field_type: "short_text" | "long_text" | "single_select" | "multi_select" | "date" | "url";
  options: string[];
  allow_other: boolean;
  required: boolean;
  active: boolean;
};
export const QUESTION_TYPES: Record<ContentQuestion["field_type"], string> = {
  short_text: "Short answer",
  long_text: "Paragraph",
  single_select: "Dropdown (choose one)",
  multi_select: "Choices (tick all that apply)",
  date: "Date",
  url: "Link",
};

export const REQUEST_COLUMNS =
  "id, request_code, title, campaign, sub_campaign, campaign_notes, industry, services, asset_type, requester_id, requester_name, requester_email, team_id, campaigns, request_type, objectives, audience, channels, draft_format, word_count, draft_link, template_link, content_references, mandatories, notes, needed_by, needs_bu_approval, bu_head_name, bu_head_email, reviewers, status, created_at, due_date, return_reason, cancel_reason, proposed_due, proposed_note, date_started, date_completed, editable_link, final_link, editable_links, final_links, dates_settled_at, main_approver_name, main_approver_email, review_round, review_since, final_without_main, published, website_link, youtube_link, design_request_id, design_template_link, template_status, library_item_id, is_deal, deal_name, deal_size, is_abm, abm_answers, marketing_initiated";

// "Other: …" answers and "N/A", like the planner's.
export const OTHER = "Other: ";
export const NA = "N/A";
export const isOtherAnswer = (v: string) => v.startsWith(OTHER);

export const isHttp = (v: string) => /^https?:\/\/\S+$/i.test(v.trim());

// Feedback on content (owner, Dec 28): the same 1–5 stars as Creative Hub's
// feedback, wording adapted. Process only applies to content someone
// requested; Design/Layout can be Not applicable.
export const CONTENT_FEEDBACK = {
  content: {
    heading: "Content",
    question: "How would you rate the overall quality and usefulness of the written content?",
    levels: [
      "The content did not meet the intended purpose and required significant improvement.",
      "The content had several areas that needed improvement.",
      "The content was generally usable but had some areas that could be improved.",
      "The content was effective and met most of the intended needs.",
      "The content was effective, well-written, and served its intended purpose well.",
    ],
  },
  design: {
    heading: "Design / Layout",
    question: "How would you rate the design and layout of the content?",
    levels: [
      "The design and layout did not work for the content and needed significant improvement.",
      "The design and layout had several areas that needed improvement.",
      "The design and layout were generally okay, with some areas that could be improved.",
      "The design and layout were effective, with only minor issues.",
      "The design and layout were effective, well-executed, and made the content easy to use.",
    ],
  },
  process: {
    heading: "Process",
    question:
      "How would you rate your overall experience with the content request process, from submitting the request and communicating with the team to receiving the final content?",
    levels: [
      "The process was difficult or unclear, with significant issues in communication or coordination.",
      "The process had several challenges that affected the experience.",
      "The process was generally okay, with some areas that could be improved.",
      "The process was smooth and easy to navigate, with only minor issues.",
      "The process was smooth, clear, and easy from request to delivery.",
    ],
  },
  comments: {
    heading: "Additional Comments (optional)",
    question:
      "Do you have any feedback or suggestions about the content, its design or the request process? Share what worked well, what could be improved, or anything you'd like the Marketing team to know. You can write your comments in English or Filipino.",
  },
} as const;

export type ContentFeedback = {
  id: string;
  user_id: string;
  content_rating: number;
  design_rating: number | null;
  process_rating: number | null;
  comments: string | null;
  created_at: string;
};

// Who handles content requests (Accept, Return, propose dates): the content
// writer, and Super Admins.
export const canHandleContent = (u: { isContentWriter: boolean; isSuperAdmin: boolean }) =>
  u.isContentWriter || u.isSuperAdmin;

// What a request asks for, for lists: its asset type (or the old request type).
export const requestKind = (r: { asset_type: string | null; request_type: string | null }) =>
  (r.asset_type ?? r.request_type ?? "—").replace(/^Other: /, "");
