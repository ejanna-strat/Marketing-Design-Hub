import {
  addDays,
  addMonths,
  addWeeks,
  addYears,
  endOfMonth,
  format,
  parseISO,
  startOfMonth,
  startOfWeek,
  startOfYear,
} from "date-fns";

// Social Media Planner (owner, Dec 16): shared by the planner pages, pop-ups
// and actions. Weeks run Monday to Sunday like the old Sheet.

export type PlannerFieldType = "text" | "long_text" | "url" | "suggest" | "select" | "multi_select";

export const FIELD_TYPE_LABELS: Record<PlannerFieldType, string> = {
  text: "Short answer",
  long_text: "Paragraph",
  url: "Link",
  suggest: "Short answer with suggestions",
  select: "Dropdown (choose one)",
  multi_select: "Choices (choose any)",
};

export type PlannerField = {
  id: string;
  key: string;
  label: string;
  help_text: string | null;
  field_type: PlannerFieldType;
  options: string[];
  option_colors: Record<string, string>;
  // "Other: ___" for dropdowns and choices (owner, Dec 16).
  allow_other: boolean;
  // Connected fields (owner, Dec 16): this field's options follow another
  // dropdown; option_parents maps each option to the parent option it sits under.
  depends_on: string | null;
  option_parents: Record<string, string>;
  // "Not applicable" tick box (saved as "N/A") and a description per option
  // (owner, Dec 16).
  allow_na: boolean;
  option_help: Record<string, string>;
  // Artwork Copy Status (owner, Dec 17): the options that allow filing a
  // design request or using a template.
  design_options: string[];
  required: boolean;
  active: boolean;
  sort_order: number;
};

export type FieldValue = string | string[];

// "cancelled" (owner, Dec 16): kept on its date, faded, left out of reminders.
export type PostStatus = "idea" | "placeholder" | "planned" | "scheduled" | "published" | "cancelled";

export type PostDesign = {
  code: string;
  title: string;
  status: string;
  // The request's designers (owner, Dec 17); "(not yet accepted)" when pending.
  designers: string[];
  links: { label: string; url: string }[];
};

// A Content Hub request linked to an entry (owner, Dec 29). `due` = the
// writer's due date, else the requester's Needed by: the entry can't be
// dated before it.
export type PostContent = {
  id: string;
  code: string;
  title: string;
  status: string;
  due: string | null;
  final_link: string | null;
};

// The request's designers as shown on a post: accepted first.
export function designerNames(
  rows: { response: string; designer: { display_name: string } | null }[] | null | undefined,
): string[] {
  const list = (rows ?? []).filter((r) => r.designer);
  return [
    ...list.filter((r) => r.response === "accepted").map((r) => r.designer!.display_name),
    ...list.filter((r) => r.response !== "accepted").map((r) => `${r.designer!.display_name} (not yet accepted)`),
  ];
}

export type PlannerPost = {
  id: string;
  title: string;
  status: PostStatus;
  publish_date: string | null;
  publish_time: string | null;
  fields: Record<string, FieldValue>;
  position: number;
  content_finalized: boolean;
  published_links: string[];
  // A link per platform once published (owner, Dec 17): Platforms answer → URL.
  platform_links: Record<string, string>;
  // Why an approval is "Go without approval" (owner, Dec 17).
  bu_approval_note: string | null;
  lead_approval_note: string | null;
  created_at: string;
  design_request_id: string | null;
  design: PostDesign | null;
  content: PostContent | null;
  // Made by the team from a template instead of a design request (Dec 16).
  design_template: boolean;
  design_links: string[];
  template_status: TemplateStatus | null;
};

export type TemplateStatus = "not_started" | "for_review" | "ready";
export const TEMPLATE_STATUS_LABELS: Record<TemplateStatus, string> = {
  not_started: "Not started",
  for_review: "For review",
  ready: "Ready",
};

// "Other: ___" answers are saved with this prefix.
export const OTHER_PREFIX = "Other: ";

