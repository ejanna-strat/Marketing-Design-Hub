import { LibraryIcon } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { requireStaff } from "@/lib/auth";
import { CONTENT_STATUS_LABELS, MOVING_CONTENT_STATUSES } from "@/lib/content";
import { createClient } from "@/lib/supabase/server";
import { ContentPipelineTable } from "../pipeline/ContentPipelineTable";
import { loadRequestList } from "../pipeline/load";

// In progress (owner, Dec 29): requests still moving (Accepted → Approved),
// one status at a time (?status=, also in the left menu's dropdown).
export default async function ContentInProgressPage() {
  await requireStaff();
  const supabase = await createClient();
  const { requests, teams } = await loadRequestList(supabase, "moving");
  return (
    <ContentPipelineTable
      requests={requests}
      teams={teams}
      title="In progress"
      description="Content requests still moving: Accepted, In progress, For approval, For revisions and Approved."
      tabs={[
        { key: "all", label: "All", statuses: null },
        ...MOVING_CONTENT_STATUSES.map((s) => ({ key: s, label: CONTENT_STATUS_LABELS[s], statuses: [s] })),
      ]}
      actions={
        <Button asChild variant="outline">
          <Link href="/content/in-progress/library">
            <LibraryIcon />
            Library items in progress
          </Link>
        </Button>
      }
    />
  );
}
