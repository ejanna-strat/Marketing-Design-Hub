import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ContentPipelineTable } from "./ContentPipelineTable";
import { loadRequestList } from "./load";

// Content Pipeline (owner, Dec 28; views Dec 29): All | New Requests tabs
// (also the left menu's dropdown), then Show: Open (default) / On Hold / All.
// Canceled and returned requests are on Inactive Requests.
export default async function ContentPipelinePage() {
  await requireStaff();
  const supabase = await createClient();
  const { requests, teams } = await loadRequestList(supabase, "pipeline");
  return (
    <ContentPipelineTable
      requests={requests}
      teams={teams}
      title="Content Pipeline"
      description="Track all content requests. Canceled and returned requests are under Inactive Requests."
      tabs={[
        { key: "all", label: "All", statuses: null },
        { key: "new_request", label: "New Requests", statuses: ["new_request"] },
      ]}
      show="pipeline"
    />
  );
}
