import { addDays, addMonths, addWeeks, endOfMonth, format, parseISO, startOfMonth, startOfWeek } from "date-fns";

// Social Media Planner (owner, Dec 16): shared by the planner page, its
// pop-ups and its actions. Weeks run Monday to Sunday like the old Sheet.

export type PlannerFieldType = "text" | "long_text" | "url" | "suggest" | "select" | "multi_select";

export type PlannerField = {
  key: string;
  label: string;
  help_text: string | null;
  field_type: PlannerFieldType;
  options: string[];
  required: boolean;
};

export type FieldValue = string | string[];

export type PlannerPost = {
  id: string;
  title: string;
  status: "idea" | "planned" | "published";
  publish_date: string | null;
  publish_time: string | null;
  fields: Record<string, FieldValue>;
  position: number;
};

export type PlannerView = "month" | "week";

const WEEK = { weekStartsOn: 1 } as const;
const day = (d: Date) => format(d, "yyyy-MM-dd");

// The days shown: whole weeks covering the month, or one week.
export function visibleDays(view: PlannerView, anchor: string): string[] {
  const a = parseISO(anchor);
  const first = view === "month" ? startOfWeek(startOfMonth(a), WEEK) : startOfWeek(a, WEEK);
  const lastShown = view === "month" ? addDays(startOfWeek(endOfMonth(a), WEEK), 6) : addDays(first, 6);
  const out: string[] = [];
  for (let d = first; d <= lastShown; d = addDays(d, 1)) out.push(day(d));
  return out;
}

// The same view one step back or forward.
export function shiftAnchor(view: PlannerView, anchor: string, step: -1 | 1): string {
  const a = parseISO(anchor);
  return day(view === "month" ? startOfMonth(addMonths(a, step)) : addWeeks(a, step));
}

// "January 2027", or "Jan 4 – 10, 2027" for a week.
export function viewTitle(view: PlannerView, anchor: string): string {
  if (view === "month") return format(parseISO(anchor), "MMMM yyyy");
  const days = visibleDays("week", anchor);
  const from = parseISO(days[0]!);
  const to = parseISO(days[6]!);
  if (from.getMonth() === to.getMonth()) return `${format(from, "MMM d")} – ${format(to, "d, yyyy")}`;
  if (from.getFullYear() === to.getFullYear()) return `${format(from, "MMM d")} – ${format(to, "MMM d, yyyy")}`;
  return `${format(from, "MMM d, yyyy")} – ${format(to, "MMM d, yyyy")}`;
}

// "9:00 AM" from "09:00:00".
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

export const STATUS_LABELS: Record<PlannerPost["status"], string> = {
  idea: "Idea",
  planned: "Planned",
  published: "Published",
};
