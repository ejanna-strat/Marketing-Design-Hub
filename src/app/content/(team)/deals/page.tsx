import { ContentPipelineTable } from "@/app/content/(team)/pipeline/ContentPipelineTable";
import { loadRequestList } from "@/app/content/(team)/pipeline/load";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

// Deal Requests (owner, Dec 29), like Creative Hub's.
export default async function Page() {
  await requireStaff();
  const supabase = await createClient();
  const { requests, teams } = await loadRequestList(supabase, "deals");
  return (
    <ContentPipelineTable
      requests={requests}
      teams={teams}
      title="Deal Requests"
      description="Content requests associated with a deal."
      showDeal
      statusFilter
    />
  );
}
