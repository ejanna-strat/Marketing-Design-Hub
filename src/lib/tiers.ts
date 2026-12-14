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

// Working days (Mon–Fri) after `today` up to and including `date`.
export function workingDaysUntil(date: string, today: string): number {
  let count = 0;
  for (let d = addDays(parseISO(today), 1); format(d, "yyyy-MM-dd") <= date; d = addDays(d, 1)) {
    const weekday = d.getDay();
    if (weekday !== 0 && weekday !== 6) count++;
  }
  return count;
}

// RUSH: either deadline is sooner than the tier's turnaround.
export function isRush(tier: Tier | undefined, firstDraft: string, final: string, today: string): boolean {
  if (!tier || !final) return false;
  return (
    (!!firstDraft && workingDaysUntil(firstDraft, today) < tier.first_draft_days) ||
    workingDaysUntil(final, today) < tier.final_days
  );
}

export const tierLabel = (tier: Pick<Tier, "id" | "name">) => `Tier ${tier.id}: ${tier.name}`;

export const RUSH_NOTE =
  "Rush requests need BU Head approval, coordinated with the Marketing Manager. Fulfilling a rush request means we must pause another active request.";
