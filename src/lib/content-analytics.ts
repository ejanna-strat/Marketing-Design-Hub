import "server-only";
import { INACTIVE_CONTENT_STATUSES, MOVING_CONTENT_STATUSES } from "@/lib/content";
import type { OffDays } from "@/lib/holidays";
import type { createClient } from "@/lib/supabase/server";
import { average, daysToComplete, manilaDay } from "@/lib/turnaround";

// Content Hub Dashboard and Analytics (owner, Dec 29): the same numbers as
// Creative Hub's, for content requests, plus asset types, campaigns,
// archived library items, inactive requests and associated deals.
// - Request numbers cover requests filed in the period (their status now).
// - Turnaround, review rounds and Date Needed met cover requests completed in
//   the period, in working days from the dates being settled.
// - Archived = library items archived in the period.

type Supabase = Awaited<ReturnType<typeof createClient>>;

export type ContentRow = {
  id: string;
  status: string;
  created_at: string;
  dates_settled_at: string | null;
  date_completed: string | null;
  needed_by: string;
  review_round: number;
  is_deal: boolean | null;
  deal_size: number | null;
  asset_type: string | null;
  campaign: string | null;
  team_id: string | null;
};

export type ContentData = {
  rows: ContentRow[];
  archived: { archived_at: string }[];
  feedback: {
    content_rating: number;
    design_rating: number | null;
    process_rating: number | null;
    created_at: string;
  }[];
  teams: Map<string, string>;
};

export async function loadContentData(supabase: Supabase): Promise<ContentData> {
  const [{ data: rows, error }, { data: archived }, { data: feedback }, { data: teams }] = await Promise.all([
    supabase
      .from("content_requests")
      .select(
        "id, status, created_at, dates_settled_at, date_completed, needed_by, review_round, is_deal, deal_size, asset_type, campaign, team_id",
      )
      .limit(10000),
    supabase.from("content_items").select("archived_at").not("archived_at", "is", null).limit(10000),
    supabase.from("content_feedback").select("content_rating, design_rating, process_rating, created_at").limit(10000),
    supabase.from("teams").select("id, name"),
  ]);
  if (error) throw new Error(error.message);
  return {
    rows: (rows ?? []) as ContentRow[],
    archived: (archived ?? []) as { archived_at: string }[],
    feedback: feedback ?? [],
    teams: new Map((teams ?? []).map((t) => [t.id, t.name])),
  };
}

const clean = (v: string | null) => (v ?? "").replace(/^Other: /, "").trim();
const inside = (ts: string | null, from: string, to: string) => {
  if (!ts) return false;
  const d = ts.length === 10 ? ts : manilaDay(ts);
  return d >= from && d <= to;
};
const countBy = (list: ContentRow[], key: (r: ContentRow) => string) => {
  const m = new Map<string, number>();
  for (const r of list) {
    const k = key(r) || "—";
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return [...m.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
};

export type ContentSummary = ReturnType<typeof summarize>;

// Everything for one period (dates are Manila YYYY-MM-DD, inclusive).
export function summarize(data: ContentData, from: string, to: string, off: OffDays) {
  const filed = data.rows.filter((r) => inside(r.created_at, from, to));
  const inactive = filed.filter((r) => INACTIVE_CONTENT_STATUSES.includes(r.status));
  const active = filed.filter((r) => !INACTIVE_CONTENT_STATUSES.includes(r.status));
  const accepted = filed.filter((r) => r.dates_settled_at).length;
  const completedIn = data.rows.filter((r) => r.status === "completed" && inside(r.date_completed, from, to));
  const reviewed = completedIn.filter((r) => r.review_round > 0);
  const met = completedIn.filter((r) => manilaDay(r.date_completed!) <= r.needed_by).length;
  const deals = filed.filter((r) => r.is_deal);
  const liveDeals = deals.filter((r) => !INACTIVE_CONTENT_STATUSES.includes(r.status));
  const fb = data.feedback.filter((f) => inside(f.created_at, from, to));
  const avg = (values: (number | null)[]) => average(values.filter((v): v is number => v !== null));
  const byType = new Map<string, number[]>();
  for (const r of completedIn) {
    const k = clean(r.asset_type) || "—";
    byType.set(k, [...(byType.get(k) ?? []), daysToComplete(r, off)]);
  }
  return {
    total: filed.length,
    waiting: filed.filter((r) => r.status === "new_request").length,
    accepted,
    inactive: inactive.length,
    returned: inactive.filter((r) => r.status === "returned").length,
    cancelled: inactive.filter((r) => r.status === "cancelled").length,
    inactiveDeals: inactive.filter((r) => r.is_deal).length,
    open: filed.filter((r) => MOVING_CONTENT_STATUSES.includes(r.status)).length,
    completed: filed.filter((r) => r.status === "completed").length,
    onHold: filed.filter((r) => r.status === "on_hold").length,
    completedIn: completedIn.length,
    turnaround: average(completedIn.map((r) => daysToComplete(r, off))),
    rounds: average(reviewed.map((r) => r.review_round)),
    reviewedCount: reviewed.length,
    met,
    byStatus: countBy(filed, (r) => r.status),
    byTeam: countBy(filed, (r) => (r.team_id ? (data.teams.get(r.team_id) ?? "—") : "—")),
    byAssetType: countBy(active, (r) => clean(r.asset_type)),
    byCampaign: countBy(active, (r) => clean(r.campaign)),
    typeTurnaround: [...byType.entries()]
      .map(([label, days]) => ({ label, count: days.length, avg: average(days) }))
      .sort((a, b) => b.count - a.count),
    deals: {
      total: deals.length,
      pending: deals.filter((r) => r.status !== "completed" && !INACTIVE_CONTENT_STATUSES.includes(r.status)).length,
      completed: deals.filter((r) => r.status === "completed").length,
      inactive: deals.filter((r) => INACTIVE_CONTENT_STATUSES.includes(r.status)).length,
      size: liveDeals.reduce((n, r) => n + (r.deal_size ?? 0), 0),
      byAssetType: countBy(liveDeals, (r) => clean(r.asset_type)),
    },
    archived: data.archived.filter((a) => inside(a.archived_at, from, to)).length,
    feedback: {
      count: fb.length,
      content: avg(fb.map((f) => f.content_rating)),
      design: avg(fb.map((f) => f.design_rating)),
      process: avg(fb.map((f) => f.process_rating)),
    },
  };
}

export const rateOf = (n: number, of: number) => (of ? `${Math.round((n / of) * 100)}%` : "—");
export const daysLabel = (v: number | null) => (v === null ? "—" : `${v.toFixed(1)} days`);
export const starsLabel = (v: number | null) => (v === null ? "—" : `${v.toFixed(1)} ★`);
