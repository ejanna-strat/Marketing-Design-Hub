"use server";

import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { getAppUrl } from "@/lib/app-url";
import { requireUser } from "@/lib/auth";
import { todayInManila } from "@/lib/dates";
import { notifyNewRequest, notifyRushApproval } from "@/lib/email/notifications";
import { loadFormQuestions, loadMarketingTeamIds, loadTierData } from "@/lib/requests/form-data";
import { buildRequestSchema, toSubmitPayload } from "@/lib/requests/schema";
import { createClient } from "@/lib/supabase/server";

// Checks the form again on the server (never trust the browser), then saves
// the request and its answers in one transaction via submit_request().
// `socialPostId`: filed from a Social Media Planner post (owner, Dec 16); the
// new request is linked to that post and the team returns to the planner.
export async function submitRequest(values: unknown, socialPostId?: string): Promise<{ error: string }> {
  const user = await requireUser();
  const supabase = await createClient();

  const typeId = z.object({ request_type_id: z.uuid() }).safeParse(values);
  if (!typeId.success) return { error: "Please choose a type of design request." };

  let loaded;
  try {
    loaded = await Promise.all([
      loadFormQuestions(supabase, typeId.data.request_type_id),
      loadTierData(supabase),
      loadMarketingTeamIds(supabase),
    ]);
  } catch {
    return { error: "We couldn't load the form. Please try again." };
  }
  const [questions, { tiers, mapping, offDays }, marketingTeamIds] = loaded;

  const parsed = buildRequestSchema(questions, todayInManila(), {
    tiers,
    mapping,
    offDays,
    requireAck: true,
    marketingTeamIds,
  }).safeParse(values);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Please check the form." };

  const { data, error } = await supabase.rpc("submit_request", {
    payload: toSubmitPayload(parsed.data, questions),
  });
  if (error) {
    // submit_request raises plain-language messages (e.g. "Please answer: Copy").
    console.error("submit_request failed", error);
    return { error: error.code === "P0001" ? error.message : "We couldn't submit your request. Please try again." };
  }

  const { id, request_code } = data as { id: string; request_code: string };
  const appUrl = await getAppUrl();
  after(() => notifyNewRequest(id, appUrl));
  // A RUSH request from outside Marketing waits for a Marketing Lead (Dec 14);
  // notifyRushApproval() sends only when it does.
  after(() => notifyRushApproval(id, appUrl));
  if (socialPostId && user.isStaff && z.uuid().safeParse(socialPostId).success) {
    const { data: post, error: linkError } = await supabase
      .from("social_posts")
      .update({ design_request_id: id })
      .eq("id", socialPostId)
      .is("design_request_id", null)
      .select("publish_date")
      .maybeSingle();
    if (linkError) console.error("linking the planner post failed", linkError);
    if (post) redirect(`/planner?date=${post.publish_date ?? ""}&filed=${encodeURIComponent(request_code)}`);
  }
  redirect(`/requests/submitted?code=${encodeURIComponent(request_code)}`);
}
