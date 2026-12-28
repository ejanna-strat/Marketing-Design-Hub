import "server-only";
import {
  type ContentRequest,
  INACTIVE_CONTENT_STATUSES,
  MOVING_CONTENT_STATUSES,
  REQUEST_COLUMNS,
  type Reviewer,
} from "@/lib/content";
import type { createClient } from "@/lib/supabase/server";

export type ListScope = "pipeline" | "moving" | "completed" | "inactive" | "deals" | "abm" | "mine";

// The requests for one of the Content Hub's lists (owner, Dec 29). The
// pipeline leaves out Cancelled / Returned (they're on Inactive Requests).
export async function loadRequestList(
  supabase: Awaited<ReturnType<typeof createClient>>,
  scope: ListScope,
  userId?: string,
) {
  const inactive = `(${INACTIVE_CONTENT_STATUSES.join(",")})`;
  let q = supabase.from("content_requests").select(REQUEST_COLUMNS);
  if (scope === "pipeline") q = q.not("status", "in", inactive);
  if (scope === "moving") q = q.in("status", MOVING_CONTENT_STATUSES);
  if (scope === "mine") q = q.eq("requester_id", userId ?? "");
  if (scope === "completed") q = q.eq("status", "completed");
  if (scope === "inactive") q = q.in("status", INACTIVE_CONTENT_STATUSES);
  if (scope === "deals") q = q.eq("is_deal", true);
  if (scope === "abm") q = q.eq("is_abm", true);
  const [{ data }, { data: teams }] = await Promise.all([
    q.order("created_at", { ascending: false }).limit(2000),
    supabase.from("teams").select("id, name").order("sort_order"),
  ]);
  const requests = (data ?? []).map((r) => ({
    ...r,
    reviewers: (r.reviewers ?? []) as Reviewer[],
  })) as ContentRequest[];
  return { requests, teams: teams ?? [] };
}
