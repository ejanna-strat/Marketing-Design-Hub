import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireStaff } from "@/lib/auth";
import { CONTENT_STATUS_LABELS, MOVING_CONTENT_STATUSES } from "@/lib/content";
import { loadContentData, summarize } from "@/lib/content-analytics";
import { todayInManila } from "@/lib/dates";
import { loadOffDays } from "@/lib/holidays";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { BarCard, ContentFlow, DealsCard, DonutCard, FeedbackCard } from "./parts";

// Content Hub Dashboard (owner, Dec 29): a year-to-date report like Creative
// Hub's, plus library items archived this year.
export default async function ContentDashboardPage() {
  await requireStaff();
  const supabase = await createClient();
  const today = todayInManila();
  const year = today.slice(0, 4);
  const [data, off] = await Promise.all([loadContentData(supabase), loadOffDays(supabase)]);
  const s = summarize(data, `${year}-01-01`, today, off);
  // Open work right now, whatever year it was filed.
  const open = MOVING_CONTENT_STATUSES.map((st) => ({
    status: st,
    count: data.rows.filter((r) => r.status === st).length,
  }));
  const totalOpen = open.reduce((n, o) => n + o.count, 0);
  const active = s.total - s.inactive;

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold">Content Pipeline {year} YTD</h1>
        <p className="text-muted-foreground">Content requests filed this year, open work and feedback at a glance.</p>
      </div>

      <ContentFlow s={s} period={`${year} year to date`} />

      <div className="grid gap-4 lg:grid-cols-2">
        <FeedbackCard s={s} />
        <DealsCard s={s} title="Requests with Associated Deals this year" />
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Open work</CardTitle>
            <CardDescription>{totalOpen} requests being worked on now</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="grid gap-2 sm:grid-cols-2">
              {open.map((o) => (
                <li key={o.status}>
                  <Link
                    href={`/content/in-progress?status=${o.status}`}
                    className={cn(
                      "flex items-center justify-between rounded-lg border px-4 py-3 transition-colors",
                      o.count > 0
                        ? "border-amber-300 bg-amber-50 text-amber-950 hover:border-amber-400 hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300 dark:hover:bg-amber-500/20"
                        : "text-muted-foreground hover:border-brand hover:bg-brand-soft/50",
                    )}
                  >
                    <span className={cn("text-sm", o.count > 0 && "font-medium")}>
                      {CONTENT_STATUS_LABELS[o.status]}
                    </span>
                    <span className="text-lg font-semibold">{o.count}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
        <DonutCard title="Requests per team" data={s.byTeam} total={s.total} />
        <BarCard
          title="Top 5 asset types"
          description={`Share of this year's ${active} active requests (Returned and Canceled not counted)`}
          data={s.byAssetType}
          total={active}
          limit={5}
        />
        <BarCard
          title="Top 5 campaigns"
          description={`Share of this year's ${active} active requests`}
          data={s.byCampaign}
          total={active}
          limit={5}
        />
      </div>
    </div>
  );
}
