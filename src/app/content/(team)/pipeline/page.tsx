import { requireStaff } from "@/lib/auth";
import { PIPELINE_VIEWS, type PipelineView } from "@/lib/content";
import { createClient } from "@/lib/supabase/server";
import { ContentPipelineTable } from "./ContentPipelineTable";
import { loadRequestList } from "./load";

// Content Pipeline (owner, Dec 28; views Dec 29): every active content request,
// one status view at a time (?status=, also in the left menu's dropdown).
export default async function ContentPipelinePage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await requireStaff();
  const { status } = await searchParams;
  const view = (PIPELINE_VIEWS.find((v) => v.key === status)?.key ?? "all") as PipelineView;
  const supabase = await createClient();
  const { requests, teams } = await loadRequestList(supabase, "pipeline");
  return (
    <ContentPipelineTable
      requests={requests}
      teams={teams}
      view={view}
      title="Content Pipeline"
      description="Track all content requests. Canceled and returned requests are under Inactive Requests."
    />
  );
}
