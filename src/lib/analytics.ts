import "server-only";
import { addDays, addMonths, format, parseISO } from "date-fns";
import { manilaDayStart } from "@/lib/dates";
import { one } from "@/lib/feedback";
import { ACCEPTED_STATUSES, OPEN_WORK_STATUSES, REVIEW_STATUSES } from "@/lib/statuses";
import { loadOffDays } from "@/lib/holidays";
import { average, daysToComplete, deadlineStats, type DeadlineStats, manilaDay, workingTime } from "@/lib/turnaround";
import type { createClient } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof createClient>>;

// Analytics / Reports (§7.2 #6, pulled forward Oct 21). Two tabs (owner,
// Oct 21): a Monthly report for any period, and Month on Month for a year.
// Both use the same reports; Month on Month adds the month-by-month view.

// A request counts as Accepted once it reached Designer assigned or later.
const ACCEPTED = new Set<string>(ACCEPTED_STATUSES);
// "Open at the end" = the Pendings categories: New request, Not started, In
// progress, For review, For revision (owner, Oct 21).
const OPEN_AT_END = new Set<string>(["new_request", ...OPEN_WORK_STATUSES]);
const REVIEW = new Set<string>(REVIEW_STATUSES);
const nextDay = (day: string) => format(addDays(parseISO(day), 1), "yyyy-MM-dd");

// PostgREST returns at most 1,000 rows per call, so read in pages.
async function readAll<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
) {
  const rows: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await page(from, from + 999);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if (!data || data.length < 1000) return rows;
  }
}

export type Share = { label: string; value: number };

// The review back-and-forth (owner, Nov 26), for requests completed in the
// period that went through at least one review round. Working days with
// fractions (`workingTime`): the whole stretch from the 1st draft to
// Completed, the time waiting on the requester (in a For review round), and
// the time with the designer (For revision or In progress after the 1st
// draft). On hold time is in the stretch only. Rounds = the last review round
// before Completed (1st draft, V2, V3).
export type ReviewStats = {
  reviewed: number;
  avgReviewDays: number | null;
  avgRequesterDays: number | null;
  avgDesignerDays: number | null;
  avgRounds: number | null;
  // How many finished at the 1st draft, V2, V3 and V4 (V4 since Dec 14;
  // reports archived earlier saved three).
  finishedAt: number[];
};

export const EMPTY_TURNAROUND: DeadlineStats & ReviewStats = {
  avgWaiting: null,
  waited: 0,
  avgFirstDraft: null,
  firstDrafts: 0,
  firstOnTime: 0,
  firstOnTimeOf: 0,
  finalOnTime: 0,
  finalOnTimeOf: 0,
  reviewed: 0,
  avgReviewDays: null,
  avgRequesterDays: null,
  avgDesignerDays: null,
  avgRounds: null,
  finishedAt: [0, 0, 0, 0],
};

export type PeriodTotals = DeadlineStats &
  ReviewStats & {
    requestsIn: number;
    accepted: number;
    completed: number;
    openAtEnd: number;
    // Accepted work still open at the end, and New requests still waiting for
    // a designer (owner, Oct 24: Open is a share of Accepted).
    openAcceptedAtEnd: number;
    waitingAtEnd: number;
    // This period's accepted requests on hold at the end.
    onHoldAccepted: number;
    avgTurnaround: number | null;
    dealRequests: number;
    dealSize: number;
    feedbackRating: number | null;
    feedbackCount: number;
    // Dashboard-style feedback (owner, Oct 23): Process and Output averages,
    // and how many completed requests (Marketing team excluded) there were.
    feedbackProcess: number | null;
    feedbackOutput: number | null;
    completedOutside: number;
    // Responses rated 3 ★ or below on Process or Output, and with comments.
    feedbackLow: number;
    feedbackComments: number;
    returned: number;
    cancelled: number;
    inactiveDeals: number;
    inactiveDealSize: number;
  };

export type MonthRow = PeriodTotals & {
  month: string;
  label: string;
  // Deal requests filed that month, by type of request (owner, Oct 23).
  dealsByType: { label: string; requests: number; size: number }[];
  // Returned / Cancelled requests filed that month, by type (owner, Oct 23).
  inactiveByType: InactiveType[];
};

