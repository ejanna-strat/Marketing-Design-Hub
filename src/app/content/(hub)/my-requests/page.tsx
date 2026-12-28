import { PlusIcon } from "lucide-react";
import Link from "next/link";
import { ContentPipelineTable } from "@/app/content/(team)/pipeline/ContentPipelineTable";
import { loadRequestList } from "@/app/content/(team)/pipeline/load";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

// The signed-in person's own content requests (owner, Dec 28), with Creative
// Hub's Show switch, filters and sortable columns (owner, Dec 29).
export default async function MyContentRequestsPage() {
  const user = await requireUser();
  const supabase = await createClient();
  const { requests, teams } = await loadRequestList(supabase, "mine", user.id);
  return (
    <ContentPipelineTable
      requests={requests}
      teams={teams}
      mine
      show="requester"
      title="My Requests"
      description="The content requests you filed."
      actions={
        <Button asChild>
          <Link href="/content/requests/new">
            <PlusIcon />
            New Content Request
          </Link>
        </Button>
      }
    />
  );
}
