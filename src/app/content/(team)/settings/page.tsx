import Link from "next/link";
import { FaqsManager } from "@/app/admin/settings/faqs/FaqsManager";
import { requireStaff } from "@/lib/auth";
import { loadAbmQuestions, loadFormOptions, loadSettings, loadWording } from "@/lib/content-data";
import { loadFields } from "@/lib/planner-data";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { ContentFormEditor } from "./ContentFormEditor";
import { ContentSettingsEditor } from "./ContentSettingsEditor";
import { RevisionRoundsEditor, ListCard } from "./RequestSettings";

const TABS = [
  { key: "general", label: "General" },
  { key: "form", label: "Request form" },
  { key: "rounds", label: "Revision rounds" },
  { key: "abm", label: "Account-Based Marketing" },
  { key: "faqs", label: "FAQs" },
] as const;

// Content Hub settings (owner, Dec 28), in tabs like the planner's:
// General (visibility, asset types, CSV batch upload), Request form (choice
// lists), Revision rounds (per asset type) and FAQs.
export default async function ContentSettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const current = TABS.find((t) => t.key === tab)?.key ?? "general";
  const user = await requireStaff();
  const supabase = await createClient();
  const [settings, { data: types }, { count }, { data: faqs }, options] = await Promise.all([
    loadSettings(supabase),
    supabase
      .from("content_asset_types")
      .select("id, name, active, revision_limit, requester_visible")
      .order("sort_order")
      .order("name"),
    supabase.from("content_items").select("id", { count: "exact", head: true }),
    supabase.from("faqs").select("id, question, answer, visible").eq("hub", "content").order("position"),
    loadFormOptions(supabase, true),
  ]);

  return (
    <div className={cn("mx-auto space-y-6", current === "form" ? "max-w-6xl" : "max-w-3xl")}>
      <h1 className="text-xl font-semibold">Hub settings</h1>
      <div className="flex flex-wrap gap-6 border-b">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={`/content/settings${t.key === "general" ? "" : `?tab=${t.key}`}`}
            className={cn(
              "px-1 pb-2 text-sm",
              current === t.key
                ? "border-b-2 border-brand font-medium text-brand"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
          </Link>
        ))}
      </div>
      {current === "form" ? (
        <FormEditorTab options={options} types={(types ?? []).filter((t) => t.active).length} />
      ) : current === "rounds" ? (
        <RevisionRoundsEditor types={types ?? []} />
      ) : current === "abm" ? (
        <div className="space-y-6">
          <p className="text-sm text-muted-foreground">
            The ABM questions on the request form are in{" "}
            <Link href="/content/settings?tab=form" className="text-brand hover:underline">
              Request form → Account-Based Marketing
            </Link>
            .
          </p>
          {/* The Account dropdown on ABM records (owner, Dec 29). */}
          <ListCard
            listKey="abm_account"
            title="Accounts"
            hint="The Account dropdown on each library item's ABM records."
            options={options.filter((o) => o.list_key === "abm_account")}
          />
        </div>
      ) : current === "faqs" ? (
        <section className="space-y-3">
          <p className="text-sm text-muted-foreground">
            The Frequently Asked Questions at the bottom of the Content Hub home page. Hidden questions stay here but
            don&apos;t show there.
          </p>
          {user.canEditFaqs ? (
            <FaqsManager faqs={faqs ?? []} hub="content" />
          ) : (
            <p className="rounded-lg border border-dashed px-3 py-4 text-sm text-muted-foreground">
              You don&apos;t have access to edit FAQs. A Super Admin can give it in Settings → Access.
            </p>
          )}
        </section>
      ) : (
        <ContentSettingsEditor settings={settings} types={types ?? []} itemCount={count ?? 0} />
      )}
    </div>
  );
}

// Request form tab (owner, Dec 29): every question, by section.
async function FormEditorTab({
  options,
  types,
}: {
  options: Awaited<ReturnType<typeof loadFormOptions>>;
  types: number;
}) {
  const supabase = await createClient();
  const [wording, fields, settings, questions] = await Promise.all([
    loadWording(supabase),
    loadFields(supabase),
    loadSettings(supabase),
    loadAbmQuestions(supabase, true),
  ]);
  const planner: Record<string, { label: string; options: number }> = {};
  for (const key of ["campaign", "sub_campaign", "industry", "service"]) {
    const f = fields.find((x) => x.key === key);
    if (f) planner[key] = { label: f.label, options: f.options.length };
  }
  return (
    <ContentFormEditor
      wording={wording}
      planner={planner}
      options={options}
      assetTypes={types}
      abm={{ shown: settings.show_abm_section, questions }}
    />
  );
}
