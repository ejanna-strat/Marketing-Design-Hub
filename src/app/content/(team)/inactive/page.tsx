import { ContentPipelineTable } from "@/app/content/(team)/pipeline/ContentPipelineTable";
import { loadRequestList } from "@/app/content/(team)/pipeline/load";
import { SummaryBox, shareOf } from "@/components/SummaryBox";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

// Inactive Requests (owner, Dec 29), like Creative Hub's, with tiles: total
// inactive (share of all requests), returned and canceled (shares of
// inactive), and inactive requests with a deal.
export default async function Page() {
  await requireStaff();
  const supabase = await createClient();
  const [{ requests, teams }, { count }] = await Promise.all([
    loadRequestList(supabase, "inactive"),
    supabase.from("content_requests").select("id", { count: "exact", head: true }),
  ]);
  const total = requests.length;
  const returned = requests.filter((r) => r.status === "returned").length;
  const cancelled = requests.filter((r) => r.status === "cancelled").length;
  const deals = requests.filter((r) => r.is_deal).length;
  return (
    <ContentPipelineTable
      requests={requests}
      teams={teams}
      title="Inactive Requests"
      description="Canceled and returned content requests."
      statusFilter
      summary={
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <SummaryBox
            title="Total inactive"
            value={total}
            rate={shareOf(total, count ?? 0)}
            lines={["% of all content requests"]}
          />
          <SummaryBox title="Returned" value={returned} rate={shareOf(returned, total)} lines={["% of inactive"]} />
          <SummaryBox title="Canceled" value={cancelled} rate={shareOf(cancelled, total)} lines={["% of inactive"]} />
          <SummaryBox
            title="Inactive with a deal"
            value={deals}
            rate={shareOf(deals, total)}
            lines={["% of inactive"]}
          />
        </div>
      }
    />
  );
}