// Approvals on every post and idea (owner, Dec 17): two post-form fields,
// edited in Settings like Platforms. Scheduled and Published need both on
// "Approved" or "Go without approval" (which needs a note); those two options
// can't be removed or renamed.
export type ApprovalKind = "bu" | "lead";
export const APPROVED = "Approved";
export const GO_WITHOUT = "Go without approval";
export const FIXED_APPROVAL_OPTIONS = [APPROVED, GO_WITHOUT];
export const APPROVALS: { kind: ApprovalKind; key: "bu_approval" | "lead_approval"; short: string }[] = [
  { kind: "bu", key: "bu_approval", short: "BU approval" },
  { kind: "lead", key: "lead_approval", short: "Marketing Lead's GO" },
];
export const isApprovalField = (key: string) => key === "bu_approval" || key === "lead_approval";

// Artwork Copy Status (owner, Dec 17): replaces "Content finalized"; shown in
// the post's Design box. Its options are edited in Settings, each one allowing
// (or not) a design request / template at that stage.
export const COPY_FIELD = "copy_status";
export const isCopyField = (key: string) => key === COPY_FIELD;
// SocMed Copy Status (owner, Dec 17): the caption's stage. "Not started" and
// "Approved" can't be removed; new posts start at Not started, a reminder
// email goes out from 7 working days before the post while it's still Not
// started, and Scheduled / Published need it on Approved.
export const SOCMED_FIELD = "socmed_status";
export const SOCMED_START = "Not started";
export const SOCMED_DONE = "Approved";
export const FIXED_SOCMED_OPTIONS = [SOCMED_START, SOCMED_DONE];
export const isSocmedField = (key: string) => key === SOCMED_FIELD;
export const socmedOk = (fields: Record<string, FieldValue>) => fields[SOCMED_FIELD] === SOCMED_DONE;
// Status dropdowns shown with their own picker (not the plain field list).
export const isStageField = (key: string) => isCopyField(key) || isSocmedField(key);
// Fields the planner depends on: always visible, can't be deleted.
export const isSystemField = (key: string) => isApprovalField(key) || isStageField(key);
export const designAllowed = (field: PlannerField | undefined, value: FieldValue | undefined) =>
  !!field && typeof value === "string" && field.design_options.includes(value);
export const approvalOf = (key: string) => APPROVALS.find((a) => a.key === key);
// Not applicable (where the field allows it, owner Dec 17) counts like Approved.
export const approvalOk = (v: FieldValue | undefined) => v === APPROVED || v === GO_WITHOUT || v === NOT_APPLICABLE;
export const approvalsOk = (fields: Record<string, FieldValue>) => APPROVALS.every((a) => approvalOk(fields[a.key]));
// Everything Scheduled / Published needs (owner, Dec 17): both approvals and
// the SocMed copy approved. Returns what's missing, or null.
export function scheduleGap(fields: Record<string, FieldValue>): string | null {
  if (!approvalsOk(fields)) return "both approvals on Approved, Go without approval or Not applicable";
  if (!socmedOk(fields)) return "SocMed Copy Status on Approved";
  return null;
}
// Fields every new post starts with: the first stage of each status field.
export function startingStages(fields: PlannerField[]): Record<string, FieldValue> {
  const out: Record<string, FieldValue> = {};
  for (const f of fields.filter((x) => isStageField(x.key))) {
    const start = f.options.includes(SOCMED_START) ? SOCMED_START : f.options[0];
    if (start) out[f.key] = start;
  }
  return out;
}

// One platform order everywhere (owner, Dec 17): LinkedIn, Facebook, X,
// Instagram, TikTok, YouTube, Email, Google Chat; anything else after, as ticked.
export function platformRank(name: string): number {
  const n = name.toLowerCase();
  if (n.includes("linkedin")) return 0;
  if (n.includes("facebook")) return 1;
  if (n.includes("twitter") || n === "x" || n.startsWith("x ") || n.startsWith("x/")) return 2;
  if (n.includes("instagram")) return 3;
  if (n.includes("tiktok")) return 4;
  if (n.includes("youtube")) return 5;
  if (n.startsWith("email") || n.startsWith("e-mail")) return 6;
  if (n.startsWith("google") || n.startsWith("gchat")) return 7;
  return 8;
}
export const sortPlatforms = (names: string[]) =>
  names
    .map((n, i) => ({ n, i }))
    .sort((a, b) => platformRank(a.n) - platformRank(b.n) || a.i - b.i)
    .map((x) => x.n);

