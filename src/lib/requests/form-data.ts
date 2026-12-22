import "server-only";
import { todayInManila } from "@/lib/dates";
import { loadOffDayList } from "@/lib/holidays";
import { toFixedFields } from "@/lib/requests/fixed-fields";
import { QUESTION_COLUMNS, toFormQuestion } from "@/lib/requests/schema";
import type { createClient } from "@/lib/supabase/server";
import { TIER_COLUMNS, type Tier, type TierMapping } from "@/lib/tiers";

type Supabase = Awaited<ReturnType<typeof createClient>>;

// The active form questions: one type's own plus the general ones every type
// answers (owner, Dec 14), or every type's when typeId is null.
export async function loadFormQuestions(supabase: Supabase, typeId: string | null) {
  let query = supabase.from("form_questions").select(QUESTION_COLUMNS).eq("active", true);
  if (typeId) query = query.or(`request_type_id.eq.${typeId},request_type_id.is.null`);
  const { data, error } = await query.order("sort_order");
  if (error) throw new Error(error.message);
  return data.map(toFormQuestion);
}

// Marketing's own business units: their rush requests need no BU Head.
export async function loadMarketingTeamIds(supabase: Supabase): Promise<string[]> {
  const { data, error } = await supabase.from("teams").select("id").eq("is_marketing", true);
  if (error) throw new Error(error.message);
  return data.map((t) => t.id);
}

// Tiers, the Output Needed → tier mapping (Hub settings → Tiers) and the
// greyed-out holidays ahead, which the RUSH check skips (owner, Dec 21).
export async function loadTierData(
  supabase: Supabase,
): Promise<{ tiers: Tier[]; mapping: TierMapping[]; offDays: string[] }> {
  const [tiers, mapping, offDays] = await Promise.all([
    supabase.from("tiers").select(TIER_COLUMNS).order("id"),
    supabase.from("tier_mapping").select("request_type_id, option, tier"),
    loadOffDayList(supabase, todayInManila()),
  ]);
  const error = tiers.error ?? mapping.error;
  if (error) throw new Error(error.message);
  return { tiers: tiers.data ?? [], mapping: mapping.data ?? [], offDays };
}

// The fixed fields' wording (Hub settings → Request form).
export async function loadFixedFields(supabase: Supabase) {
  const { data, error } = await supabase.from("form_fixed_fields").select("key, label, help_text, options");
  if (error) throw new Error(error.message);
  return toFixedFields(data ?? []);
}
