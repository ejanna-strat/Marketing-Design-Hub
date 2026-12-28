import { requireStaff } from "@/lib/auth";
import { loadSettings } from "@/lib/content-data";
import { createClient } from "@/lib/supabase/server";
import { ContentSettingsEditor } from "./ContentSettingsEditor";

// Content Hub settings (owner, Dec 28): revision rounds (or No limit), whether
// people outside Marketing see hidden items, asset types, and the CSV import.
export default async function ContentSettingsPage() {
  await requireStaff();
  const supabase = await createClient();
  const [settings, { data: types }, { count }] = await Promise.all([
    loadSettings(supabase),
    supabase.from("content_asset_types").select("id, name, active").order("sort_order").order("name"),
    supabase.from("content_items").select("id", { count: "exact", head: true }),
  ]);
  return <ContentSettingsEditor settings={settings} types={types ?? []} itemCount={count ?? 0} />;
}