// The ticked platforms that get a post link once published (owner, Dec 17):
// every one except Google Chat.
export function linkPlatforms(fields: Record<string, FieldValue>): string[] {
  const v = fields.platforms;
  const list = Array.isArray(v) ? v : typeof v === "string" && v ? [v] : [];
  return sortPlatforms(list).filter(
    (x) =>
      x !== "N/A" &&
      !x
        .toLowerCase()
        .replace(/^other:\s*/, "")
        .startsWith("google chat"),
  );
}
export const isOther = (v: string) => v.startsWith(OTHER_PREFIX);

// "Not applicable" answers (owner, Dec 16).
export const NOT_APPLICABLE = "N/A";
export const isNA = (v: FieldValue | undefined) =>
  v === NOT_APPLICABLE || (Array.isArray(v) && v.length === 1 && v[0] === NOT_APPLICABLE);

// The options to offer for a connected field, given the parent's answer.
export function optionsFor(field: PlannerField, parentValue: FieldValue | undefined): string[] {
  if (!field.depends_on) return field.options;
  const parent = typeof parentValue === "string" ? parentValue : "";
  if (!parent) return [];
  return field.options.filter((o) => !field.option_parents[o] || field.option_parents[o] === parent);
}

export type DateCategory = { id: string; name: string; color: string };

export type EventType = "live" | "online" | "hybrid";
export type EventAudience = "internal" | "external";
export const AUDIENCE_LABELS: Record<EventAudience, string> = { internal: "Internal", external: "External" };
// Tag colours on the calendar (owner, Dec 17).
export const AUDIENCE_STYLES: Record<EventAudience, string> = {
  internal: "bg-violet-100 text-violet-800 dark:bg-violet-900/50 dark:text-violet-200",
  external: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200",
};

// Company event tags (owner, Dec 23). External types are the entry form's
// Sub-campaign options under the Events campaign, minus Company-Hosted Event
// (that's internal); Service and Industry are the entry form's own lists, so
// each list is kept in one place. Internal types are their own list.
export type TagList = { label: string; options: string[]; allowOther: boolean; allowNa: boolean };
export type EventOptions = { external: TagList; internal: TagList; service: TagList; industry: TagList };
export function eventOptions(fields: PlannerField[], internalTypes: string[]): EventOptions {
  const f = (key: string) => fields.find((x) => x.key === key);
  const sub = f("sub_campaign");
  const list = (x: PlannerField | undefined, fallback: string): TagList => ({
    label: x?.label ?? fallback,
    options: x?.options ?? [],
    allowOther: !!x?.allow_other,
    allowNa: !!x?.allow_na,
  });
  return {
    external: {
      label: "Type of event",
      options: (sub?.options ?? []).filter(
        (o) => /^events?$/i.test(sub?.option_parents[o] ?? "") && !/company[- ]hosted/i.test(o),
      ),
      allowOther: !!sub?.allow_other,
      allowNa: false,
    },
    internal: { label: "Type of event", options: internalTypes, allowOther: true, allowNa: false },
    service: list(f("service"), "Service"),
    industry: list(f("industry"), "Industry"),
  };
}
// Participation on external company events (owner, Dec 23), plus "Other: …".
export const AWARDEE = "Awardee/Nominee";
export const PARTICIPATION: TagList = {
  label: "Participation type",
  // "Awardee/Nominee" (owner, Dec 23): nominations count too.
  options: ["Sponsor", "Attendee", AWARDEE, "Speaker"],
  allowOther: true,
  allowNa: false,
};

// What's missing on a company event before it can be saved (owner, Dec 23:
// required); "" when complete.
export function eventTagsGap(x: {
  audience: EventAudience | null;
  event_kind: string | null;
  event_services: string[] | null;
  event_industry: string | null;
  event_participation?: string[] | null;
}): string {
  const blank = (v: string | null) => !v || !v.replace(OTHER_PREFIX, "").trim();
  if (!x.audience) return "Please choose Internal or External.";
  if (blank(x.event_kind)) return "Please choose the type of event.";
  if (!x.event_services?.length || x.event_services.some(blank)) return "Please choose the related service.";
  if (x.audience === "external" && blank(x.event_industry)) return "Please choose the industry.";
  if (x.audience === "external" && (!x.event_participation?.length || x.event_participation.some(blank)))
    return "Please choose how we're taking part (participation type).";
  return "";
}
// How a tag reads: "N/A" as Not applicable.
export const tagText = (v: string) => (v === NOT_APPLICABLE ? "Not applicable" : v);

