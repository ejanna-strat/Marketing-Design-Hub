import { addDays, format, parseISO } from "date-fns";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { dateColor, dateMatches, EVENT_TYPE_LABELS, type EventType, type SocialDate } from "@/lib/planner";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

type Day = {
  date: string;
  month: number;
  weekday: boolean;
  greyed: boolean;
  special: SocialDate[];
  events: SocialDate[];
  prepare: number;
  posts: number;
};

const avg = (list: Day[]) => (list.length ? list.reduce((n, d) => n + d.posts, 0) / list.length : null);
const fmt = (v: number | null) => (v === null ? "—" : v.toFixed(1));

// Holidays, events and special days in the period, and how posting changes
// around them (owner, Dec 16): greyed-out days vs regular weekdays, and posts
// on event days. Counts each day a holiday or event falls on.
export function DaysSection({
  from,
  to,
  wholeYear,
  dates,
  postDates,
}: {
  from: string;
  to: string;
  wholeYear: boolean;
  dates: SocialDate[];
  // publish_date of every post on the calendar in the period.
  postDates: string[];
}) {
  const perDay = new Map<string, number>();
  for (const d of postDates) perDay.set(d, (perDay.get(d) ?? 0) + 1);

  const days: Day[] = [];
  for (let d = parseISO(from); format(d, "yyyy-MM-dd") <= to; d = addDays(d, 1)) {
    const key = format(d, "yyyy-MM-dd");
    const matches = dates.filter((x) => dateMatches(x, key));
    days.push({
      date: key,
      month: d.getMonth() + 1,
      weekday: d.getDay() !== 0 && d.getDay() !== 6,
      greyed: matches.some((x) => x.blocked),
      special: matches.filter((x) => !x.event_type),
      events: matches.filter((x) => x.event_type),
      prepare: matches.filter((x) => x.on_calendar).length,
      posts: perDay.get(key) ?? 0,
    });
  }

  const byCategory = new Map<string, { count: number; color: string }>();
  for (const d of days)
    for (const x of d.special) {
      const name = x.category?.name ?? "Other";
      const row = byCategory.get(name) ?? { count: 0, color: dateColor(x) };
      row.count += 1;
      byCategory.set(name, row);
    }
  const byEventType = new Map<EventType, number>();
  for (const d of days)
    for (const x of d.events) byEventType.set(x.event_type!, (byEventType.get(x.event_type!) ?? 0) + 1);

  const specialCount = days.reduce((n, d) => n + d.special.length, 0);
  const eventCount = days.reduce((n, d) => n + d.events.length, 0);
  const prepareCount = days.reduce((n, d) => n + d.prepare, 0);
  const greyedDays = days.filter((d) => d.greyed);
  const regular = days.filter((d) => d.weekday && !d.greyed && d.events.length === 0);
  const eventDays = days.filter((d) => d.events.length > 0);
  const postsOnEventDays = eventDays.reduce((n, d) => n + d.posts, 0);
  const avgRegular = avg(regular);
  const avgGreyed = avg(greyedDays);
  const avgEvent = avg(eventDays);

  // Plain-language takeaways.
  const notes: string[] = [];
  if (avgRegular !== null && avgGreyed !== null && greyedDays.length) {
    const diff = avgGreyed - avgRegular;
    notes.push(
      Math.abs(diff) < 0.1
        ? `Greyed-out days had about as many entries as regular weekdays (${fmt(avgGreyed)} a day).`
        : `Greyed-out days averaged ${fmt(avgGreyed)} entries a day vs ${fmt(avgRegular)} on regular weekdays (${diff < 0 ? "fewer" : "more"}).`,
    );
  }
  if (avgRegular !== null && avgEvent !== null && eventDays.length)
    notes.push(
      `Company event days averaged ${fmt(avgEvent)} entries vs ${fmt(avgRegular)} on regular weekdays; ${postsOnEventDays} ${postsOnEventDays === 1 ? "entry" : "entries"} went out on company event days.`,
    );
  if (prepareCount)
    notes.push(
      `${prepareCount} holiday${prepareCount === 1 ? "" : "s"} or company event${prepareCount === 1 ? "" : "s"} asked to prepare an entry, so expect about that many extra entries.`,
    );

  const months = wholeYear
    ? MONTHS.map((label, i) => {
        const list = days.filter((d) => d.month === i + 1);
        const working = list.filter((d) => d.weekday && !d.greyed);
        return {
          label,
          posts: list.reduce((n, d) => n + d.posts, 0),
          greyed: list.filter((d) => d.greyed).length,
          special: list.reduce((n, d) => n + d.special.length, 0),
          events: list.reduce((n, d) => n + d.events.length, 0),
          prepare: list.reduce((n, d) => n + d.prepare, 0),
          perWorkingDay: working.length ? working.reduce((n, d) => n + d.posts, 0) / working.length : null,
        };
      })
    : [];

  const tile = (label: string, value: number | string, note: string, tone: string) => (
    <div className={`rounded-xl px-4 py-3 ${tone}`}>
      <p className="text-sm font-medium">{label}</p>
      <p className="text-3xl font-bold tabular-nums">{value}</p>
      <p className="text-xs text-muted-foreground">{note}</p>
    </div>
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>Holidays, company events and special days</CardTitle>
        <CardDescription>
          How holidays, birthdays, awareness days and events line up with the number of entries. Each day a holiday or
          event falls on counts once.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {tile(
            "Holidays and special days",
            specialCount,
            "Holidays, birthdays, awareness days…",
            "bg-rose-50 dark:bg-rose-500/10",
          )}
          {tile("Company events", eventCount, "Live, online and hybrid", "bg-teal-50 dark:bg-teal-500/10")}
          {tile("Greyed-out days", greyedDays.length, "Days shaded on the calendar", "bg-muted/60")}
          {tile("Prepare an entry", prepareCount, "Reminders to prepare an entry for a day", "bg-brand-soft")}
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          {[
            ["Regular weekday", avgRegular, `${regular.length} days`],
            ["Greyed-out day", avgGreyed, `${greyedDays.length} days`],
            ["Company event day", avgEvent, `${eventDays.length} days`],
          ].map(([label, value, note]) => (
            <div key={String(label)} className="rounded-lg border px-4 py-3">
              <p className="text-xs text-muted-foreground">Entries per {String(label).toLowerCase()}</p>
              <p className="text-2xl font-semibold tabular-nums">{fmt(value as number | null)}</p>
              <p className="text-xs text-muted-foreground">{String(note)}</p>
            </div>
          ))}
        </div>

        {notes.length > 0 && (
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <p className="text-sm font-medium">By category</p>
            {byCategory.size === 0 ? (
              <p className="text-sm text-muted-foreground">None in this period.</p>
            ) : (
              <ul className="max-w-xs space-y-1 text-sm">
                {[...byCategory.entries()]
                  .sort((a, b) => b[1].count - a[1].count)
                  .map(([name, row]) => (
                    <li key={name} className="flex items-center gap-2">
                      <span className="size-2.5 rounded-full" style={{ backgroundColor: row.color }} />
                      <span className="flex-1">{name}</span>
                      <span className="tabular-nums">{row.count}</span>
                    </li>
                  ))}
              </ul>
            )}
          </div>
          <div className="space-y-2">
            <p className="text-sm font-medium">Company events by type</p>
            {byEventType.size === 0 ? (
              <p className="text-sm text-muted-foreground">None in this period.</p>
            ) : (
              <ul className="max-w-xs space-y-1 text-sm">
                {(Object.keys(EVENT_TYPE_LABELS) as EventType[])
                  .filter((t) => byEventType.get(t))
                  .map((t) => (
                    <li key={t} className="flex items-center gap-2">
                      <span className="flex-1">{EVENT_TYPE_LABELS[t]}</span>
                      <span className="tabular-nums">{byEventType.get(t)}</span>
                    </li>
                  ))}
              </ul>
            )}
          </div>
        </div>

        {wholeYear && (
          <div className="overflow-x-auto">
            <table className="zebra w-full text-sm">
              <thead>
                <tr className="border-b text-right text-muted-foreground">
                  <th className="px-3 py-2 text-left font-medium">Month</th>
                  <th className="px-3 py-2 font-medium">Entries</th>
                  <th className="px-3 py-2 font-medium">Greyed-out days</th>
                  <th className="px-3 py-2 font-medium">Holidays & special days</th>
                  <th className="px-3 py-2 font-medium">Company events</th>
                  <th className="px-3 py-2 font-medium">Prepare an entry</th>
                  <th className="px-3 py-2 font-medium">Entries per working day</th>
                </tr>
              </thead>
              <tbody>
                {months.map((m) => (
                  <tr key={m.label} className="border-b text-right tabular-nums last:border-0">
                    <td className="px-3 py-2 text-left">{m.label}</td>
                    <td className="px-3 py-2">{m.posts}</td>
                    <td className="px-3 py-2">{m.greyed}</td>
                    <td className="px-3 py-2">{m.special}</td>
                    <td className="px-3 py-2">{m.events}</td>
                    <td className="px-3 py-2">{m.prepare}</td>
                    <td className="px-3 py-2">{fmt(m.perWorkingDay)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-xs text-muted-foreground">Working days are weekdays that aren&apos;t greyed out.</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
