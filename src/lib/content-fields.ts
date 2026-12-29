// The content request form's questions (owner, Dec 29): every built-in
// question with its default wording. Hub settings → Request form lists them
// all by section and saves changed wording in content_fixed_fields; the form
// reads the result. The app relies on each of them, so they can be reworded
// but not removed. Campaign, Sub-campaign, Industry and Service are the
// Marketing Planner's fields: their wording and choices are edited there.

export type ContentFormSection = "about" | "request" | "abm" | "approval";
export const CONTENT_FORM_SECTIONS: { key: ContentFormSection; title: string }[] = [
  { key: "about", title: "About you" },
  { key: "request", title: "Your request" },
  { key: "abm", title: "Account-Based Marketing" },
  { key: "approval", title: "Approval" },
];

// fixed = wording editable here; planner = a Marketing Planner field; list =
// wording here plus a choice list (content_form_options); asset = choices in
// Hub settings → General; note = a paragraph shown on the form, not a question.
export type ContentFieldKind = "fixed" | "planner" | "list" | "asset" | "note";

export type ContentFieldDef = {
  key: string;
  section: ContentFormSection;
  label: string;
  help: string;
  kind: ContentFieldKind;
  // The planner field key or the content_form_options list key.
  source?: string;
  optional?: boolean;
};

export const CONTENT_FIELDS: ContentFieldDef[] = [
  {
    key: "form_intro",
    section: "about",
    label: "Form introduction",
    help: "Tell the content writer what you need. The person who submits the request is the main point of contact for it. Fields marked * are required; type N/A where something doesn't apply.",
    kind: "note",
  },
  { key: "requester_name", section: "about", label: "Name", help: "", kind: "fixed" },
  { key: "email", section: "about", label: "Email", help: "", kind: "fixed" },
  { key: "team_id", section: "about", label: "Business Unit", help: "", kind: "fixed" },
  {
    key: "marketing_initiated",
    section: "about",
    label: "Marketing initiated",
    help: "Tick this for content Marketing is creating on its own, with no one requesting it. The request then shows as Marketing initiated instead of “Requested by”.",
    kind: "fixed",
    optional: true,
  },
  {
    key: "title",
    section: "request",
    label: "Request Title",
    help: 'A short name for what you need, e.g. "Blog: AI in banking".',
    kind: "fixed",
  },
  { key: "campaign", section: "request", label: "Campaign", help: "", kind: "planner", source: "campaign" },
  { key: "sub_campaign", section: "request", label: "Sub-campaign", help: "", kind: "planner", source: "sub_campaign" },
  {
    key: "campaign_notes",
    section: "request",
    label: "Campaign remarks or notes",
    help: "For example the event name or award name.",
    kind: "fixed",
    optional: true,
  },
  { key: "is_deal", section: "request", label: "Is this request associated with a deal?", help: "", kind: "fixed" },
  { key: "deal_name", section: "request", label: "Deal Name Associated", help: "", kind: "fixed" },
  { key: "deal_size", section: "request", label: "Deal Size Associated (PHP)", help: "", kind: "fixed" },
  { key: "asset_type", section: "request", label: "Asset type", help: "", kind: "asset" },
  {
    key: "objectives",
    section: "request",
    label: "Purpose and objective",
    help: "What is this content for, and what should it achieve?",
    kind: "fixed",
  },
  { key: "audience", section: "request", label: "Target audience", help: "", kind: "fixed" },
  { key: "industry", section: "request", label: "Industry", help: "", kind: "planner", source: "industry" },
  {
    key: "services",
    section: "request",
    label: "Service",
    help: "Tick all that apply.",
    kind: "planner",
    source: "service",
  },
  {
    key: "channels",
    section: "request",
    label: "Channel/s where the content will be released",
    help: "Tick all that apply.",
    kind: "list",
    source: "channel",
  },
  {
    key: "draft_format",
    section: "request",
    label: "What's the expected format of the draft?",
    help: "",
    kind: "list",
    source: "draft_format",
  },
  {
    key: "word_count",
    section: "request",
    label: "Any word or character count requirements or limitations?",
    help: "Type N/A if none.",
    kind: "fixed",
  },
  {
    key: "draft_link",
    section: "request",
    label: "Link to draft for review",
    help: "Type N/A if you're requesting new content.",
    kind: "fixed",
  },
  {
    key: "template_link",
    section: "request",
    label: "Link to template, if any",
    help: "Type N/A if none.",
    kind: "fixed",
  },
  { key: "content_references", section: "request", label: "Content peg or references", help: "", kind: "fixed" },
  {
    key: "mandatories",
    section: "request",
    label: "Any mandatories, dos and don'ts?",
    help: "Type N/A if none.",
    kind: "fixed",
  },
  {
    key: "notes",
    section: "request",
    label: "Additional notes",
    help: "Give as much context to the project or request as possible.",
    kind: "fixed",
  },
  { key: "needed_by", section: "request", label: "Date Needed", help: "When do you need this by?", kind: "fixed" },
  {
    key: "is_abm",
    section: "abm",
    label: "Is this content requested for Account-Based Marketing (ABM)?",
    help: "",
    kind: "fixed",
  },
  {
    key: "approval_intro",
    section: "approval",
    label: "Section note",
    help: "You, your BU head (when BU approval is needed) and the reviewers you add can review the content and ask for revisions. The Main approver's approval moves it to the next step.",
    kind: "note",
  },
  { key: "bu_head_name", section: "approval", label: "BU head's name", help: "", kind: "fixed" },
  { key: "bu_head_email", section: "approval", label: "BU head's email", help: "", kind: "fixed" },
  { key: "needs_bu_approval", section: "approval", label: "BU approval not needed", help: "", kind: "fixed" },
  {
    key: "reviewers",
    section: "approval",
    label: "Other reviewers",
    help: "People who also need to review the content.",
    kind: "fixed",
    optional: true,
  },
  {
    key: "main_approver",
    section: "approval",
    label: "Main approver",
    help: "The person whose approval moves the content forward. It's your BU head when BU approval is needed; otherwise choose yourself or one of your reviewers.",
    kind: "fixed",
  },
];

export const CONTENT_FIELD_KEYS = new Set(CONTENT_FIELDS.map((f) => f.key));

export type Wording = Record<string, { label: string; help: string }>;

// Defaults with the saved wording on top.
export function toWording(rows: { key: string; label: string; help_text: string | null }[]): Wording {
  const out: Wording = {};
  for (const f of CONTENT_FIELDS) out[f.key] = { label: f.label, help: f.help };
  for (const r of rows) if (out[r.key]) out[r.key] = { label: r.label, help: r.help_text ?? "" };
  return out;
}