// Format of a company event (owner, Dec 23: was "Type of company event").
export const EVENT_TYPE_LABELS: Record<EventType, string> = {
  live: "Live event",
  online: "Online event",
  hybrid: "Hybrid event",
};
// Events' colour on the calendar: yellow-orange (owner, Dec 23; teal is the
// Awareness day category's).
export const EVENT_COLOR = "#f59e0b";
export const dateColor = (x: SocialDate) => x.category?.color ?? EVENT_COLOR;
// What a calendar date is, for the Show filter and the Key dates Type filter
// (owner, Dec 23): internal / external company event (or one not marked yet),
// or its category's id.
export const dateKind = (x: SocialDate) =>
  x.event_type ? `event_${x.audience ?? "unmarked"}` : (x.category?.id ?? "other");
// The company event choices in those filters, before the categories.
export const EVENT_KINDS = [
  { value: "event_internal", label: "Internal company events", color: EVENT_COLOR },
  { value: "event_external", label: "External company events", color: EVENT_COLOR },
  { value: "event_unmarked", label: "Company events (not marked)", color: EVENT_COLOR },
];
// The Birthday and Awareness day categories get their own markers in the
// Year view (owner, Dec 23).
export const isBirthday = (x: SocialDate) => !x.event_type && /birthday/i.test(x.category?.name ?? "");
export const isAwarenessDay = (x: SocialDate) => !x.event_type && /awareness/i.test(x.category?.name ?? "");

// A holiday, awareness day, birthday... every year on the same month and day.
export type SocialDate = {
  id: string;
  title: string;
  // Holidays have a category; events (owner, Dec 16) have an event type
  // instead and never grey out the day.
  category: DateCategory | null;
  event_type: EventType | null;
  // Events (owner, Dec 16): time from – to and a location or platform.
  start_time: string | null;
  end_time: string | null;
  location: string | null;
  // An event whose date isn't final yet (owner, Dec 17).
  tentative: boolean;
  // Internal or External event (owner, Dec 17); null for holidays and older events.
  audience: EventAudience | null;
  // Company event tags (owner, Dec 23): Type of event, Related service(s) and
  // (external only) Industry; null on older events.
  event_kind: string | null;
  event_services: string[] | null;
  event_industry: string | null;
  // External company events (owner, Dec 23): how we took part (several), the
  // type of sponsorship, and who attended.
  event_participation: string[] | null;
  event_sponsorship: string | null;
  event_attendee_count: number | null;
  event_attendees: string | null;
  // Award(s) won or nominated for (Awardee/Nominee) and speaker name(s) (Speaker), optional.
  event_awards: string | null;
  event_speakers: string | null;
  month: number;
  // rule "date": the month and day; rule "nth_weekday": the Nth weekday of
  // the month (nth -1 = last; weekday 0 = Sunday), e.g. Mother's Day.
  rule: "date" | "nth_weekday";
  day: number | null;
  nth: number | null;
  weekday: number | null;
  // A one-off holiday's year; null = every year (owner, Dec 16).
  year: number | null;
  on_calendar: boolean;
  release_time: string | null;
  blocked: boolean;
  note: string | null;
};

// Year (owner, Dec 23): the whole year as small months with markers.
export type PlannerView = "month" | "week" | "year";

const WEEK = { weekStartsOn: 1 } as const;
const day = (d: Date) => format(d, "yyyy-MM-dd");

// The days shown: whole weeks covering the month, one week, or Jan 1 – Dec 31.
export function visibleDays(view: PlannerView, anchor: string): string[] {
  const a = parseISO(anchor);
  if (view === "year") {
    const out: string[] = [];
    for (let d = startOfYear(a); d.getFullYear() === a.getFullYear(); d = addDays(d, 1)) out.push(day(d));
    return out;
  }
  const first = view === "month" ? startOfWeek(startOfMonth(a), WEEK) : startOfWeek(a, WEEK);
  const lastShown = view === "month" ? addDays(startOfWeek(endOfMonth(a), WEEK), 6) : addDays(first, 6);
  const out: string[] = [];
  for (let d = first; d <= lastShown; d = addDays(d, 1)) out.push(day(d));
  return out;
}

// The same view one step back or forward.
export function shiftAnchor(view: PlannerView, anchor: string, step: -1 | 1): string {
  const a = parseISO(anchor);
  if (view === "year") return day(startOfYear(addYears(a, step)));
  return day(view === "month" ? startOfMonth(addMonths(a, step)) : addWeeks(a, step));
}

