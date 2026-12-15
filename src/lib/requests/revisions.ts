import "server-only";
import type { RevisionItem } from "@/components/requests/RevisionsBox";
import type { createClient } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof createClient>>;

// A request's revision requests, newest first (Release 3). Names come from
// profiles, which requesters can read only for themselves: on their page a
// team member shows as `teamLabel`.
export async function loadRevisions(
  supabase: Supabase,
  requestId: string,
  options: { viewerId: string; teamLabel?: string },
): Promise<RevisionItem[]> {
  const { data, error } = await supabase
    .from("revision_requests")
    .select(
      "id, round, body, status, on_behalf, created_at, edited_at, started_at, resolved_at, resolved_note, created_by, creator:profiles!revision_requests_created_by_fkey(full_name), starter:profiles!revision_requests_started_by_fkey(full_name), resolver:profiles!revision_requests_resolved_by_fkey(full_name)",
    )
    .eq("request_id", requestId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  const team = options.teamLabel ?? null;
  return (data ?? []).map((v) => ({
    id: v.id,
    round: v.round,
    body: v.body,
    status: v.status,
    on_behalf: v.on_behalf,
    created_at: v.created_at,
    edited_at: v.edited_at,
    started_at: v.started_at,
    resolved_at: v.resolved_at,
    resolved_note: v.resolved_note,
    creator: v.created_by === options.viewerId && team ? "You" : (v.creator?.full_name ?? team),
    starter: v.starter?.full_name ?? team,
    resolver: v.resolver?.full_name ?? team,
  }));
}
