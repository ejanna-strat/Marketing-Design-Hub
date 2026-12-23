import { redirect } from "next/navigation";
import { loadFields } from "@/lib/planner-data";
import { createClient } from "@/lib/supabase/server";
import { FieldsEditor } from "./FieldsEditor";
import { NotificationsEditor } from "./NotificationsEditor";

const STAFF_ROLES = ["super_admin", "admin", "marketing_lead", "lead_designer", "designer"] as const;

// Social Media Planner settings (owner, Dec 16): the whole Marketing team edits
// the entry form and who gets reminders (holidays and awareness days moved to
// Events & special days, Dec 23).
export default async function PlannerSettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  // Holidays and awareness days moved to their own tab (owner, Dec 23).
  if (tab === "dates") redirect("/planner/dates");
  const supabase = await createClient();
  const [fields, { data: roles }, { data: subs }] = await Promise.all([
    loadFields(supabase, true),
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

  const current = tab === "notifications" || tab === "reminders" ? "notifications" : "form";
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
        {link("form", "Entry form")}
        {link("notifications", "Notifications")}
      </div>
      {current === "notifications" ? (
        <NotificationsEditor team={team} subscribed={(subs ?? []).map((s) => `${s.topic}:${s.user_id}`)} />
      ) : (
        <FieldsEditor fields={fields} />
      )}
    </div>
  );
}
