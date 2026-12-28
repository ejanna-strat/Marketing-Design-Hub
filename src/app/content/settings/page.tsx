import { FaqsManager } from "@/app/admin/settings/faqs/FaqsManager";
import { requireStaff } from "@/lib/auth";
import { loadSettings } from "@/lib/content-data";
import { createClient } from "@/lib/supabase/server";
import { ContentSettingsEditor } from "./ContentSettingsEditor";

// Content Hub settings (owner, Dec 28): revision rounds (or No limit), whether
// people outside Marketing see hidden items, asset types, the CSV import, and
// the hub's FAQs (same editors as Creative Hub's: Settings → Access → FAQs).
export default async function ContentSettingsPage() {
  const user = await requireStaff();
  const supabase = await createClient();
  const [settings, { data: types }, { count }, { data: faqs }] = await Promise.all([
    loadSettings(supabase),
    supabase.from("content_asset_types").select("id, name, active").order("sort_order").order("name"),
    supabase.from("content_items").select("id", { count: "exact", head: true }),
    supabase.from("faqs").select("id, question, answer, visible").eq("hub", "content").order("position"),
  ]);
  return (
    <div className="space-y-6">
      <ContentSettingsEditor settings={settings} types={types ?? []} itemCount={count ?? 0} />
      <section className="mx-auto max-w-3xl space-y-3">
        <div>
          <h2 className="text-lg font-semibold">Content Hub FAQs</h2>
          <p className="text-sm text-muted-foreground">
            The Frequently Asked Questions at the bottom of the Content Hub home page. Hidden questions stay here but
            don&apos;t show there.
          </p>
        </div>
        {user.canEditFaqs ? (
          <FaqsManager faqs={faqs ?? []} hub="content" />
        ) : (
          <p className="rounded-lg border border-dashed px-3 py-4 text-sm text-muted-foreground">
            You don&apos;t have access to edit FAQs. A Super Admin can give it in Settings → Access.
          </p>
        )}
      </section>
    </div>
  );
}