// "January 2027", or "Jan 4 – 10, 2027" for a week.
export function viewTitle(view: PlannerView, anchor: string): string {
  if (view === "year") return format(parseISO(anchor), "yyyy");
  if (view === "month") return format(parseISO(anchor), "MMMM yyyy");
  const days = visibleDays("week", anchor);
  const from = parseISO(days[0]!);
  const to = parseISO(days[6]!);
  if (from.getMonth() === to.getMonth()) return `${format(from, "MMM d")} – ${format(to, "d, yyyy")}`;
  if (from.getFullYear() === to.getFullYear()) return `${format(from, "MMM d")} – ${format(to, "MMM d, yyyy")}`;
  return `${format(from, "MMM d, yyyy")} – ${format(to, "MMM d, yyyy")}`;
}

// Times are always shown as "9:00 AM" (owner, Dec 16), whatever the computer's
// 12- or 24-hour setting.
export function timeText(time: string | null): string {
  if (!time) return "";
  const [h, m] = time.split(":").map(Number);
  const hour = ((h! + 11) % 12) + 1;
  return `${hour}:${String(m).padStart(2, "0")} ${h! < 12 ? "AM" : "PM"}`;
}

// A field's value as text (for the calendar and lists).
export function valueText(value: FieldValue | undefined): string {
  if (value === undefined) return "";
  return Array.isArray(value) ? value.join(", ") : value;
}

export const isEmptyValue = (value: FieldValue | undefined) =>
  value === undefined || (Array.isArray(value) ? value.length === 0 : value.trim() === "");

export const STATUS_LABELS: Record<PostStatus, string> = {
  idea: "Idea",
  placeholder: "Placeholder",
  planned: "Planned",
  scheduled: "Scheduled",
  published: "Published",
  cancelled: "Cancelled",
};

// A post that still needs something before it goes out (owner, Dec 16): not
// yet scheduled, or its artwork isn't ready.
export const needsScheduling = (p: PlannerPost) => p.status === "planned" || p.status === "placeholder";
// The artwork is ready (owner, Dec 16): the linked design request is
// Completed, or the template design is marked Ready. Filing a request or
// choosing Use template isn't enough.
export const artworkReady = (p: PlannerPost) =>
  p.design_template ? p.template_status === "ready" : p.design?.status === "completed";

// Whether a holiday / awareness day falls on this day ("yyyy-MM-dd").
export function dateMatches(
  x: Pick<SocialDate, "year" | "month" | "rule" | "day" | "nth" | "weekday">,
  d: string,
): boolean {
  const y = Number(d.slice(0, 4));
  const m = Number(d.slice(5, 7));
  const dd = Number(d.slice(8, 10));
  if (x.year !== null && x.year !== y) return false;
  if (x.month !== m) return false;
  if (x.rule === "date") return x.day === dd;
  const weekday = new Date(Date.UTC(y, m - 1, dd)).getUTCDay();
  if (weekday !== x.weekday) return false;
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return x.nth === -1 ? dd + 7 > daysInMonth : Math.ceil(dd / 7) === x.nth;
}

// Which holidays / awareness days fall on these days.
// Working days for planner reminders (owner, Dec 17): the days after `today`
// up to and including `date`, leaving out Saturdays, Sundays and greyed-out
// (non-working) holidays from Planner Settings.
export function plannerWorkingDaysUntil(
  date: string,
  today: string,
  greyed: Pick<SocialDate, "year" | "month" | "rule" | "day" | "nth" | "weekday">[],
): number {
  let count = 0;
  const d = new Date(`${today}T00:00:00Z`);
  for (;;) {
    d.setUTCDate(d.getUTCDate() + 1);
    const day = d.toISOString().slice(0, 10);
    if (day > date) return count;
    const weekday = d.getUTCDay();
    if (weekday !== 0 && weekday !== 6 && !greyed.some((x) => dateMatches(x, day))) count++;
  }
}

// The last day of a window of `n` working days after `today` (owner, Dec 17):
// e.g. 3 working days from Fri Dec 18, with Dec 24–25 greyed out, end Wed Dec 23.
export function plannerWorkingDayEnd(
  today: string,
  n: number,
  greyed: Pick<SocialDate, "year" | "month" | "rule" | "day" | "nth" | "weekday">[],
): string {
  const d = new Date(`${today}T00:00:00Z`);
  let count = 0;
  while (count < n) {
    d.setUTCDate(d.getUTCDate() + 1);
    const day = d.toISOString().slice(0, 10);
    const weekday = d.getUTCDay();
    if (weekday !== 0 && weekday !== 6 && !greyed.some((x) => dateMatches(x, day))) count++;
  }
  return d.toISOString().slice(0, 10);
}

