import { eachMonthOfInterval, endOfMonth, format, parseISO, subMonths } from "date-fns";
import { PeriodControls } from "@/app/admin/analytics/PeriodControls";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireStaff } from "@/lib/auth";
import { loadContentData, rateOf, summarize, daysLabel } from "@/lib/content-analytics";
import { formatDate, todayInManila } from "@/lib/dates";
import { loadOffDays } from "@/lib/holidays";
import { formatPeso } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import { BarCard, ContentFlow, DealsCard, DonutCard, FeedbackCard, InactiveTiles } from "../dashboard/parts";

const MONTH = /^\d{4}-\d{2}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const JUMPS = [
  { id: "overview", label: "Overview" },
  { id: "types", label: "Asset types" },
  { id: "campaigns", label: "Campaigns" },
  { id: "deals", label: "Deals" },
  { id: "inactive", label: "Inactive" },
  { id: "archived", label: "Archived" },
  { id: "feedback", label: "Feedback" },
];
const th = "px-3 py-2 text-right font-medium whitespace-nowrap";
const td = "px-3 py-2 text-right tabular-nums whitespace-nowrap";

// Content Hub Analytics (owner, Dec 29), like Creative Hub's: Monthly report
// (a month or a custom range) and Month on Month (a year), with asset types,
// campaigns, associated deals, inactive requests and archived library items.
export default async function ContentAnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireStaff();
  const sp = await searchParams;
  const param = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const supabase = await createClient();
  const today = todayInManila();
  const [data, off] = await Promise.all([loadContentData(supabase), loadOffDays(supabase)]);
  const firstDay = data.rows.reduce((m, r) => (r.created_at.slice(0, 10) < m ? r.created_at.slice(0, 10) : m), today);
  const tab = param("tab") === "mom" ? "mom" : "monthly";

  const monthOptions: { value: string; label: string }[] = [];
  for (
    let m = parseISO(`${today.slice(0, 7)}-01`);
    format(m, "yyyy-MM") >= firstDay.slice(0, 7) && monthOptions.length < 6;
    m = subMonths(m, 1)
  )
    monthOptions.push({ value: format(m, "yyyy-MM"), label: format(m, "MMMM yyyy") });
  const years: string[] = [];
  for (let y = Number(today.slice(0, 4)); y >= Number(firstDay.slice(0, 4)); y--) years.push(String(y));

  let from: string;
  let to: string;
  let month: string | null = null;
  let year = today.slice(0, 4);
  let periodLabel: string;
  if (tab === "mom") {
    if (years.includes(param("year"))) year = param("year");
    from = year === firstDay.slice(0, 4) ? `${firstDay.slice(0, 7)}-01` : `${year}-01-01`;
    to = year === today.slice(0, 4) ? today : `${year}-12-31`;
    periodLabel = `${year}, month by month`;
  } else if (DAY.test(param("from")) && DAY.test(param("to")) && param("from") <= param("to")) {
    from = param("from");
    to = param("to");
    periodLabel = `${formatDate(from)} – ${formatDate(to)}`;
  } else {
    month = MONTH.test(param("month")) ? param("month") : today.slice(0, 7);
    from = `${month}-01`;
    const last = format(endOfMonth(parseISO(from)), "yyyy-MM-dd");
    to = last < today ? last : today;
    periodLabel = format(parseISO(from), "MMMM yyyy");
  }
  if (month && !monthOptions.some((m) => m.value === month))
    monthOptions.push({ value: month, label: format(parseISO(`${month}-01`), "MMMM yyyy") });

  const s = summarize(data, from, to, off);
  const active = s.total - s.inactive;
  // Month on Month: one row per month of the year.
  const months =
    tab === "mom"
      ? eachMonthOfInterval({ start: parseISO(from), end: parseISO(to) }).map((m) => {
          const start = format(m, "yyyy-MM-dd");
          const endDay = format(endOfMonth(m), "yyyy-MM-dd");
          return { label: format(m, "MMM yyyy"), s: summarize(data, start, endDay < to ? endDay : to, off) };
        })
      : [];

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold">Analytics</h1>
        <p className="text-muted-foreground">Content Pipeline · {periodLabel}</p>
      </div>
      <PeriodControls
        tab={tab}
        months={monthOptions}
        month={month}
        from={from}
        to={to}
        years={years}
        year={year}
        sections={JUMPS}
      />

      <section id="overview" className="scroll-mt-32 space-y-4">
        <ContentFlow s={s} period={periodLabel} links={false} />
        {tab === "mom" && (
          <Card>
            <CardHeader>
              <CardTitle>Month by month</CardTitle>
              <CardDescription>
                Requests filed each month (their status now); completed, turnaround and archived by the month they
                happened.
              </CardDescription>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="zebra w-full min-w-[900px] text-sm">
                <thead>
                  <tr className="border-b text-muted-foreground">
                    <th className="sticky left-0 bg-inherit px-3 py-2 text-left font-medium">Month</th>
                    <th className={th}>Filed</th>
                    <th className={th}>Accepted</th>
                    <th className={th}>Completed</th>
                    <th className={th}>Avg. turnaround</th>
                    <th className={th}>Date Needed met</th>
                    <th className={th}>Inactive</th>
                    <th className={th}>With a deal</th>
                    <th className={th}>Deal size</th>
                    <th className={th}>Archived</th>
                  </tr>
                </thead>
                <tbody>
                  {months.map((m) => (
                    <tr key={m.label} className="border-b last:border-0">
                      <td className="sticky left-0 bg-inherit px-3 py-2 font-medium whitespace-nowrap">{m.label}</td>
                      <td className={td}>{m.s.total}</td>
                      <td className={td}>{m.s.accepted}</td>
                      <td className={td}>{m.s.completedIn}</td>
                      <td className={td}>{daysLabel(m.s.turnaround)}</td>
                      <td className={td}>
                        {m.s.met} ({rateOf(m.s.met, m.s.completedIn)})
                      </td>
                      <td className={td}>{m.s.inactive}</td>
                      <td className={td}>{m.s.deals.total}</td>
                      <td className={td}>{formatPeso(m.s.deals.size)}</td>
                      <td className={td}>{m.s.archived}</td>
                    </tr>
                  ))}
                  <tr className="border-t-2 font-semibold">
                    <td className="sticky left-0 bg-inherit px-3 py-2">Total</td>
                    <td className={td}>{s.total}</td>
                    <td className={td}>{s.accepted}</td>
                    <td className={td}>{s.completedIn}</td>
                    <td className={td}>{daysLabel(s.turnaround)}</td>
                    <td className={td}>
                      {s.met} ({rateOf(s.met, s.completedIn)})
                    </td>
                    <td className={td}>{s.inactive}</td>
                    <td className={td}>{s.deals.total}</td>
                    <td className={td}>{formatPeso(s.deals.size)}</td>
                    <td className={td}>{s.archived}</td>
                  </tr>
                </tbody>
              </table>
            </CardContent>
          </Card>
        )}
        <DonutCard title="Requests per team" data={s.byTeam} total={s.total} />
      </section>

      <section id="types" className="scroll-mt-32 grid gap-6 xl:grid-cols-2">
        <BarCard
          title="Asset types"
          description={`Share of the ${active} active requests filed (Returned and Canceled not counted)`}
          data={s.byAssetType}
          total={active}
        />
        <Card>
          <CardHeader>
            <CardTitle>Turnaround by asset type</CardTitle>
            <CardDescription>
              Requests completed in the period, working days from the dates being settled
            </CardDescription>
          </CardHeader>
          <CardContent>
            {s.typeTurnaround.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">Nothing completed in this period.</p>
            ) : (
              <table className="zebra w-full text-sm">
                <thead>
                  <tr className="border-b text-muted-foreground">
                    <th className="px-3 py-2 text-left font-medium">Asset type</th>
                    <th className={th}>Completed</th>
                    <th className={th}>Avg. turnaround</th>
                  </tr>
                </thead>
                <tbody>
                  {s.typeTurnaround.map((t) => (
                    <tr key={t.label} className="border-b last:border-0">
                      <td className="px-3 py-2">{t.label}</td>
                      <td className={td}>{t.count}</td>
                      <td className={td}>{daysLabel(t.avg)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      </section>

      <section id="campaigns" className="scroll-mt-32">
        <BarCard
          title="Campaigns"
          description={`Share of the ${active} active requests filed`}
          data={s.byCampaign}
          total={active}
        />
      </section>

      <section id="deals" className="scroll-mt-32 grid gap-6 xl:grid-cols-2">
        <DealsCard s={s} title="Requests with Associated Deals" />
        <BarCard
          title="Deals by asset type"
          description="Requests with a deal, Returned and Canceled not counted"
          data={s.deals.byAssetType}
          total={s.deals.total - s.deals.inactive}
        />
      </section>

      <section id="inactive" className="scroll-mt-32 space-y-3">
        <h2 className="text-lg font-semibold">Inactive requests</h2>
        <InactiveTiles s={s} />
      </section>

      <section id="archived" className="scroll-mt-32">
        <Card>
          <CardHeader>
            <CardDescription>Library items archived in the period</CardDescription>
            <CardTitle className="text-2xl">{s.archived}</CardTitle>
          </CardHeader>
          {tab === "mom" && (
            <CardContent className="flex flex-wrap gap-2 text-sm">
              {months.map((m) => (
                <span key={m.label} className="rounded-md bg-muted px-2 py-1 tabular-nums">
                  {m.label}: <strong>{m.s.archived}</strong>
                </span>
              ))}
            </CardContent>
          )}
        </Card>
      </section>

      <section id="feedback" className="scroll-mt-32">
        <FeedbackCard s={s} />
      </section>
    </div>
  );
}
