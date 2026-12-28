import Link from "next/link";
import { BarList, type BarDatum } from "@/components/charts/BarList";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { todayInManila } from "@/lib/dates";
import { foldShares } from "@/components/charts/palette";
import { COLOR_FIELD, type FieldValue, isOther, NOT_APPLICABLE, timeText } from "@/lib/planner";
import { loadDates } from "@/lib/planner-data";
import { createClient } from "@/lib/supabase/server";
import { PlatformIcon } from "@/components/planner/PlatformIcon";
import { DaysSection } from "./DaysSection";
import { EventsSection } from "./EventsSection";
import { NOT_ANSWERED, ShareCard, type Slice } from "./ShareCard";
import { cn } from "@/lib/utils";

// The single-answer questions shown as pies (owner, Dec 18), in this order.
// Their names come from Planner Settings, so renames show here too.
// Service (owner, Dec 18) takes several answers per entry: see ShareCard multi.
const PIE_FIELDS = [COLOR_FIELD, "service", "industry", "content_type", "asset_type"];
const MUTED = "#d1d5db";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// Social Media Planner reports (owner, Dec 16): posts on the calendar in a
// year or one month (by date to publish): how many are published, planned or
// placeholders; shares by campaign, asset type, content promoted and
// platform; and the usual posting time, overall and per campaign.
// Easier to read (owner, Dec 18): Key points in plain words on top, the
// single-answer questions (campaign, industry, content, artwork type) as pies
// with a takeaway each, and a switch to count only what was published.
export default async function PlannerReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string; month?: string; show?: string }>;
}) {
  const sp = await searchParams;
  const thisYear = Number(todayInManila().slice(0, 4));
  const year = /^\d{4}$/.test(sp.year ?? "") ? Number(sp.year) : thisYear;
  // Opens on the current month (owner, Dec 18); Whole year is month=all.
  const month =
    sp.month === "all"
      ? null
      : /^(0?[1-9]|1[0-2])$/.test(sp.month ?? "")
        ? Number(sp.month)
        : Number(todayInManila().slice(5, 7));
  const from = `${year}-${String(month ?? 1).padStart(2, "0")}-01`;
  const publishedOnly = sp.show === "published";
  const to = month ? new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10) : `${year}-12-31`;

  const supabase = await createClient();
  const [{ data, error }, { count: ideas }, { data: pieFields }, dates] = await Promise.all([
    supabase
      .from("social_posts")
      .select("status, publish_date, publish_time, fields, design_request_id")
      .gte("publish_date", from)
      .lte("publish_date", to),
    supabase.from("social_posts").select("id", { count: "exact", head: true }).eq("status", "idea"),
    supabase.from("social_fields").select("key, label, field_type, option_colors").in("key", PIE_FIELDS),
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
  const colors = (pieFields?.find((f) => f.key === COLOR_FIELD)?.option_colors ?? {}) as Record<string, string>;
  // What the share charts count: everything on the calendar, or only what
  // went out (Published).
  const counted = publishedOnly ? posts.filter((p) => p.status === "published") : posts;

  // One pie per question: answers largest first (past 7, "All others"), then
  // Not applicable and Not answered in grey. Typed-in "Other: …" answers are
  // grouped. Campaign slices keep their calendar colours when every one has one.
  const pie = (key: string): Slice[] => {
    const m = new Map<string, number>();
    let na = 0;
    let none = 0;
    for (const p of counted) {
      const v = p.fields[key];
      const list = (Array.isArray(v) ? v : v ? [v] : []).filter(Boolean);
      if (list.length === 0) none++;
      for (const x of list) {
        if (x === NOT_APPLICABLE) na++;
        else {
          const label = isOther(x) ? "Other (typed in)" : x;
          m.set(label, (m.get(label) ?? 0) + 1);
        }
      }
    }
    const folded = foldShares(
      [...m.entries()].map(([label, value]) => ({ label, value })),
      undefined,
      "All others",
    );
    const own = key === COLOR_FIELD && folded.every((d) => colors[d.label]);
    return [
      ...folded.map((d) => ({ ...d, color: own ? colors[d.label] : d.color })),
      ...(na ? [{ label: "Not applicable", value: na, color: MUTED, muted: true }] : []),
      ...(none ? [{ label: NOT_ANSWERED, value: none, color: MUTED, muted: true }] : []),
    ];
  };
  const pies = PIE_FIELDS.flatMap((key) => {
    const f = pieFields?.find((x) => x.key === key);
    return f ? [{ key, label: f.label, multi: f.field_type === "multi_select", slices: pie(key) }] : [];
  });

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
      scheduled: list.filter((p) => p.status === "scheduled").length,
      planned: list.filter((p) => p.status === "planned").length,
      placeholder: list.filter((p) => p.status === "placeholder").length,
    };
  });

  const period = month ? `${MONTHS[month - 1]} ${year}` : String(year);
  const link = (y: number, m: number | null, show = publishedOnly) =>
    `/planner/reports?year=${y}&month=${m ?? "all"}${show ? "&show=published" : ""}`;
  const share = (v: number, of: number) => (of ? `${Math.round((v / of) * 100)}%` : "0%");

  // Key points: one short sentence per finding, in plain words.
  const platformTop = shares("platforms").filter((d) => d.label !== "Not set" && d.label !== NOT_APPLICABLE)[0];
  const points: string[] = [];
  const published = count("published");
  if (total === 0) points.push(`No entries are on the calendar for ${period} yet.`);
  else {
    const left = total - published;
    points.push(
      `${total} ${total === 1 ? "entry is" : "entries are"} on the calendar for ${period}. ` +
        `${published} ${published === 1 ? "is" : "are"} published (${share(published, total)})` +
        (left ? `, ${left} still to go.` : "."),
    );
    for (const p of pies) {
      const top = p.slices.find((x) => !x.muted);
      if (top)
        points.push(
          `${p.label}: mostly ${top.label} (${p.multi ? "on " : ""}${top.value} of ${counted.length}${publishedOnly ? " published" : ""} entries, ${share(top.value, counted.length)}).`,
        );
    }
    if (platformTop)
      points.push(`Most used platform: ${platformTop.label} (on ${platformTop.value} of ${total} entries).`);
    if (overall) points.push(`Usual posting time: ${overall.time}.`);
  }
  const pill = (on: boolean) =>
    cn(
      "rounded-md px-2.5 py-1 text-sm",
      on ? "bg-brand-soft font-medium text-brand" : "text-muted-foreground hover:bg-muted hover:text-foreground",
    );

  return (
    <div className="space-y-6">
      {/* Stays in view under the planner tabs (owner, Dec 17). */}
      <div className="z-20 -mx-4 flex flex-wrap items-center gap-2 border-b bg-background/95 px-4 py-2 backdrop-blur sm:-mx-6 sm:px-6 md:sticky md:top-[calc(3.5rem+var(--strip-h))] 2xl:-mx-10 2xl:px-10">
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

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
        {[
          ["On the calendar", total, "bg-muted/60"],
          ["Published", count("published"), "bg-emerald-50 dark:bg-emerald-500/10"],
          ["Scheduled", count("scheduled"), "bg-sky-50 dark:bg-sky-500/10"],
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
        Counted by the entry&apos;s date to publish, {period}. Cancelled entries are left out of everything else. Ideas
        not yet on the calendar: {ideas ?? 0}.
      </p>

      <Card>
        <CardHeader>
          <CardTitle>Key points</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="list-disc space-y-1.5 pl-5 text-sm">
            {points.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">What we&apos;re releasing</h2>
            <p className="text-sm text-muted-foreground">
              Each chart shows how the {counted.length} {publishedOnly ? "published " : ""}
              {counted.length === 1 ? "entry" : "entries"} split by one question. Hover a slice for its number.
            </p>
          </div>
          <div className="flex rounded-lg bg-muted p-1 text-sm">
            <Link href={link(year, month, false)} className={pill(!publishedOnly)}>
              Everything on the calendar
            </Link>
            <Link href={link(year, month, true)} className={pill(publishedOnly)}>
              Published only
            </Link>
          </div>
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          {pies.map((p) => (
            <ShareCard
              key={p.key}
              title={p.label}
              description={`Share of the ${counted.length} ${publishedOnly ? "published " : ""}entries in ${period}.`}
              slices={p.slices}
              total={counted.length}
              multi={p.multi}
            />
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold">Where and when</h2>
          <p className="text-sm text-muted-foreground">Platforms and posting times for everything on the calendar.</p>
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Platforms</CardTitle>
              <CardDescription>An entry on two platforms counts for each.</CardDescription>
            </CardHeader>
            <CardContent>
              <BarList
                data={shares("platforms").map((d) =>
                  d.label === "Not set" || d.label === NOT_APPLICABLE
                    ? d
                    : { ...d, icon: <PlatformIcon name={d.label} size={18} /> },
                )}
                unit="entries"
                total={total}
                emptyText="No entries in this period."
              />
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
      </section>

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
                  <th className="px-3 py-2 font-medium">Scheduled</th>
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
                    <td className="px-3 py-2">{m.scheduled}</td>
                    <td className="px-3 py-2">{m.planned}</td>
                    <td className="px-3 py-2">{m.placeholder}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {/* Company events by type, service and industry (owner, Dec 23). */}
      <EventsSection from={from} to={to} period={period} wholeYear={month === null} dates={dates} />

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
