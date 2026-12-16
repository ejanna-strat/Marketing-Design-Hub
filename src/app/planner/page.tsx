import { todayInManila } from "@/lib/dates";
import { type FieldValue, type PlannerField, type PlannerPost, type PlannerView, visibleDays } from "@/lib/planner";
import { createClient } from "@/lib/supabase/server";
import { PlannerBoard } from "./PlannerBoard";

// Social Media Planner (owner, Dec 16): a month or week calendar of planned
// posts, with an Ideas list beside it. ?view=month|week&date=YYYY-MM-DD.
export default async function PlannerPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; date?: string }>;
}) {
  const sp = await searchParams;
  const view: PlannerView = sp.view === "week" ? "week" : "month";
  const today = todayInManila();
  const anchor = sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : today;
  const days = visibleDays(view, anchor);

  const supabase = await createClient();
  const [{ data: onCalendar, error }, { data: ideas }, { data: fieldRows }, { data: allValues }] = await Promise.all([
    supabase
      .from("social_posts")
      .select("id, title, status, publish_date, publish_time, fields, position")
      .gte("publish_date", days[0]!)
      .lte("publish_date", days[days.length - 1]!)
      .order("publish_time", { ascending: true, nullsFirst: false }),
    supabase
      .from("social_posts")
      .select("id, title, status, publish_date, publish_time, fields, position")
      .eq("status", "idea")
      .order("position", { ascending: false }),
    supabase
      .from("social_fields")
      .select("key, label, help_text, field_type, options, required")
      .eq("active", true)
      .order("sort_order"),
    // Values used before, suggested in "suggest" fields (campaign, etc.).
    supabase.from("social_posts").select("fields").order("updated_at", { ascending: false }).limit(2000),
  ]);
  if (error) throw new Error(error.message);

  const fields: PlannerField[] = (fieldRows ?? []).map((f) => ({
    ...f,
    field_type: f.field_type as PlannerField["field_type"],
    options: Array.isArray(f.options) ? f.options.map(String) : [],
  }));
  const suggestions: Record<string, string[]> = {};
  for (const f of fields.filter((x) => x.field_type === "suggest")) {
    const seen = new Set<string>();
    for (const row of allValues ?? []) {
      const v = (row.fields as Record<string, FieldValue> | null)?.[f.key];
      if (typeof v === "string" && v.trim()) seen.add(v.trim());
    }
    suggestions[f.key] = [...seen].sort((a, b) => a.localeCompare(b));
  }
  const toPost = (r: NonNullable<typeof onCalendar>[number]): PlannerPost => ({
    ...r,
    fields: (r.fields ?? {}) as Record<string, FieldValue>,
  });

  return (
    <PlannerBoard
      view={view}
      anchor={anchor}
      today={today}
      days={days}
      posts={(onCalendar ?? []).map(toPost)}
      ideas={(ideas ?? []).map(toPost)}
      fields={fields}
      suggestions={suggestions}
    />
  );
}
