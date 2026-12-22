import { TZDate } from "@date-fns/tz";
import { format } from "date-fns";
import { theme } from "@/config/theme";
import { isWorkingDay, NO_OFF_DAYS, type OffDays, workingDaysBetween } from "@/lib/holidays";

// Turnaround and deadlines (owner, Nov 26), shared by the Dashboard and
// Analytics:
// - Turnaround starts when the dates were settled (owner, Dec 15:
//   `dates_settled_at`, the designer's acceptance or the requester accepting
//   proposed dates); requests from before that have the request date.
// - First draft turnaround: working days from that start to the first
//   time it was sent as "For review – 1st draft" (`first_draft_at`).
// - Final turnaround: working days from that start to Completed.
// - Waiting time: working time from filing to the dates being settled, or to
//   being returned or cancelled for requests that never got that far.
// - On time: the 1st draft was sent on or before the First Draft Deadline;
//   the request was Completed on or before the Final Delivery Deadline (Date Needed).

const DAY = 86_400_000;
// Manila has no daylight saving: always UTC+8.
const MANILA_OFFSET = 8 * 3_600_000;

export const manilaDay = (ts: string) => format(new TZDate(new Date(ts).getTime(), theme.timeZone), "yyyy-MM-dd");

// Whole working days between two moments, by Manila calendar date: Mon–Fri,
// minus the greyed-out holidays in `off` (owner, Dec 21: designers don't work
// on them, so turnaround and reminders don't count them).
export const workingDays = (from: string, to: string, off: OffDays = NO_OFF_DAYS) =>
  workingDaysBetween(manilaDay(from), manilaDay(to), off);

export const average = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null);

// Working time between two moments in days, with fractions: only Mon–Fri
// (Manila) count, so a 3-hour review on a Tuesday is 0.125 days and a weekend
// or greyed-out holiday adds nothing. Used for the review back-and-forth,
// where many steps take less than a day.
export function workingTime(from: string, to: string, off: OffDays = NO_OFF_DAYS): number {
  const start = new Date(from).getTime() + MANILA_OFFSET;
  const end = new Date(to).getTime() + MANILA_OFFSET;
  let total = 0;
  for (let day = Math.floor(start / DAY) * DAY; day < end; day += DAY) {
    if (!isWorkingDay(new Date(day).toISOString().slice(0, 10), off)) continue;
    total += Math.max(0, Math.min(end, day + DAY) - Math.max(start, day));
  }
  return total / DAY;
}

export type DeadlineRow = {
  status: string;
  created_at: string;
  updated_at: string;
  dates_settled_at: string | null;
  date_completed: string | null;
  date_needed: string;
  first_draft_at: string | null;
  first_draft_due: string | null;
};

// When turnaround starts for a request.
export const turnaroundStart = (r: { created_at: string; dates_settled_at: string | null }) =>
  r.dates_settled_at && r.dates_settled_at > r.created_at ? r.dates_settled_at : r.created_at;

// Working days from the start to Completed.
export const daysToComplete = (
  r: {
    created_at: string;
    dates_settled_at: string | null;
    date_completed: string | null;
  },
  off: OffDays = NO_OFF_DAYS,
) => workingDays(turnaroundStart(r), r.date_completed!, off);

// When a request stopped waiting: dates settled, or (never settled) returned
// or cancelled. Closed requests can't be edited, so `updated_at` is when they
// closed. Null while it's still waiting.
export function waitEnd(r: DeadlineRow): string | null {
  if (r.dates_settled_at) return r.dates_settled_at;
  return r.status === "rejected" || r.status === "cancelled" ? r.updated_at : null;
}

export type DeadlineStats = {
  // Average working time (days, with fractions) from filing to the dates
  // being settled (or returned / cancelled), and how many requests.
  avgWaiting: number | null;
  waited: number;
  // Average working days to the 1st draft, and how many 1st drafts.
  avgFirstDraft: number | null;
  firstDrafts: number;
  // 1st drafts with a First Draft Deadline, and how many met it.
  firstOnTime: number;
  firstOnTimeOf: number;
  // Completed requests, and how many met the Final Delivery Deadline.
  finalOnTime: number;
  finalOnTimeOf: number;
};

// `within`: whether a moment is in the period. A 1st draft counts in the
// period it was sent; a completion in the period it was completed; a wait in
// the period it ended.
export function deadlineStats(
  rows: DeadlineRow[],
  within: (ts: string | null) => boolean,
  off: OffDays = NO_OFF_DAYS,
): DeadlineStats {
  const drafts = rows.filter((r) => within(r.first_draft_at));
  const dueDrafts = drafts.filter((r) => r.first_draft_due);
  const done = rows.filter((r) => r.status === "completed" && within(r.date_completed));
  const waited = rows.filter((r) => within(waitEnd(r)));
  return {
    avgWaiting: average(waited.map((r) => workingTime(r.created_at, waitEnd(r)!, off))),
    waited: waited.length,
    avgFirstDraft: average(drafts.map((r) => workingDays(turnaroundStart(r), r.first_draft_at!, off))),
    firstDrafts: drafts.length,
    firstOnTime: dueDrafts.filter((r) => manilaDay(r.first_draft_at!) <= r.first_draft_due!).length,
    firstOnTimeOf: dueDrafts.length,
    finalOnTime: done.filter((r) => manilaDay(r.date_completed!) <= r.date_needed).length,
    finalOnTimeOf: done.length,
  };
}

// "75%" (or "—" when there's nothing to count).
export const onTimeRate = (n: number, of: number) => (of ? `${Math.round((n / of) * 100)}%` : "—");

export const daysText = (v: number | null | undefined) =>
  v === null || v === undefined ? "—" : `${v.toFixed(1)} days`;
