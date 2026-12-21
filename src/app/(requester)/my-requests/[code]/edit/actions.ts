"use server";

import { redirect } from "next/navigation";
import { after } from "next/server";
import { getAppUrl } from "@/lib/app-url";
import { notifyRushApproval } from "@/lib/email/notifications";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { todayInManila } from "@/lib/dates";
import { canRequesterEdit } from "@/lib/requests/detail";
import { loadFormQuestions, loadMarketingTeamIds, loadTierData } from "@/lib/requests/form-data";
import { buildRequestSchema, toSubmitPayload } from "@/lib/requests/schema";
import { createClient } from "@/lib/supabase/server";

// Saves the requester's changes to their own request, while it is not yet
// accepted. Checked here and again in update_request() in the database.
export async function updateMyRequest(requestId: string, values: unknown): Promise<{ error: string }> {
  const user = await requireUser();
  if (!z.uuid().safeParse(requestId).success) return { error: "Request not found." };

  const supabase = await createClient();
  const { data: request } = await supabase
    .from("requests")
    .select("id, request_code, request_type_id, date_needed, first_draft_due, status, assigned_designer_id")
    .eq("id", requestId)
    .eq("requester_id", user.id)
    .maybeSingle();
  if (!request) return { error: "Request not found." };
  if (!canRequesterEdit(request)) {
    return { error: "This request has already been accepted, so it can no longer be edited." };
  }

  let loaded;
  try {
    loaded = await Promise.all([
      loadFormQuestions(supabase, request.request_type_id),
      loadTierData(supabase),
      loadMarketingTeamIds(supabase),
    ]);
  } catch {
    return { error: "We couldn't load the form. Please try again." };
  }
  const [questions, { tiers, mapping, offDays }, marketingTeamIds] = loaded;

  const parsed = buildRequestSchema(questions, todayInManila(), {
    keepDate: request.date_needed,
    keepFirstDraft: request.first_draft_due ?? undefined,
    tiers,
    mapping,
    offDays,
    marketingTeamIds,
  }).safeParse(values);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Please check the form." };
  if (parsed.data.request_type_id !== request.request_type_id) {
    return { error: "The type of request can't be changed. Please submit a new request instead." };
  }

  const { error } = await supabase.rpc("update_request", {
    p_request_id: request.id,
    payload: toSubmitPayload(parsed.data, questions),
  });
  if (error) {
    console.error("update_request failed", error);
    return { error: error.code === "P0001" ? error.message : "We couldn't save your changes. Please try again." };
  }
  // An edit that makes it RUSH asks the Marketing Leads (once per request).
  const appUrl = await getAppUrl();
  after(() => notifyRushApproval(request.id, appUrl));

  redirect(`/my-requests/${request.request_code}?saved=1`);
}
