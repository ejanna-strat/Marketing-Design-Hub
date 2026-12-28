import { requireStaff } from "@/lib/auth";
import { type ContentRequest, REQUEST_COLUMNS, type Reviewer } from "@/lib/content";
import { createClient } from "@/lib/supabase/server";
import { ContentPipelineTable } from "./ContentPipelineTable";

// Content Pipeline (owner, Dec 28): every content request, like the Design
// Pipeline, with the Content Hub's own statuses (business plan).
export default async function ContentPipelinePage() {
  await requireStaff();
  const supabase = await createClient();
  const [{ data }, { data: teams }] = await Promise.all([
    supabase.from("content_requests").select(REQUEST_COLUMNS).order("created_at", { ascending: false }).limit(2000),
    supabase.from("teams").select("id, name").order("sort_order"),
  ]);
  const requests = (data ?? []).map((r) => ({
    ...r,
    reviewers: (r.reviewers ?? []) as Reviewer[],
  })) as ContentRequest[];
  return <ContentPipelineTable requests={requests} teams={teams ?? []} />;
}
