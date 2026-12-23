import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { canRequesterEdit, getRequestByCode } from "@/lib/requests/detail";
import { loadFixedFields, loadFormQuestions, loadTierData } from "@/lib/requests/form-data";
import { requestToFormValues } from "@/lib/requests/form-values";
import { recentApprovers, recentBuHeads } from "@/lib/requests/recent-approvers";
import { createClient } from "@/lib/supabase/server";
import { NewRequestForm } from "../../../requests/new/NewRequestForm";

// The New Design Request form, filled in with the request's current details.
export default async function EditRequestPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const user = await requireUser();
  const supabase = await createClient();
  const request = await getRequestByCode(supabase, code, { requesterId: user.id });
  if (!request) notFound();
  if (!canRequesterEdit(request)) redirect(`/my-requests/${request.request_code}`);

  const [teams, types, questions, tierData, approvers, fixed, buHeads] = await Promise.all([
    supabase.from("teams").select("id, name, is_marketing").eq("active", true).order("sort_order"),
    supabase.from("request_types").select("id, name").order("sort_order"),
    loadFormQuestions(supabase, request.request_type_id),
    loadTierData(supabase),
    recentApprovers(supabase, user.id, user.email),
    loadFixedFields(supabase),
    recentBuHeads(supabase, user.id),
  ]);
  const error = teams.error ?? types.error;
  if (error) throw new Error(error.message);

  return (
    <NewRequestForm
      user={{ name: request.requester_name, email: request.requester_email, teamId: request.team_id }}
      teams={teams.data ?? []}
      requestTypes={(types.data ?? []).filter((t) => t.id === request.request_type_id)}
      questions={questions}
      tiers={tierData.tiers}
      mapping={tierData.mapping}
      offDays={tierData.offDays}
      recentApprovers={approvers}
      recentBuHeads={buHeads}
      fixed={fixed}
      edit={{
        requestId: request.id,
        code: request.request_code,
        values: requestToFormValues(request),
      }}
    />
  );
}
