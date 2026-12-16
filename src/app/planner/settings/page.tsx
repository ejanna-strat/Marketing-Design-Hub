import { loadDates, loadFields } from "@/lib/planner-data";
import { createClient } from "@/lib/supabase/server";
import { DatesEditor } from "./DatesEditor";
import { FieldsEditor } from "./FieldsEditor";

// Social Media Planner settings (owner, Dec 16): the whole Marketing team edits
// the post form's fields (response type, options, campaign colours, required)
// and the holidays and awareness days list.
export default async function PlannerSettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const supabase = await createClient();
  const [fields, dates] = await Promise.all([loadFields(supabase, true), loadDates(supabase)]);
  const showDates = tab === "dates";
  const link = (key: string, text: string, on: boolean) => (
    <a
      href={`/planner/settings${key ? `?tab=${key}` : ""}`}
      className={
        on
          ? "border-b-2 border-brand px-1 pb-2 text-sm font-medium text-brand"
          : "px-1 pb-2 text-sm text-muted-foreground hover:text-foreground"
      }
    >
      {text}
    </a>
  );
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex gap-6 border-b">
        {link("", "Post form", !showDates)}
        {link("dates", "Holidays and awareness days", showDates)}
      </div>
      {showDates ? <DatesEditor dates={dates} /> : <FieldsEditor fields={fields} />}
    </div>
  );
}
