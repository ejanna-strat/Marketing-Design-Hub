import { addDays, endOfMonth, format, parseISO, startOfWeek } from "date-fns";
import { todayInManila } from "@/lib/dates";
import { type FieldValue, type PlannerView, visibleDays } from "@/lib/planner";
import {
  loadCategories,
  loadDates,
  loadFields,
  loadInternalEventTypes,
  POST_COLUMNS,
  toPost,
} from "@/lib/planner-data";
import { createClient } from "@/lib/supabase/server";
import { PlannerBoard } from "./PlannerBoard";

// Social Media Planner calendar (owner, Dec 16): month or week (optionally by
// time) or the whole year (Dec 23), with an Ideas list beside it.
// ?view=month|week|year&date=YYYY-MM-DD&time=1.
export default async function PlannerPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; date?: string; time?: string; filed?: string }>;
}) {
  const sp = await searchParams;
  const view: PlannerView = sp.view === "week" ? "week" : sp.view === "year" ? "year" : "month";
  const byTime = view === "week" && sp.time === "1";
  const today = todayInManila();
  const anchor = sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : today;
  const days = visibleDays(view, anchor);

  // This week and next week, for the Reminders panel.
  const weekStart = startOfWeek(parseISO(today), { weekStartsOn: 1 });
  const nextWeekEnd = format(addDays(weekStart, 13), "yyyy-MM-dd");

  const supabase = await createClient();
  // Earlier answers are fetched only when a field offers suggestions (owner,
  // Dec 16: saving felt slow; this was the biggest read on every reload).
  const fieldsLoad = loadFields(supabase);
  const valuesLoad = fieldsLoad.then(async (fs) => {
    if (!fs.some((f) => f.field_type === "suggest")) return [];
    const { data } = await supabase
      .from("social_posts")
      .select("fields")
      .order("updated_at", { ascending: false })
      .limit(2000);
    return data ?? [];
  });
  const [
    { data: onCalendar, error },
    { data: ideas },
    fields,
    dates,
    allValues,
    { data: themeRow },
    { data: upcoming },
    categories,
    { data: placeholders },
    internalTypes,
  ] = await Promise.all([
    supabase
      .from("social_posts")
      .select(POST_COLUMNS)
      .gte("publish_date", days[0]!)
      .lte("publish_date", days[days.length - 1]!),
    supabase.from("social_posts").select(POST_COLUMNS).eq("status", "idea").order("position", { ascending: false }),
    fieldsLoad,
    loadDates(supabase),
    valuesLoad,
    supabase.from("social_month_themes").select("theme").eq("month", anchor.slice(0, 7)).maybeSingle(),
    // At least 3 weeks ahead, so "next 5 working days" covers long holidays (Dec 17).
    supabase
      .from("social_posts")
      .select(POST_COLUMNS)
      .gte("publish_date", today)
      .lte("publish_date", [nextWeekEnd, format(addDays(parseISO(today), 21), "yyyy-MM-dd")].sort()[1]!),
    loadCategories(supabase),
    // Placeholders up to the end of this month (Reminders, owner Dec 16).
    supabase
      .from("social_posts")
      .select(POST_COLUMNS)
      .eq("status", "placeholder")
      .lte("publish_date", format(endOfMonth(parseISO(today)), "yyyy-MM-dd")),
    loadInternalEventTypes(supabase),
  ]);
  if (error) throw new Error(error.message);

  const suggestions: Record<string, string[]> = {};
  for (const f of fields.filter((x) => x.field_type === "suggest")) {
    const seen = new Set<string>(f.options);
    for (const row of allValues ?? []) {
      const v = (row.fields as Record<string, FieldValue> | null)?.[f.key];
      if (typeof v === "string" && v.trim()) seen.add(v.trim());
    }
    suggestions[f.key] = [...seen].sort((a, b) => a.localeCompare(b));
  }

  return (
    <PlannerBoard
      view={view}
      byTime={byTime}
      anchor={anchor}
      today={today}
      days={days}
      posts={(onCalendar ?? []).map(toPost)}
      ideas={(ideas ?? []).map(toPost)}
      fields={fields}
      dates={dates}
      suggestions={suggestions}
      theme={themeRow?.theme ?? ""}
      upcoming={(upcoming ?? []).map(toPost)}
      categories={categories}
      internalTypes={internalTypes.map((t) => t.name)}
      placeholders={(placeholders ?? []).map(toPost)}
      filed={sp.filed && /^MDR-\d{2}-\d{4}$/.test(sp.filed) ? sp.filed : null}
    />
  );
}
