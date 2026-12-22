import { type OffDays, NO_OFF_DAYS, workingDaysBetween } from "@/lib/holidays";
import { addDays, format, parseISO } from "date-fns";

// Tiers (owner, Dec 14, from the Creative Brief): the team's turnaround per
// kind of work. The form estimates a request's tier from its Output Needed
// answer through the tier mapping (Hub settings → Tiers); a request whose
// deadlines are shorter than that turnaround is RUSH. Same rules as
// estimate_tier() / is_rush_for() in the database (0052).

export type Tier = {
  id: number;
  name: string;
  deliverables: string;
  first_draft_days: number;
  final_days: number;
  revision_rounds: number;
  wip_points: number;
};

export const TIER_COLUMNS = "id, name, deliverables, first_draft_days, final_days, revision_rounds, wip_points";

// One row per Output Needed option; option "" = the type's default (an
// "Other: …" answer, or anything not listed).
export type TierMapping = { request_type_id: string; option: string; tier: number };

export function estimateTier(mapping: TierMapping[], typeId: string, output: string | undefined): number | null {
  const forType = mapping.filter((m) => m.request_type_id === typeId);
  const exact = output ? forType.find((m) => m.option !== "" && m.option === output) : undefined;
  return (exact ?? forType.find((m) => m.option === ""))?.tier ?? null;
}

// Working days after `today` up to and including `date`: Monday to Friday,
// minus the planner's greyed-out holidays (owner, Dec 21). Same as
// working_days_until() in the database (0085).
export function workingDaysUntil(date: string, today: string, off: OffDays = NO_OFF_DAYS): number {
  if (!date || date <= today) return 0;
  const from = format(addDays(parseISO(today), 1), "yyyy-MM-dd");
  const to = format(addDays(parseISO(date), 1), "yyyy-MM-dd");
  return workingDaysBetween(from, to, off);
}

// RUSH: either deadline is sooner than the tier's turnaround.
export function isRush(
  tier: Tier | undefined,
  firstDraft: string,
  final: string,
  today: string,
  off: OffDays = NO_OFF_DAYS,
): boolean {
  if (!tier || !final) return false;
  return (
    (!!firstDraft && workingDaysUntil(firstDraft, today, off) < tier.first_draft_days) ||
    workingDaysUntil(final, today, off) < tier.final_days
  );
}

export const tierLabel = (tier: Pick<Tier, "id" | "name">) => `Tier ${tier.id}: ${tier.name}`;

// Shown on the form for RUSH requests (Lead Designer's wording, Dec 22).
export const RUSH_NOTE =
  "Fulfilling a rush request means we must pause another active request. You must coordinate with your respective BU Head and Marketing Lead for approval.";

// WIP points per designer (Lead Designer, Dec 22, replacing the Dec 14–15
// rule): the tier's points summed over active work (In progress, the review
// rounds, For revision) each designer has accepted. A request with no tier
// counts 1. Not started, On hold and Completed don't count. Same as
// designer_wip() in the database (0086), which also enforces the cap.
export const WIP_CAP = 4;
export const WIP_STATUSES = new Set([
  "in_progress",
  "for_review",
  "for_review_v2",
  "for_review_v3",
  "for_review_v4",
  "for_revision",
]);
export const wipPointsOf = (tier: number | null, tiers: Pick<Tier, "id" | "wip_points">[]) =>
  (tier !== null ? tiers.find((t) => t.id === tier)?.wip_points : undefined) ?? 1;
export function wipPoints(
  rows: { status: string; tier: number | null; request_designers: { designer_id: string; response: string }[] }[],
  tiers: Pick<Tier, "id" | "wip_points">[],
): Record<string, number> {
  const wip: Record<string, number> = {};
  for (const r of rows) {
    if (!WIP_STATUSES.has(r.status)) continue;
    const p = wipPointsOf(r.tier, tiers);
    for (const d of r.request_designers) {
      if (d.response === "accepted") wip[d.designer_id] = (wip[d.designer_id] ?? 0) + p;
    }
  }
  return wip;
}