export type InactiveType = { label: string; returned: number; cancelled: number; dealSize: number };

// Turnaround per type of request (owner, Oct 23, a basis for SLAs): requests
// completed, and the average working days from the dates being settled to completed.
export type TypeTurnaround = { label: string; completed: number; avg: number | null };
// Month on Month: the same per month, plus the whole range.
export type TypeTurnaroundByMonth = TypeTurnaround & { months: { completed: number; avg: number | null }[] };
// Requests filed per month for one team or type (Month on Month bar charts).
export type MonthCounts = { label: string; counts: number[]; total: number };

// Monthly report's Designer Productivity (owner, Oct 21): requests completed
// in the period, by type, credited to the designer assigned at completion.
export type DesignerPeriodRow = {
  name: string;
  byType: Record<string, number>;
  total: number;
  openAtEnd: number;
  avgTurnaround: number | null;
  feedbackRating: number | null;
  feedbackCount: number;
  feedbackOutOf: number;
};

export type DesignerRow = {
  name: string;
  handled: number;
  completed: number;
  avgTurnaround: number | null;
  feedbackRating: number | null;
  completedByMonth: number[];
  // Completed in the range by type, and work assigned to them that's open now
  // (for the insights, owner Oct 23).
  completedByType: Record<string, number>;
  openNow: number;
};

