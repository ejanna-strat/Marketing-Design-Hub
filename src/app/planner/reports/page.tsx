import Link from "next/link";
import { BarList, type BarDatum } from "@/components/charts/BarList";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { todayInManila } from "@/lib/dates";
import { COLOR_FIELD, type FieldValue, timeText } from "@/lib/planner";
import { loadDates } from "@/lib/planner-data";
import { createClient } from "@/lib/supabase/server";
import { DaysSection } from "./DaysSection";
import { cn } from "@/lib/utils";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// Social Media Planner reports (owner, Dec 16): posts on the calendar in a
// year or one month (by date to publish): how many are published, planned or
// placeholders; shares by campaign, asset type, content promoted and
// platform; and the usual posting time, overall and per campaign.
export default async function PlannerReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string; month?: string }>;
}) {
  const sp = await searchParams;
  const thisYear = Number(todayInManila().slice(0, 4));
  const year = /^\d{4}$/.test(sp.year ?? "") ? Number(sp.year) : thisYear;
  const month = /^(0?[1-9]|1[0-2])$/.test(sp.month ?? "") ? Number(sp.month) : null;
  const from = `${year}-${String(month ?? 1).padStart(2, "0")}-01`;
  const to = month ? new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10) : `${year}-12-31`;

  const supabase = await createClient();
  const [{ data, error }, { count: ideas }, { data: field }, dates] = await Promise.all([
    supabase
      .from("social_posts")
      .select("status, publish_date, publish_time, fields, design_request_id")
      .gte("publish_date", from)
      .lte("publish_date", to),
    supabase.from("social_posts").select("id", { count: "exact", head: true }).eq("status", "idea"),
    supabase.from("social_fields").select("option_colors").eq("key", COLOR_FIELD).maybeSingle(),
    loadDates(supabase),
  ]);
  if (error) throw new Error(error.message);
  const loaded = (data ?? []).map((p) => ({ ...p, fields: (p.fields ?? {}) as Record<string, FieldValue> }));
  // Cancelled posts (owner, Dec 16) are counted on their own and left out of
  // everything else.
  const cancelled = loaded.filter((p) => p.status === "cancelled").length;
  const posts = loaded.filter((p) => p.status !== "cancelled");
  const total = posts.length;
  const count = (s: string) => posts.filter((p) => p.status === s).length;
  const colors = (field?.option_colors ?? {}) as Record<string, string>;

  const shares = (key: string): BarDatum[] => {
    const m = new Map<string, number>();
    for (const p of posts) {
      const v = p.fields[key];
      const list = Array.isArray(v) ? v : v ? [v] : ["Not set"];
      for (const x of list) m.set(x, (m.get(x) ?? 0) + 1);
    }
    return [...m.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
  };

  // Usual posting time: by hour, and the most used time per campaign.
  const timed = posts.filter((p) => p.publish_time);
  const byHour = new Map<number, number>();
  for (const p of timed) {
    const h = Number(p.publish_time!.slice(0, 2));
    byHour.set(h, (byHour.get(h) ?? 0) + 1);
  }
  const hours: BarDatum[] = [...byHour.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([h, value]) => ({ label: timeText(`${String(h).padStart(2, "0")}:00`), value }));
  const mostUsed = (list: typeof timed) => {
    const m = new Map<string, number>();
    for (const p of list) m.set(p.publish_time!.slice(0, 5), (m.get(p.publish_time!.slice(0, 5)) ?? 0) + 1);
    const top = [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
    return top ? { time: timeText(top[0]), times: top[1] } : null;
  };
  const overall = mostUsed(timed);
  const campaigns = [...new Set(timed.map((p) => String(p.fields[COLOR_FIELD] ?? "Not set")))].sort();
  const perCampaign = campaigns.map((c) => {
    const list = timed.filter((p) => String(p.fields[COLOR_FIELD] ?? "Not set") === c);
    return { campaign: c, posts: list.length, ...mostUsed(list)! };
  });

  // Month by month (whole year only).
  const months = MONTHS.map((label, i) => {
    const list = posts.filter((p) => Number(p.publish_date!.slice(5, 7)) === i + 1);
    return {
      label,
      total: list.length,
      published: list.filter((p) => p.status === "published").length,
      planned: list.filter((p) => p.status === "planned").length,
      placeholder: list.filter((p) => p.status === "placeholder").length,
    };
  });

  const period = month ? `${MONTHS[month - 1]} ${year}` : String(year);
  const link = (y: number, m: number | null) => `/planner/reports?year=${y}${m ? `&month=${m}` : ""}`;
  const pill = (on: boolean) =>
    cn(
      "rounded-md px-2.5 py-1 text-sm",
      on ? "bg-brand-soft font-medium text-brand" : "text-muted-foreground hover:bg-muted hover:text-foreground",
    );

  return (
    <div className="space-y-6">
      {/* Stays in view under the planner tabs (owner, Dec 17). */}
      <div className="z-20 -mx-4 flex flex-wrap items-center gap-2 border-b bg-background/95 px-4 py-2 backdrop-blur sm:-mx-6 sm:px-6 md:sticky md:top-[113px] 2xl:-mx-10 2xl:px-10">
        <Link href={link(year - 1, month)} className={pill(false)}>
          ‹ {year - 1}
        </Link>
        <span className="text-lg font-semibold">{year}</span>
        <Link href={link(year + 1, month)} className={pill(false)}>
          {year + 1} ›
        </Link>
        <span className="mx-2 h-5 w-px bg-border" />
        <Link href={link(year, null)} className={pill(month === null)}>
          Whole year
        </Link>
        {MONTHS.map((m, i) => (
          <Link key={m} href={link(year, i + 1)} className={pill(month === i + 1)}>
            {m}
          </Link>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        {[
          ["On the calendar", total, "bg-muted/60"],
          ["Published", count("published"), "bg-emerald-50 dark:bg-emerald-500/10"],
          ["Planned", count("planned"), "bg-brand-soft"],
          ["Placeholders", count("placeholder"), "bg-slate-100 dark:bg-slate-800/60"],
          ["Cancelled", cancelled, "bg-slate-50 opacity-80 dark:bg-slate-800/40"],
          [
            "With a design request",
            posts.filter((p) => p.design_request_id).length,
            "bg-violet-50 dark:bg-violet-500/10",
          ],
        ].map(([label, value, tone]) => (
          <div key={String(label)} className={cn("rounded-xl px-4 py-3", String(tone))}>
            <p className="text-sm font-medium">{label}</p>
            <p className="text-3xl font-bold tabular-nums">{value}</p>
            <p className="text-xs text-muted-foreground">
              {label === "On the calendar"
                ? period
                : total
                  ? `${Math.round((Number(value) / total) * 100)}% of the calendar`
                  : "—"}
            </p>
          </div>
        ))}
      </div>
      <p className="text-sm text-muted-foreground">
        By date to publish, {period}. Ideas not yet on the calendar: {ideas ?? 0}.
      </p>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Campaign share</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap gap-3 text-xs">
              {Object.entries(colors).map(([name, c]) => (
                <span key={name} className="inline-flex items-center gap-1">
                  <span className="size-2.5 rounded-full" style={{ backgroundColor: c }} />
                  {name}
                </span>
              ))}
            </div>
            <BarList data={shares(COLOR_FIELD)} unit="entries" total={total} emptyText="No entries in this period." />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Artwork type share</CardTitle>
          </CardHeader>
          <CardContent>
            <BarList data={shares("asset_type")} unit="entries" total={total} emptyText="No entries in this period." />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Type of content promoted</CardTitle>
          </CardHeader>
          <CardContent>
            <BarList
              data={shares("content_type")}
              unit="entries"
              total={total}
              emptyText="No entries in this period."
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Platforms</CardTitle>
            <CardDescription>An entry on two platforms counts for each.</CardDescription>
          </CardHeader>
          <CardContent>
            <BarList data={shares("platforms")} unit="entries" total={total} emptyText="No entries in this period." />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Usual posting time</CardTitle>
            <CardDescription>
              {overall
                ? `Most used: ${overall.time} (${overall.times} of ${timed.length} entries with a time).`
                : "No release times yet."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <BarList data={hours} unit="entries" total={timed.length} emptyText="No release times yet." />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Usual time per campaign</CardTitle>
          </CardHeader>
          <CardContent>
            {perCampaign.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">No release times yet.</p>
            ) : (
              <table className="zebra w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="px-3 py-2 font-medium">Campaign</th>
                    <th className="px-3 py-2 font-medium">Most used time</th>
                    <th className="px-3 py-2 text-right font-medium">Entries with a time</th>
                  </tr>
                </thead>
                <tbody>
                  {perCampaign.map((c) => (
                    <tr key={c.campaign} className="border-b last:border-0">
                      <td className="px-3 py-2">
                        <span className="inline-flex items-center gap-1.5">
                          {colors[c.campaign] && (
                            <span className="size-2.5 rounded-full" style={{ backgroundColor: colors[c.campaign] }} />
                          )}
                          {c.campaign}
                        </span>
                      </td>
                      <td className="px-3 py-2">
                        {c.time} <span className="text-muted-foreground">({c.times}×)</span>
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">{c.posts}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      </div>

      {month === null && (
        <Card>
          <CardHeader>
            <CardTitle>Month by month</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="zebra w-full text-sm">
              <thead>
                <tr className="border-b text-right text-muted-foreground">
                  <th className="px-3 py-2 text-left font-medium">Month</th>
                  <th className="px-3 py-2 font-medium">On the calendar</th>
                  <th className="px-3 py-2 font-medium">Published</th>
                  <th className="px-3 py-2 font-medium">Planned</th>
                  <th className="px-3 py-2 font-medium">Placeholders</th>
                </tr>
              </thead>
              <tbody>
                {months.map((m, i) => (
                  <tr key={m.label} className="border-b text-right tabular-nums last:border-0">
                    <td className="px-3 py-2 text-left">
                      <Link href={link(year, i + 1)} className="text-brand hover:underline">
                        {m.label}
                      </Link>
                    </td>
                    <td className="px-3 py-2">{m.total}</td>
                    <td className="px-3 py-2">{m.published}</td>
                    <td className="px-3 py-2">{m.planned}</td>
                    <td className="px-3 py-2">{m.placeholder}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {/* Holidays, events and special days vs posting (owner, Dec 16). */}
      <DaysSection
        from={from}
        to={to}
        wholeYear={month === null}
        dates={dates}
        postDates={posts.map((p) => p.publish_date!)}
      />
    </div>
  );
}
