import { loadCategories, loadDates, loadFields } from "@/lib/planner-data";
import { createClient } from "@/lib/supabase/server";
import { DatesEditor } from "./DatesEditor";
import { FieldsEditor } from "./FieldsEditor";
import { RemindersEditor } from "./RemindersEditor";

const STAFF_ROLES = ["super_admin", "admin", "marketing_lead", "lead_designer", "designer"] as const;

// Social Media Planner settings (owner, Dec 16): the whole Marketing team edits
// the post form, the holidays / awareness days list and who gets reminders.
export default async function PlannerSettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const supabase = await createClient();
  const [fields, dates, categories, { data: roles }, { data: subs }] = await Promise.all([
    loadFields(supabase, true),
    loadDates(supabase),
    loadCategories(supabase),
    supabase
      .from("user_roles")
      .select("user_id, profile:profiles(full_name, email)")
      .in("role", [...STAFF_ROLES]),
    supabase.from("notification_subscriptions").select("user_id, topic"),
  ]);
  const people = new Map<string, { id: string; name: string; email: string }>();
  for (const r of roles ?? [])
    if (r.profile) people.set(r.user_id, { id: r.user_id, name: r.profile.full_name, email: r.profile.email });
  const team = [...people.values()].sort((a, b) => a.name.localeCompare(b.name));

  const current = tab === "dates" ? "dates" : tab === "reminders" ? "reminders" : "form";
  const link = (key: string, text: string) => (
    <a
      href={`/planner/settings${key === "form" ? "" : `?tab=${key}`}`}
      className={
        current === key
          ? "border-b-2 border-brand px-1 pb-2 text-sm font-medium text-brand"
          : "px-1 pb-2 text-sm text-muted-foreground hover:text-foreground"
      }
    >
      {text}
    </a>
  );
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap gap-6 border-b">
        {link("form", "Post form")}
        {link("dates", "Holidays and awareness days")}
        {link("reminders", "Email reminders")}
      </div>
      {current === "dates" ? (
        <DatesEditor dates={dates} categories={categories} />
      ) : current === "reminders" ? (
        <RemindersEditor
          team={team}
          subscribed={(subs ?? []).filter((s) => s.topic === "planner_reminders").map((s) => s.user_id)}
        />
      ) : (
        <FieldsEditor fields={fields} />
      )}
    </div>
  );
}