// Reports for the Manila days `from`–`to` (both included). With `byMonth`,
// also every month of that range (Month on Month).
export async function loadAnalytics(supabase: Supabase, from: string, to: string, byMonth = false) {
  const start = manilaDayStart(from);
  const end = manilaDayStart(nextDay(to));

  // Every request filed before the end: filed, completed and still-open
  // counts all come from this list.
  const [requests, history, feedback, designers, off] = await Promise.all([
    readAll((a, b) =>
      supabase
        .from("requests")
        .select(
          "id, status, created_at, updated_at, dates_settled_at, date_completed, date_needed, first_draft_at, first_draft_due, review_round, designer_ids, request_designers(designer_id, response), is_deal, deal_size, team:teams(name, is_marketing), request_type:request_types(name, sort_order), feedback(process_rating, output_rating)",
        )
        .lt("created_at", end)
        .order("created_at")
        .range(a, b),
    ),
    readAll((a, b) =>
      supabase
        .from("activity_log")
        .select("request_id, to_value, created_at")
        .eq("action", "status")
        .lt("created_at", end)
        .order("created_at")
        .range(a, b),
    ),
    readAll((a, b) =>
      supabase
        .from("feedback")
        .select(
          "process_rating, output_rating, comments, submitted_at, request:requests(request_designers(designer_id, response), team:teams(is_marketing))",
        )
        .gte("submitted_at", start)
        .lt("submitted_at", end)
        .range(a, b),
    ),
    supabase.from("designers").select("id, display_name, active").order("display_name"),
    // Greyed-out holidays don't count as working days (owner, Dec 21).
    loadOffDays(supabase),
  ]);

  // Status changes per request, oldest first.
  const changes = new Map<string, { status: string; at: string }[]>();
  for (const h of history) {
    if (!h.to_value) continue;
    const list = changes.get(h.request_id) ?? [];
    list.push({ status: h.to_value, at: h.created_at });
    changes.set(h.request_id, list);
  }
  type Req = (typeof requests)[number];
  const everAccepted = (r: Req) =>
    ACCEPTED.has(r.status) || (changes.get(r.id) ?? []).some((c) => ACCEPTED.has(c.status));
  // A request's status at a moment: its last change before then.
  const statusAt = (id: string, moment: string) => {
    let status = "new_request";
    for (const c of changes.get(id) ?? []) if (c.at < moment) status = c.status;
    return status;
  };

  const counted = feedback.filter((f) => !one(f.request)?.team?.is_marketing);
  type Fb = (typeof counted)[number];
  const overall = (list: Fb[]) => {
    const p = average(list.map((f) => f.process_rating));
    const o = average(list.map((f) => f.output_rating));
    return p === null || o === null ? null : (p + o) / 2;
  };

  const isCompleted = (r: Req) => r.status === "completed" && !!r.date_completed;

  // Time waiting on the requester vs with the designer, from the 1st draft
  // to Completed (status history; On hold counts for neither).
  const reviewSplit = (r: Req) => {
    let requester = 0;
    let designer = 0;
    const list = (changes.get(r.id) ?? []).filter((c) => c.at >= r.first_draft_at!);
    list.forEach((c, i) => {
      const until = list[i + 1]?.at ?? r.date_completed!;
      if (REVIEW.has(c.status)) requester += workingTime(c.at, until, off);
      else if (c.status === "for_revision" || c.status === "in_progress") designer += workingTime(c.at, until, off);
    });
    return { requester, designer };
  };
  const reviewStats = (done: Req[]): ReviewStats => {
    const reviewed = done.filter((r) => r.first_draft_at && r.review_round > 0);
    const splits = reviewed.map(reviewSplit);
    return {
      reviewed: reviewed.length,
      avgReviewDays: average(reviewed.map((r) => workingTime(r.first_draft_at!, r.date_completed!, off))),
      avgRequesterDays: average(splits.map((x) => x.requester)),
      avgDesignerDays: average(splits.map((x) => x.designer)),
      avgRounds: average(reviewed.map((r) => r.review_round)),
      finishedAt: [1, 2, 3, 4].map((n) => reviewed.filter((r) => r.review_round === n).length),
    };
  };
  // Deal numbers leave out Returned and Cancelled requests (owner, Oct 21).
  const isDeal = (r: Req) => r.is_deal && r.status !== "rejected" && r.status !== "cancelled";
  const totalsFor = (s: string, e: string): PeriodTotals => {
    const within = (ts: string | null) => !!ts && ts >= s && ts < e;
    const filed = requests.filter((r) => within(r.created_at));
    const done = requests.filter((r) => isCompleted(r) && within(r.date_completed));
    const fb = counted.filter((f) => within(f.submitted_at));
    const deals = filed.filter(isDeal);
    const inactiveDeals = filed.filter((r) => r.is_deal && !isDeal(r));
    return {
      ...deadlineStats(requests, within, off),
      ...reviewStats(done),
      feedbackProcess: average(fb.map((f) => f.process_rating)),
      feedbackOutput: average(fb.map((f) => f.output_rating)),
      completedOutside: done.filter((r) => !r.team?.is_marketing).length,
      feedbackLow: fb.filter((f) => f.process_rating <= 3 || f.output_rating <= 3).length,
      feedbackComments: fb.filter((f) => !!f.comments?.trim()).length,
      requestsIn: filed.length,
      accepted: filed.filter(everAccepted).length,
      completed: done.length,
      openAtEnd: requests.filter((r) => r.created_at < e && OPEN_AT_END.has(statusAt(r.id, e))).length,
      openAcceptedAtEnd: requests.filter(
        (r) => r.created_at < e && OPEN_AT_END.has(statusAt(r.id, e)) && statusAt(r.id, e) !== "new_request",
      ).length,
      // Of this period's requests (owner, Oct 24: its own tile).
      waitingAtEnd: filed.filter((r) => statusAt(r.id, e) === "new_request").length,
      onHoldAccepted: filed.filter((r) => everAccepted(r) && statusAt(r.id, e) === "on_hold").length,
      avgTurnaround: average(done.map((r) => daysToComplete(r, off))),
      dealRequests: deals.length,
      dealSize: deals.reduce((n, r) => n + (r.deal_size ?? 0), 0),
      feedbackRating: overall(fb),
      feedbackCount: fb.length,
      returned: filed.filter((r) => r.status === "rejected").length,
      cancelled: filed.filter((r) => r.status === "cancelled").length,
      inactiveDeals: inactiveDeals.length,
      inactiveDealSize: inactiveDeals.reduce((n, r) => n + (r.deal_size ?? 0), 0),
    };
  };

  // Deal requests by type of request: how many, and their deal size.
  const groupDeals = (list: Req[]) => {
    const byType = new Map<string, { label: string; requests: number; size: number }>();
    for (const r of list) {
      const label = r.request_type?.name ?? "—";
      const t = byType.get(label) ?? { label, requests: 0, size: 0 };
      t.requests += 1;
      t.size += r.deal_size ?? 0;
      byType.set(label, t);
    }
    return [...byType.values()].sort((x, y) => y.size - x.size || y.requests - x.requests);
  };

  // Every Returned and Cancelled request by type, with the deal size of
  // those that had a deal (owner, Oct 21; all of them, Oct 23).
  const groupInactive = (list: Req[]) => {
    const byType = new Map<string, InactiveType>();
    for (const r of list.filter((x) => x.status === "rejected" || x.status === "cancelled")) {
      const label = r.request_type?.name ?? "—";
      const t = byType.get(label) ?? { label, returned: 0, cancelled: 0, dealSize: 0 };
      if (r.status === "rejected") t.returned += 1;
      else t.cancelled += 1;
      if (r.is_deal) t.dealSize += r.deal_size ?? 0;
      byType.set(label, t);
    }
    return [...byType.values()].sort((x, y) => y.returned + y.cancelled - (x.returned + x.cancelled));
  };

  const months: MonthRow[] = [];
  if (byMonth) {
    for (let m = parseISO(`${from.slice(0, 7)}-01`); format(m, "yyyy-MM") <= to.slice(0, 7); m = addMonths(m, 1)) {
      const month = format(m, "yyyy-MM");
      const s = manilaDayStart(`${month}-01`);
      const e = manilaDayStart(format(addMonths(m, 1), "yyyy-MM-dd"));
      // The current month ends now (the end of the range).
      const e2 = e < end ? e : end;
      months.push({
        month,
        label: format(m, "MMMM"),
        ...totalsFor(s, e2),
        dealsByType: groupDeals(requests.filter((r) => r.created_at >= s && r.created_at < e2 && isDeal(r))),
        inactiveByType: groupInactive(requests.filter((r) => r.created_at >= s && r.created_at < e2)),
      });
    }
  }

  const filed = requests.filter((r) => r.created_at >= start);
  const shares = (key: (r: Req) => string): Share[] => {
    const m = new Map<string, number>();
    for (const r of filed) m.set(key(r), (m.get(key(r)) ?? 0) + 1);
    return [...m.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
  };

  // Several designers per request (owner, Nov 12): each designer who accepted
  // gets full credit for a completed request (designers are locked once
  // Completed, so these are the ones on it at completion); team totals still
  // count each request once. Open work and "handled" count everyone on it.
  const credited = (r: { request_designers: { designer_id: string; response: string }[] } | null | undefined) =>
    (r?.request_designers ?? []).filter((d) => d.response === "accepted").map((d) => d.designer_id);
  const onIt = (r: Req, id: string) => r.designer_ids.includes(id);
  const closedNow = new Set(["completed", "cancelled", "rejected"]);
  const doneInPeriod = requests.filter((r) => isCompleted(r) && r.date_completed! >= start && r.date_completed! < end);
  const designerRows: DesignerRow[] = (designers.data ?? [])
    .map((d) => {
      const done = doneInPeriod.filter((r) => credited(r).includes(d.id));
      return {
        // Two designers can share a first name; former ones are marked.
        name: d.active ? d.display_name : `${d.display_name} (former)`,
        active: d.active,
        handled: filed.filter((r) => onIt(r, d.id)).length,
        completed: done.length,
        avgTurnaround: average(done.map((r) => daysToComplete(r, off))),
        feedbackRating: overall(counted.filter((f) => credited(one(f.request)).includes(d.id))),
        completedByMonth: months.map(
          (m) => done.filter((r) => manilaDay(r.date_completed!).startsWith(m.month)).length,
        ),
        completedByType: Object.fromEntries(
          [...new Set(done.map((r) => r.request_type?.name ?? "—"))].map((type) => [
            type,
            done.filter((r) => (r.request_type?.name ?? "—") === type).length,
          ]),
        ),
        openNow: requests.filter((r) => onIt(r, d.id) && !closedNow.has(r.status)).length,
      };
    })
    .filter((d) => d.active || d.handled > 0 || d.completed > 0);

  // Monthly report: completed in the period (by Date Completed, Manila),
  // credited in full to every designer who accepted it (locked once
  // Completed; owner, Nov 12).
  // Open at the end = assigned to them and not Completed, Cancelled or
  // Returned at the end of the period. Feedback = feedback on those same
  // completed requests, whenever it was submitted, Marketing team excluded.
  const closed = new Set(["completed", "cancelled", "rejected"]);
  const periodTypes = [
    ...new Map(doneInPeriod.map((r) => [r.request_type?.name ?? "—", r.request_type?.sort_order ?? 99])),
  ]
    .sort((x, y) => x[1] - y[1])
    .map(([name]) => name);
  const designerPeriod: DesignerPeriodRow[] = (designers.data ?? [])
    .map((d) => {
      const done = doneInPeriod.filter((r) => credited(r).includes(d.id));
      const outside = done.filter((r) => !r.team?.is_marketing);
      const rated = outside.map((r) => one(r.feedback)).filter((f): f is NonNullable<typeof f> => !!f);
      const p = average(rated.map((f) => f.process_rating));
      const o = average(rated.map((f) => f.output_rating));
      const byType: Record<string, number> = {};
      for (const r of done) byType[r.request_type?.name ?? "—"] = (byType[r.request_type?.name ?? "—"] ?? 0) + 1;
      return {
        name: d.active ? d.display_name : `${d.display_name} (former)`,
        active: d.active,
        byType,
        total: done.length,
        openAtEnd: requests.filter((r) => onIt(r, d.id) && r.created_at < end && !closed.has(statusAt(r.id, end)))
          .length,
        avgTurnaround: average(done.map((r) => daysToComplete(r, off))),
        feedbackRating: p === null || o === null ? null : (p + o) / 2,
        feedbackCount: rated.length,
        feedbackOutOf: outside.length,
      };
    })
    .filter((d) => d.active || d.total > 0 || d.openAtEnd > 0);

  // Turnaround per type of request, in the range and (Month on Month) per
  // month, in the form's type order (owner, Oct 23).
  const typeOrder = new Map(requests.map((r) => [r.request_type?.name ?? "—", r.request_type?.sort_order ?? 99]));
  const days = (list: Req[]) => average(list.map((r) => daysToComplete(r, off)));
  const typeTurnaround: TypeTurnaroundByMonth[] = [...new Set(doneInPeriod.map((r) => r.request_type?.name ?? "—"))]
    .sort((x, y) => (typeOrder.get(x) ?? 99) - (typeOrder.get(y) ?? 99))
    .map((label) => {
      const done = doneInPeriod.filter((r) => (r.request_type?.name ?? "—") === label);
      return {
        label,
        completed: done.length,
        avg: days(done),
        months: months.map((m) => {
          const inMonth = done.filter((r) => manilaDay(r.date_completed!).startsWith(m.month));
          return { completed: inMonth.length, avg: days(inMonth) };
        }),
      };
    });

  // Requests filed per month for each team and type (Month on Month charts).
  const monthCounts = (key: (r: Req) => string): MonthCounts[] =>
    [...new Set(filed.map(key))]
      .map((label) => {
        const mine = filed.filter((r) => key(r) === label);
        return {
          label,
          counts: months.map((m) => mine.filter((r) => manilaDay(r.created_at).startsWith(m.month)).length),
          total: mine.length,
        };
      })
      .sort((x, y) => y.total - x.total);

  // Requests filed in the period by their current status.
  const byStatus = new Map<string, number>();
  for (const r of filed) byStatus.set(r.status, (byStatus.get(r.status) ?? 0) + 1);

  return {
    totals: totalsFor(start, end),
    byStatus,
    inactiveTypes: groupInactive(filed),
    months,
    byTeam: shares((r) => r.team?.name ?? "—"),
    byType: shares((r) => r.request_type?.name ?? "—"),
    designers: designerRows,
    designerPeriod,
    periodTypes,
    dealTypes: groupDeals(filed.filter(isDeal)),
    typeTurnaround,
    teamMonths: monthCounts((r) => r.team?.name ?? "—"),
    typeMonths: monthCounts((r) => r.request_type?.name ?? "—"),
  };
}

export type Analytics = Awaited<ReturnType<typeof loadAnalytics>>;

// The day of the first request, for the year and month pickers.
export async function firstRequestDay(supabase: Supabase) {
  const { data } = await supabase.from("requests").select("created_at").order("created_at").limit(1).maybeSingle();
  return data ? manilaDay(data.created_at) : null;
}
