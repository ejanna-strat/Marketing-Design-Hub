import { foldShares } from "@/components/charts/palette";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { isOther, NOT_APPLICABLE, type SocialDate } from "@/lib/planner";
import { NOT_ANSWERED, ShareCard, type Slice } from "./ShareCard";

const MUTED = "#d1d5db";
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const EVENT = { one: "company event", many: "company events" };

// Company events in the period (owner, Dec 23): external events joined by
// Type of event, Service and Industry; internal events held by Type of event;
// month by month for a whole year. Placeholders (date not final) are counted
// apart and left out of the breakdowns.
export function EventsSection({
  from,
  to,
  period,
  wholeYear,
  dates,
}: {
  from: string;
  to: string;
  period: string;
  wholeYear: boolean;
  dates: SocialDate[];
}) {
  const dayOf = (x: SocialDate) =>
    x.year && x.day ? `${x.year}-${String(x.month).padStart(2, "0")}-${String(x.day).padStart(2, "0")}` : "";
  const inPeriod = dates.filter((x) => x.event_type && dayOf(x) >= from && dayOf(x) <= to);
  const placeholders = inPeriod.filter((x) => x.tentative).length;
  const confirmed = inPeriod.filter((x) => !x.tentative);
  const external = confirmed.filter((x) => x.audience === "external");
  const internal = confirmed.filter((x) => x.audience === "internal");
  const unsorted = confirmed.length - external.length - internal.length;
  // People who attended, where the count was filled in (owner, Dec 23).
  const pax = external.reduce((n, x) => n + (x.event_attendee_count ?? 0), 0);

  // Answers largest first (past 7, "All others"), typed-in "Other" grouped,
  // Not applicable and Not answered grey and last.
  const pie = (list: SocialDate[], pick: (x: SocialDate) => string[]): Slice[] => {
    const m = new Map<string, number>();
    let na = 0;
    let none = 0;
    for (const x of list) {
      const answers = pick(x).filter(Boolean);
      if (!answers.length) none++;
      for (const a of answers) {
        if (a === NOT_APPLICABLE) na++;
        else {
          const label = isOther(a) ? "Other (typed in)" : a;
          m.set(label, (m.get(label) ?? 0) + 1);
        }
      }
    }
    return [
      ...foldShares(
        [...m.entries()].map(([label, value]) => ({ label, value })),
        undefined,
        "All others",
      ),
      ...(na ? [{ label: "Not applicable", value: na, color: MUTED, muted: true }] : []),
      ...(none ? [{ label: NOT_ANSWERED, value: none, color: MUTED, muted: true }] : []),
    ];
  };
  const kind = (x: SocialDate) => (x.event_kind ? [x.event_kind] : []);

  const tile = (label: string, value: number, note: string) => (
    <div className="rounded-xl border p-4">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="text-3xl font-semibold tabular-nums">{value}</p>
      <p className="text-xs text-muted-foreground">{note}</p>
    </div>
  );

  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">Company events</h2>
        <p className="text-sm text-muted-foreground">
          Company events dated in {period}. Placeholders (date not final yet) are counted apart and left out of the
          breakdowns.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {tile("External events joined", external.length, "Industry, tech and other outside events")}
        {tile("Internal events held", internal.length, "Company-hosted events")}
        {tile("Placeholders", placeholders, "Date not final yet")}
      </div>
      {unsorted > 0 && (
        <p className="text-xs text-muted-foreground">
          {unsorted} {unsorted === 1 ? "company event isn't" : "company events aren't"} marked Internal or External yet,
          so {unsorted === 1 ? "it's" : "they're"} left out below.
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <ShareCard
          title="External events by type of event"
          description={`Share of the ${external.length} external events joined in ${period}.`}
          slices={pie(external, kind)}
          total={external.length}
          unit={EVENT}
        />
        <ShareCard
          title="External events by service"
          description="Each related service ticked on an external event."
          slices={pie(external, (x) => x.event_services ?? [])}
          total={external.length}
          unit={EVENT}
          multi
        />
        <ShareCard
          title="External events by industry"
          description={`Share of the ${external.length} external events joined in ${period}.`}
          slices={pie(external, (x) => (x.event_industry ? [x.event_industry] : []))}
          total={external.length}
          unit={EVENT}
        />
        <ShareCard
          title="External events by participation"
          description={`How we took part in the ${external.length} external events${
            pax ? ` (${pax} ${pax === 1 ? "person" : "people"} attended where counted)` : ""
          }.`}
          slices={pie(external, (x) => x.event_participation ?? [])}
          total={external.length}
          unit={EVENT}
          multi
        />
        <ShareCard
          title="Internal events by type of event"
          description={`Share of the ${internal.length} internal events held in ${period}.`}
          slices={pie(internal, kind)}
          total={internal.length}
          unit={EVENT}
        />
      </div>

      {wholeYear && (
        <Card>
          <CardHeader>
            <CardTitle>Company events by month</CardTitle>
            <CardDescription>Confirmed company events per month; placeholders in their own column.</CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="zebra w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="px-3 py-2 font-medium">Month</th>
                  <th className="px-3 py-2 text-right font-medium">External</th>
                  <th className="px-3 py-2 text-right font-medium">Internal</th>
                  <th className="px-3 py-2 text-right font-medium">Placeholders</th>
                </tr>
              </thead>
              <tbody>
                {MONTHS.map((label, i) => {
                  const m = (x: SocialDate) => x.month === i + 1;
                  return (
                    <tr key={label}>
                      <td className="px-3 py-1.5">{label}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{external.filter(m).length}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{internal.filter(m).length}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">
                        {inPeriod.filter((x) => x.tentative && m(x)).length}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </section>
  );
}