export function datesOn(days: string[], dates: SocialDate[]): Map<string, SocialDate[]> {
  const out = new Map<string, SocialDate[]>();
  for (const d of days) {
    const list = dates.filter((x) => dateMatches(x, d));
    if (list.length) out.set(d, list);
  }
  return out;
}

const NTH = { 1: "1st", 2: "2nd", 3: "3rd", 4: "4th", [-1]: "Last" } as Record<number, string>;
export const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

// "Jun 12", "2nd Sunday of May", plus the year for a one-off.
export function dateRuleText(x: SocialDate): string {
  const when =
    x.rule === "date"
      ? `${MONTH_NAMES[x.month - 1]!.slice(0, 3)} ${x.day}`
      : `${NTH[x.nth ?? 1]} ${WEEKDAY_NAMES[x.weekday ?? 0]} of ${MONTH_NAMES[x.month - 1]}`;
  return x.year ? `${when}, ${x.year} only` : `${when}, every year`;
}

// Colours offered for campaign (dropdown) options.
export const OPTION_COLORS = [
  "#ef4444",
  "#f97316",
  "#eab308",
  "#22c55e",
  "#14b8a6",
  "#0ea5e9",
  "#3b82f6",
  "#8b5cf6",
  "#ec4899",
  "#64748b",
];

// The field whose colour shows as the bullet on the calendar.
export const COLOR_FIELD = "campaign";

// Fields shown on the calendar tiles (owner, Dec 16): their names, response
// types and visibility are fixed; their options stay editable.
export const TILE_FIELDS = ["campaign", "asset_type", "platforms"] as const;
export const isTileField = (key: string) => (TILE_FIELDS as readonly string[]).includes(key);

export const PLANNER_FIELD_COLUMNS =
  "id, key, label, help_text, field_type, options, option_colors, allow_other, depends_on, option_parents, allow_na, option_help, design_options, required, active, sort_order";

export function toPlannerField(f: {
  id: string;
  key: string;
  label: string;
  help_text: string | null;
  field_type: string;
  options: unknown;
  option_colors: unknown;
  allow_other: boolean;
  depends_on: string | null;
  option_parents: unknown;
  allow_na: boolean;
  option_help: unknown;
  design_options: unknown;
  required: boolean;
  active: boolean;
  sort_order: number;
}): PlannerField {
  const obj = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, string>) : {});
  return {
    ...f,
    field_type: f.field_type as PlannerFieldType,
    options: Array.isArray(f.options) ? f.options.map(String) : [],
    design_options: Array.isArray(f.design_options) ? f.design_options.map(String) : [],
    option_colors: obj(f.option_colors),
    option_parents: obj(f.option_parents),
    option_help: obj(f.option_help),
  };
}

// Planner search (owner, Dec 17): everything a person might type to find a
// post — title, every field answer, status, date and time, the linked Request
// ID and its title, designers, notes and links. Every word must match.
export function postSearchText(p: PlannerPost): string {
  const parts: (string | null | undefined)[] = [
    p.title,
    STATUS_LABELS[p.status],
    ...Object.values(p.fields).map((v) => valueText(v)),
    p.design?.code,
    p.design?.title,
    p.design?.designers.join(" "),
    p.publish_time ? timeText(p.publish_time) : null,
    ...Object.keys(p.platform_links),
    p.bu_approval_note,
    p.lead_approval_note,
  ];
  if (p.publish_date) {
    const d = parseISO(p.publish_date);
    parts.push(p.publish_date, format(d, "MMM d"), format(d, "MMMM d"), format(d, "EEEE"), format(d, "M/d"));
  } else parts.push("idea");
  return parts.filter(Boolean).join(" ").toLowerCase();
}
export const searchWords = (q: string) => q.trim().toLowerCase().split(/\s+/).filter(Boolean);
export const matchesSearch = (p: PlannerPost, words: string[]) => {
  if (!words.length) return true;
  const text = postSearchText(p);
  return words.every((w) => text.includes(w));
};
