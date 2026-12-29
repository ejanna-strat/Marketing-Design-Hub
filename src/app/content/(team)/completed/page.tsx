import { ContentPipelineTable } from "@/app/content/(team)/pipeline/ContentPipelineTable";
import { loadRequestList } from "@/app/content/(team)/pipeline/load";
import { SummaryBox, shareOf } from "@/components/SummaryBox";
import { requireStaff } from "@/lib/auth";
import { manilaDayStart, todayInManila } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

// Completed Requests (owner, Dec 29), like Creative Hub's, with a year-to-date
// tile: requests completed this year, as a share of this year's accepted ones.
export default async function Page() {
  await requireStaff();
  const supabase = await createClient();
  const year = todayInManila().slice(0, 4);
  const yearStart = manilaDayStart(`${year}-01-01`);
  const [{ requests, teams }, { data: yearRows }] = await Promise.all([
    loadRequestList(supabase, "completed"),
    supabase.from("content_requests").select("status, dates_settled_at").gte("created_at", yearStart),
  ]);
  const completed = requests.filter((r) => r.date_completed && r.date_completed >= yearStart).length;
  const accepted = (yearRows ?? []).filter((r) => r.dates_settled_at).length;
  return (
    <ContentPipelineTable
      requests={requests}
      teams={teams}
      title="Completed Requests"
      description="Content requests that are done. Their content is in the Library."
      summary={
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <SummaryBox
            title="Total completed"
            value={completed}
            rate={shareOf(completed, accepted)}
            lines={[`${year} year to date · % of this year's accepted requests`]}
          />
        </div>
      }
    />
  );
}
