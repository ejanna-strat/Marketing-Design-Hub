"use client";

import { format, parseISO } from "date-fns";
import {
  BanIcon,
  CalendarCheckIcon,
  CalendarPlusIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  PlusIcon,
  RepeatIcon,
  SearchIcon,
  SparklesIcon,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  AUDIENCE_LABELS,
  AUDIENCE_STYLES,
  dateColor,
  dateKind,
  dateRuleText,
  datesOn,
  type DateCategory,
  EVENT_COLOR,
  EVENT_TYPE_LABELS,
  eventOptions,
  MONTH_NAMES,
  type PlannerField,
  tagText,
  type SocialDate,
  timeText,
  visibleDays,
} from "@/lib/planner";
import { cn } from "@/lib/utils";
import { FilterMenu } from "../PlannerBoard";
import { CategoriesCard, DateDialog, InternalTypesCard } from "../settings/DatesEditor";

// Key dates (owner, Dec 23; was "Events and special days"): every event, holiday, awareness
// day and birthday falling in the year, January to December under a header
// per month. Yearly dates show in every year. Filters: type, month, search.
// Rows open the same pop-up as the calendar; new ones are added here too.
export function DatesList({
  year,
  today,
  dates,
  categories,
  fields,
  internalTypes,
}: {
  year: string;
  today: string;
  dates: SocialDate[];
  categories: DateCategory[];
  fields: PlannerField[];
  internalTypes: { id: string; name: string }[];
}) {
  const options = useMemo(
    () =>
      eventOptions(
        fields,
        internalTypes.map((t) => t.name),
      ),
    [fields, internalTypes],
  );
  const [kinds, setKinds] = useState<string[]>([]);
  const [months, setMonths] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [viewing, setViewing] = useState<SocialDate | null>(null);
  const [copying, setCopying] = useState<SocialDate | null>(null);
  const [adding, setAdding] = useState<"event" | "holiday" | null>(null);

  // Every day of the year with what falls on it.
  const all: { day: string; date: SocialDate }[] = [];
  for (const [day, list] of datesOn(visibleDays("year", `${year}-01-01`), dates))
    for (const date of list) all.push({ day, date });

  const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches = (x: SocialDate) => {
    const text = [
      x.title,
      x.note,
      x.location,
      x.category?.name,
      x.event_type && EVENT_TYPE_LABELS[x.event_type],
      x.event_kind,
      x.event_industry,
      ...(x.event_services ?? []),
      ...(x.event_participation ?? []),
      x.event_sponsorship,
      x.event_attendees,
      x.event_awards,
      x.event_speakers,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return words.every((w) => text.includes(w));
  };
  const monthOf = (day: string) => String(Number(day.slice(5, 7)));
  const passes = (r: { day: string; date: SocialDate }, except?: "kind" | "month") =>
    (except === "kind" || !kinds.length || kinds.includes(dateKind(r.date))) &&
    (except === "month" || !months.length || months.includes(monthOf(r.day))) &&
    matches(r.date);
  const shown = all.filter((r) => passes(r));

  // Filter choices with counts (the other filters on); empty ones hidden.
  const count = (except: "kind" | "month", key: (r: { day: string; date: SocialDate }) => string) => {
    const out = new Map<string, number>();
    for (const r of all.filter((x) => passes(x, except))) out.set(key(r), (out.get(key(r)) ?? 0) + 1);
    return out;
  };
  const kindCounts = count("kind", (r) => dateKind(r.date));
  const kindOptions = [
    { value: "event", label: "Company events", color: EVENT_COLOR },
    ...categories.map((c) => ({ value: c.id, label: c.name, color: c.color })),
  ]
    .map((k) => ({ ...k, count: kindCounts.get(k.value) ?? 0 }))
    .filter((k) => k.count > 0 || kinds.includes(k.value));
  const monthCounts = count("month", (r) => monthOf(r.day));
  const monthOptions = MONTH_NAMES.map((name, i) => ({
    value: String(i + 1),
    label: name,
    count: monthCounts.get(String(i + 1)) ?? 0,
  })).filter((m) => m.count > 0 || months.includes(m.value));
  const filtering = kinds.length + months.length + words.length > 0;

  const thisYear = today.slice(0, 4);
  const shownMonths = MONTH_NAMES.map((name, i) => ({ name, number: i + 1 })).filter(
    (m) => !months.length || months.includes(String(m.number)),
  );

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-2 text-xl font-semibold">Key dates</h1>
        <Button asChild variant="outline" size="icon" aria-label="Previous year">
          <Link href={`/planner/dates?year=${Number(year) - 1}`}>
            <ChevronLeftIcon />
          </Link>
        </Button>
        <span className="min-w-12 text-center text-lg font-semibold tabular-nums">{year}</span>
        <Button asChild variant="outline" size="icon" aria-label="Next year">
          <Link href={`/planner/dates?year=${Number(year) + 1}`}>
            <ChevronRightIcon />
          </Link>
        </Button>
        {year !== thisYear && (
          <Button asChild variant="outline" size="sm">
            <Link href="/planner/dates">This year</Link>
          </Button>
        )}
        {year === thisYear && (
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              document
                .getElementById(`month-${Number(today.slice(5, 7))}`)
                ?.scrollIntoView({ behavior: "smooth", block: "start" })
            }
          >
            This month
          </Button>
        )}
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <Button className="ml-auto">
              <PlusIcon />
              Add
              <ChevronDownIcon className="size-4 opacity-80" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuItem onSelect={() => setAdding("event")}>
              <CalendarCheckIcon className="size-4" />
              Add company event
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setAdding("holiday")}>
              <SparklesIcon className="size-4" />
              Add special day
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-64">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search names, places, notes"
            className="h-9 pl-8"
            aria-label="Search key dates"
          />
        </div>
        <FilterMenu label="Type" options={kindOptions} value={kinds} onChange={setKinds} />
        <FilterMenu label="Month" options={monthOptions} value={months} onChange={setMonths} />
        {filtering && (
          <>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setKinds([]);
                setMonths([]);
                setSearch("");
              }}
            >
              Clear filters
            </Button>
            <span className="text-xs text-muted-foreground">
              Showing {shown.length} of {all.length}
            </span>
          </>
        )}
      </div>

      <div className="space-y-4">
        {shownMonths.map((m) => {
          const rows = shown.filter((r) => Number(r.day.slice(5, 7)) === m.number);
          if (filtering && !rows.length) return null;
          return (
            <section key={m.number} id={`month-${m.number}`} className="scroll-mt-32">
              <h2 className="mb-2 flex items-baseline gap-2 text-base font-semibold">
                {m.name} {year}
                <span className="text-xs font-normal text-muted-foreground">
                  {rows.length ? `${rows.length} ${rows.length === 1 ? "date" : "dates"}` : ""}
                </span>
              </h2>
              {rows.length === 0 ? (
                <p className="rounded-lg border border-dashed px-3 py-3 text-sm text-muted-foreground">
                  Nothing this month.
                </p>
              ) : (
                <ul className="divide-y rounded-lg border">
                  {rows.map(({ day, date: x }) => (
                    <li key={`${day}-${x.id}`}>
                      <button
                        type="button"
                        onClick={() => setViewing(x)}
                        className={cn(
                          "flex w-full flex-wrap items-start gap-x-3 gap-y-1 px-3 py-2.5 text-left hover:bg-muted/60",
                          day < today && "opacity-60",
                        )}
                      >
                        <span
                          className={cn(
                            "w-24 shrink-0 text-sm font-medium tabular-nums",
                            day === today && "text-brand",
                          )}
                        >
                          {format(parseISO(day), "EEE, MMM d")}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-2">
                            <span
                              className="size-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: dateColor(x) }}
                            />
                            <span className="font-medium">{x.title}</span>
                            {x.tentative && (
                              <span className="rounded bg-slate-200 px-1 text-[10px] font-medium text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                                Placeholder
                              </span>
                            )}
                            {x.audience && (
                              <span className={cn("rounded px-1 text-[10px] font-medium", AUDIENCE_STYLES[x.audience])}>
                                {AUDIENCE_LABELS[x.audience]}
                              </span>
                            )}
                          </span>
                          <span className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                            <span>
                              {x.event_type ? EVENT_TYPE_LABELS[x.event_type] : (x.category?.name ?? "Special day")}
                            </span>
                            {x.event_type && x.start_time && (
                              <span>
                                {timeText(x.start_time)}
                                {x.end_time ? `–${timeText(x.end_time)}` : ""}
                              </span>
                            )}
                            {x.location && <span>{x.location}</span>}
                            {x.event_kind && <span>{tagText(x.event_kind)}</span>}
                            {!!x.event_services?.length && <span>{x.event_services.map(tagText).join(", ")}</span>}
                            {x.event_industry && <span>{tagText(x.event_industry)}</span>}
                            {!!x.event_participation?.length && <span>{x.event_participation.join(", ")}</span>}
                            {!x.event_type && x.year === null && (
                              <span className="inline-flex items-center gap-1">
                                <RepeatIcon className="size-3" />
                                {dateRuleText(x)}
                              </span>
                            )}
                            {x.blocked && (
                              <span className="inline-flex items-center gap-1">
                                <BanIcon className="size-3" /> Non-working holiday
                              </span>
                            )}
                            {x.on_calendar && (
                              <span className="inline-flex items-center gap-1">
                                <CalendarPlusIcon className="size-3" /> Prepare an entry
                              </span>
                            )}
                          </span>
                          {x.note && <span className="mt-0.5 block text-xs text-muted-foreground">{x.note}</span>}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>

      <CategoriesCard categories={categories} />
      <InternalTypesCard types={internalTypes} />

      {viewing && (
        <DateDialog
          key={viewing.id}
          date={viewing}
          categories={categories}
          eventOptions={options}
          viewFirst
          onDuplicate={(d) => {
            setViewing(null);
            setCopying(d);
          }}
          onClose={() => setViewing(null)}
        />
      )}
      {copying && (
        <DateDialog
          key={`copy-${copying.id}`}
          date={null}
          copyOf={copying}
          categories={categories}
          eventOptions={options}
          onClose={() => setCopying(null)}
        />
      )}
      {adding && (
        <DateDialog
          date={null}
          categories={categories}
          eventOptions={options}
          kind={adding}
          onClose={() => setAdding(null)}
        />
      )}
    </div>
  );
}
