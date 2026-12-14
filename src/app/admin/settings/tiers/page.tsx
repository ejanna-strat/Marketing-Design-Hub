import { requireStaff } from "@/lib/auth";
import { loadTierData } from "@/lib/requests/form-data";
import { createClient } from "@/lib/supabase/server";
import { TiersManager, type TypeOptions } from "./TiersManager";

// Hub settings → Tiers (owner, Dec 14): the deliverable tiers and which tier
// each Output Needed option maps to. The whole team sees it; Designers, Lead
// Designers and Super Admins edit it. Changes apply to new requests only.
export default async function TiersPage() {
  const user = await requireStaff();
  const supabase = await createClient();

  const [{ tiers, mapping }, types, stars] = await Promise.all([
    loadTierData(supabase),
    supabase.from("request_types").select("id, name").eq("active", true).order("sort_order"),
    supabase
      .from("form_questions")
      .select("request_type_id, label, options, field_type")
      .eq("active", true)
      .eq("is_output_needed", true),
  ]);
  const error = types.error ?? stars.error;
  if (error) throw new Error(error.message);

  // Each type's Output Needed options (choice questions only), then its
  // default row for "Other" answers and anything not listed.
  const typeOptions: TypeOptions[] = (types.data ?? []).map((t) => {
    const star = stars.data?.find((q) => q.request_type_id === t.id);
    const options =
      star && star.field_type === "single_select" && Array.isArray(star.options)
        ? star.options.filter((o): o is string => typeof o === "string")
        : [];
    return { id: t.id, name: t.name, question: star?.label ?? null, options };
  });

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold">Tiers</h1>
        <p className="text-muted-foreground">
          The turnaround for each tier, and which tier each type of output is. The New Design Request form uses these to
          estimate a request&apos;s tier and to flag rush requests. Changes apply to new requests only.
        </p>
      </div>
      <TiersManager
        tiers={tiers}
        mapping={mapping}
        types={typeOptions}
        canEdit={user.isSuperAdmin || user.isDesigner}
      />
    </div>
  );
}
