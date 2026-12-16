import { requireUser } from "@/lib/auth";
import { loadFixedFields, loadFormQuestions, loadTierData } from "@/lib/requests/form-data";
import { createClient } from "@/lib/supabase/server";
import { recentApprovers, recentBuHeads } from "@/lib/requests/recent-approvers";
import { NewRequestForm } from "./NewRequestForm";

export default async function NewRequestPage() {
  const user = await requireUser();
  const supabase = await createClient();

  const [teams, types, questions, tierData, approvers, fixed, buHeads] = await Promise.all([
    supabase.from("teams").select("id, name, is_marketing").eq("active", true).order("sort_order"),
    supabase.from("request_types").select("id, name").eq("active", true).order("sort_order"),
    loadFormQuestions(supabase, null),
    loadTierData(supabase),
    recentApprovers(supabase, user.id, user.email),
    loadFixedFields(supabase),
    recentBuHeads(supabase, user.id),
  ]);
  const error = teams.error ?? types.error;
  if (error) throw new Error(error.message);

  return (
    <NewRequestForm
      user={{ name: user.fullName, email: user.email, teamId: user.teamId }}
      teams={teams.data ?? []}
      requestTypes={types.data ?? []}
      questions={questions}
      tiers={tierData.tiers}
      mapping={tierData.mapping}
      recentApprovers={approvers}
      recentBuHeads={buHeads}
      fixed={fixed}
    />
  );
}
