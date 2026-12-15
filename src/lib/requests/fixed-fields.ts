import type { Json } from "@/lib/supabase/database.types";

// The New Design Request form's fixed fields (owner, Dec 15): built into the
// form because the app's logic uses them, so they can't be hidden, deleted or
// change type. Their label, help text and option wording are edited in Hub
// settings → Request form (form_fixed_fields); these defaults are used until
// the saved wording loads, or if a row is missing.

export type FixedSection = "requester" | "overview" | "type" | "timeline" | "acknowledgement";

export type FixedField = {
  key: FixedKey;
  section: FixedSection;
  label: string;
  // Help text, with the FAQ codes: **bold**, *italic*, __underline__,
  // [text](https://…). The acknowledgement's also uses "- " bullets.
  help: string | null;
  // Option wording by saved value (Final Approver, deal question).
  options: Record<string, string>;
};

const DEFAULTS = {
  requester_name: { section: "requester", label: "Name", help: null, options: {} },
  email: { section: "requester", label: "Email", help: null, options: {} },
  team_id: { section: "requester", label: "Business Unit", help: null, options: {} },
  final_approver: {
    section: "requester",
    label: "Final Approver of the Design",
    help: "The one person who signs off on the design. Feedback from other stakeholders must be gathered by you and given to us as one unified list.",
    options: { myself: "Myself (same as the requester)", other: "Other" },
  },
  approver_name: { section: "requester", label: "Approver Name", help: null, options: {} },
  approver_email: { section: "requester", label: "Approver Email", help: null, options: {} },
  title: {
    section: "overview",
    label: "Request Title",
    help: 'A short, descriptive title of your request (e.g. "Pitch Deck - GCash", "AICON Event Visual Identity", "Blog Launch: 5 Tips on How to Code")',
    options: {},
  },
  project_overview: {
    section: "overview",
    label: "Project Overview and Background",
    help: "What is this project and why now? A brief background helps the designers understand the context and direction of your request.",
    options: {},
  },
  is_deal: {
    section: "overview",
    label: "Is this design request associated with a deal?",
    help: "Select Yes if this design supports an active sales deal or client opportunity (e.g. a proposal deck or pitch for a prospect). Add the deal name and its estimated size in Philippine pesos.",
    options: { yes: "Yes", no: "None" },
  },
  deal_name: { section: "overview", label: "Deal Name Associated", help: null, options: {} },
  deal_size: { section: "overview", label: "Deal Size Associated (PHP)", help: null, options: {} },
  request_type_id: {
    section: "type",
    label: "Type of Design Request",
    help: "Select one type. Submit a separate request for each additional type, and one request per merchandise item.",
    options: {},
  },
  first_draft_due: {
    section: "timeline",
    label: "First Draft Deadline",
    help: "Select the date when you need the first draft to review. It should be on or before the Final Delivery Deadline, so there's time for revisions.",
    options: {},
  },
  date_needed: {
    section: "timeline",
    label: "Final Delivery Deadline",
    help: "When designers deliver the completed output. Send any final feedback or revisions before this date; after it, the request is marked complete. Turnaround times: see our [SLAs](https://sites.google.com/stratpoint.com/marketing-hub/templates/design-requests/service-level-agreement).",
    options: {},
  },
  bu_head_name: { section: "timeline", label: "BU Head Name", help: null, options: {} },
  bu_head_email: { section: "timeline", label: "BU Head Email", help: null, options: {} },
  acknowledgement: {
    section: "acknowledgement",
    label: "I have read and agree to the above.",
    help: [
      "By submitting this request, I confirm that I have read and agree to the following.",
      "",
      "- **Consolidated feedback.** All feedback is combined into one unified list per stage. I gather input from all stakeholders before sending.",
      "- **Revision cap.** My request includes the maximum number of revision rounds for its tier (see the tier table under Timeline). Further revisions need a new request and re-enter the queue.",
      "- **Scope.** Additional items beyond this request need a separate request. Copy revisions of more than 20% restart the SLA timer for standard campaign items. For decks, expansion of more than 5 slides triggers re-estimation.",
      "- **Follow-ups and auto-closure.** If I do not respond after two follow-ups from the designer, the request is considered complete. Late feedback requires a new submission.",
      "- **Centralized record.** All communications, links and sign-offs are logged in the Creative Hub.",
    ].join("\n"),
    options: {},
  },
} satisfies Record<string, Omit<FixedField, "key">>;

export type FixedKey = keyof typeof DEFAULTS;
export type FixedFields = Record<FixedKey, FixedField>;

export const FIXED_KEYS = Object.keys(DEFAULTS) as FixedKey[];

// What each fixed field is used for, shown in the editor.
export const FIXED_REASONS: Partial<Record<FixedKey, string>> = {
  requester_name: "Saved with the request and used in emails.",
  email: "Filled in from the requester's account; can't be typed.",
  team_id: "Used for reports, and Marketing's rush requests need no BU Head.",
  final_approver: "Sets who approves the design. The two choices stay; only their wording can change.",
  approver_name: "Shown when the approver is someone else.",
  approver_email: "Shown when the approver is someone else.",
  title: "Shown in every list and email.",
  project_overview: "Required on every request.",
  is_deal: "Adds the request to Deal Requests. The two choices stay; only their wording can change.",
  deal_name: "Shown when the request is for a deal.",
  deal_size: "Shown when the request is for a deal. Whole pesos only.",
  request_type_id: "Picks which questions follow. Its choices are the types of request.",
  first_draft_due: "Used for the tier, RUSH and turnaround.",
  date_needed: "Used for the tier, RUSH, reminders and turnaround.",
  bu_head_name: "Asked only on rush requests outside Marketing.",
  bu_head_email: "Asked only on rush requests outside Marketing.",
  acknowledgement: "Requesters must tick this before submitting. The label is the tick box's text.",
};

type Row = { key: string; label: string; help_text: string | null; options: Json };

export function toFixedFields(rows: Row[]): FixedFields {
  const saved = new Map(rows.map((r) => [r.key, r]));
  const out = {} as FixedFields;
  for (const key of FIXED_KEYS) {
    const d = DEFAULTS[key];
    const row = saved.get(key);
    const options: Record<string, string> = { ...d.options };
    if (row?.options && typeof row.options === "object" && !Array.isArray(row.options)) {
      for (const [k, v] of Object.entries(row.options)) if (k in options && typeof v === "string") options[k] = v;
    }
    out[key] = {
      key,
      section: d.section as FixedSection,
      label: row?.label ?? d.label,
      help: row ? row.help_text : d.help,
      options,
    };
  }
  return out;
}

export const DEFAULT_FIXED_FIELDS = toFixedFields([]);
