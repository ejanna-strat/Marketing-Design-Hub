import { addDays, format, parseISO, subDays } from "date-fns";
import { dateMatches } from "@/lib/planner";
import type { createAdminClient } from "@/lib/supabase/admin";
import type { createClient } from "@/lib/supabase/server";

// Non-working days for the whole Marketing Support Hub (owner, Dec 21): the
// greyed-out holidays in Marketing Planner Settings (`social_dates.blocked`)
// count as days off for Creative Hub too, on top of Saturdays and Sundays.
// Reminders don't go out on them, and reminder timing and turnaround skip
// them. Kept as a set of "yyyy-MM-dd" Manila dates.
export type OffDays = ReadonlySet<string>;
export const NO_OFF_DAYS: OffDays = new Set();

type Db = Awaited<ReturnType<typeof createClient>> | ReturnType<typeof createAdminClient>;

// The greyed-out holidays from `fromYear` to next year. Readable by the
// Marketing team (RLS `is_staff()`) and the service role; anyone else gets
// none, which leaves only weekends off.
export async function loadOffDays(db: Db, fromYear = 2026): Promise<OffDays> {
  const { data, error } = await db
    .from("social_dates")
    .select("year, month, rule, day, nth, weekday")
    .eq("blocked", true);
  if (error) throw new Error(error.message);
  const rules = (data ?? []).map((g) => ({ ...g, rule: g.rule as "date" | "nth_weekday" }));
  const off = new Set<string>();
  if (rules.length === 0) return off;
  const lastYear = new Date().getUTCFullYear() + 1;
  for (let day = `${fromYear}-01-01`; day <= `${lastYear}-12-31`; day = nextDay(day)) {
    if (rules.some((r) => dateMatches(r, day))) off.add(day);
  }
  return off;
}

// The greyed-out holiday dates from `from` for about two years, through
// off_days() in the database (0085), which anyone signed in may call: the
// request form checks RUSH in the requester's browser, and requesters can't
// read the planner's dates themselves.
export async function loadOffDayList(db: Db, from: string): Promise<string[]> {
  const to = format(addDays(parseISO(from), 800), "yyyy-MM-dd");
  const { data, error } = await db.rpc("off_days", { p_from: from, p_to: to });
  if (error) throw new Error(error.message);
  return (data ?? []) as string[];
}

const nextDay = (day: string) => format(addDays(parseISO(day), 1), "yyyy-MM-dd");

export const isWeekend = (day: string) => [0, 6].includes(parseISO(day).getDay());

// A Monday-to-Friday date that isn't a greyed-out holiday.
export const isWorkingDay = (day: string, off: OffDays) => !isWeekend(day) && !off.has(day);

// The date `n` working days after `day` (n = 3 on Monday Dec 21, 2026 with
// Dec 24–25 off: Dec 22, 23, 28 → Dec 28).
export function addWorkingDays(day: string, n: number, off: OffDays): string {
  let d = day;
  for (let left = n; left > 0;) {
    d = nextDay(d);
    if (isWorkingDay(d, off)) left--;
  }
  return d;
}

// The last working day before `day`.
export function previousWorkingDay(day: string, off: OffDays): string {
  let d = format(subDays(parseISO(day), 1), "yyyy-MM-dd");
  while (!isWorkingDay(d, off)) d = format(subDays(parseISO(d), 1), "yyyy-MM-dd");
  return d;
}

// Whole working days from `from` up to (not including) `to`, both
// "yyyy-MM-dd"; 0 when `to` isn't later. With no holidays this is exactly
// date-fns' differenceInBusinessDays, so turnaround only changes where a
// greyed-out holiday falls in between.
export function workingDaysBetween(from: string, to: string, off: OffDays): number {
  let n = 0;
  for (let d = from; d < to; d = nextDay(d)) if (isWorkingDay(d, off)) n++;
  return n;
}
