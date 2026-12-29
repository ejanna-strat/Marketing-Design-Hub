import Link from "next/link";
import { BarList } from "@/components/charts/BarList";
import { foldShares } from "@/components/charts/palette";
import { ShareDonut } from "@/components/charts/ShareDonut";
import { MetricRows } from "@/components/MetricRows";
import { SummaryBox } from "@/components/SummaryBox";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { type ContentSummary, daysLabel, rateOf, starsLabel } from "@/lib/content-analytics";
import { formatPeso } from "@/lib/money";

// Pieces shared by the Content Hub Dashboard and Analytics (owner, Dec 29),
// in Creative Hub's look.

export function ContentFlow({ s, period, links = true }: { s: ContentSummary; period: string; links?: boolean }) {
  const href = (h: string) => (links ? h : undefined);
  return (
    <MetricRows
      period={period}
      rows={[
        {
          label: "All requests",
          basis: "% of total requests",
          tiles: [
            {
              label: "Total requests",
              value: s.total,
              note: "Filed in the period",
              tone: "slate",
              href: href("/content/pipeline"),
            },
            {
              label: "Waiting for the writer",
              value: s.waiting,
              rate: rateOf(s.waiting, s.total),
              note: "New, not yet accepted",
              tone: "sky",
              href: href("/content/pipeline?status=new_request"),
            },
            {
              label: "Accepted",
              value: s.accepted,
              rate: rateOf(s.accepted, s.total),
              note: "Accepted by the writer",
              tone: "blue",
              href: href("/content/in-progress"),
            },
            {
              label: "Inactive",
              value: s.inactive,
              rate: rateOf(s.inactive, s.total),
              note: "Returned or canceled",
              tone: "grey",
              href: href("/content/inactive"),
            },
          ],
        },
        {
          label: "Accepted work",
          basis: "% of accepted requests",
          tiles: [
            {
              label: "Open",
              value: s.open,
              rate: rateOf(s.open, s.accepted),
              note: "Still being worked on",
              tone: "amber",
              href: href("/content/in-progress"),
            },
            {
              label: "Completed",
              value: s.completed,
              rate: rateOf(s.completed, s.accepted),
              note: "Done and in the Library",
              tone: "green",
              href: href("/content/completed"),
            },
            {
              label: "On hold",
              value: s.onHold,
              rate: rateOf(s.onHold, s.accepted),
              note: "Paused",
              tone: "orange",
              href: href("/content/pipeline?view=on_hold"),
            },
          ],
        },
        {
          label: "Turnaround and library",
          basis: "requests completed in the period",
          tiles: [
            {
              label: "Average turnaround",
              value: daysLabel(s.turnaround),
              note: `Working days, ${s.completedIn} completed`,
              tone: "violet",
            },
            {
              label: "Average review rounds",
              value: s.rounds === null ? "—" : s.rounds.toFixed(1),
              note: `${s.reviewedCount} went through review`,
              tone: "blue",
            },
            {
              label: "Date Needed met",
              value: s.met,
              rate: rateOf(s.met, s.completedIn),
              note: "Completed on or before it",
              tone: "green",
            },
            {
              label: "Archived",
              value: s.archived,
              note: "Library items archived",
              tone: "grey",
              href: href("/content/archive"),
            },
          ],
        },
      ]}
    />
  );
}

export function FeedbackCard({ s }: { s: ContentSummary }) {
  return (
    <Link href="/content/feedback" className="block rounded-xl transition-shadow hover:shadow-md">
      <Card className="h-full">
        <CardHeader>
          <CardDescription>Feedback on content</CardDescription>
          <CardTitle className="text-2xl">{s.feedback.count} responses</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-3 gap-3 text-sm">
          {(
            [
              ["Content", s.feedback.content],
              ["Design / Layout", s.feedback.design],
              ["Process", s.feedback.process],
            ] as const
          ).map(([label, v]) => (
            <div key={label}>
              <p className="text-muted-foreground">{label}</p>
              <p className="text-xl font-semibold">{starsLabel(v)}</p>
            </div>
          ))}
        </CardContent>
      </Card>
    </Link>
  );
}

export function DealsCard({ s, title }: { s: ContentSummary; title: string }) {
  return (
    <Link href="/content/deals" className="block rounded-xl transition-shadow hover:shadow-md">
      <Card className="h-full">
        <CardHeader>
          <CardDescription>{title}</CardDescription>
          <CardTitle className="text-2xl">{s.deals.total}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-1 text-sm">
          <p className="text-muted-foreground">
            {s.deals.pending} pending · {s.deals.completed} completed · {s.deals.inactive} inactive
          </p>
          <p className="text-muted-foreground">Total deal size (canceled and returned not counted)</p>
          <p className="text-xl font-semibold">{formatPeso(s.deals.size)}</p>
        </CardContent>
      </Card>
    </Link>
  );
}

export function DonutCard({
  title,
  data,
  total,
  unit = "requests",
}: {
  title: string;
  data: { label: string; value: number }[];
  total: number;
  unit?: string;
}) {
  const shares = foldShares(data);
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent>
        {shares.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">No data yet.</p>
        ) : (
          <div className="flex flex-col items-center gap-8 sm:flex-row sm:items-start">
            <ShareDonut data={shares} unit={unit} />
            <table className="w-full max-w-xl text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="py-2 font-medium">Name</th>
                  <th className="py-2 text-right font-medium">Requests</th>
                  <th className="py-2 text-right font-medium">Rate</th>
                </tr>
              </thead>
              <tbody>
                {shares.map((t) => (
                  <tr key={t.label} className="border-b last:border-0">
                    <td className="py-2">
                      <span className="flex items-center gap-2">
                        <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: t.color }} />
                        {t.label}
                      </span>
                    </td>
                    <td className="py-2 text-right tabular-nums">{t.value}</td>
                    <td className="py-2 text-right tabular-nums">{rateOf(t.value, total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function BarCard({
  title,
  description,
  data,
  total,
  limit,
}: {
  title: string;
  description: string;
  data: { label: string; value: number }[];
  total: number;
  limit?: number;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        <BarList data={limit ? data.slice(0, limit) : data} total={total} />
      </CardContent>
    </Card>
  );
}

export function InactiveTiles({ s }: { s: ContentSummary }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <SummaryBox
        title="Total inactive"
        value={s.inactive}
        rate={rateOf(s.inactive, s.total)}
        lines={["% of requests filed"]}
      />
      <SummaryBox title="Returned" value={s.returned} rate={rateOf(s.returned, s.inactive)} lines={["% of inactive"]} />
      <SummaryBox
        title="Canceled"
        value={s.cancelled}
        rate={rateOf(s.cancelled, s.inactive)}
        lines={["% of inactive"]}
      />
      <SummaryBox
        title="Inactive with a deal"
        value={s.inactiveDeals}
        rate={rateOf(s.inactiveDeals, s.inactive)}
        lines={["% of inactive"]}
      />
    </div>
  );
}
