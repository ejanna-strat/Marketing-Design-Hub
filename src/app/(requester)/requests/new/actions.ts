"use server";

import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { getAppUrl } from "@/lib/app-url";
import { requireUser } from "@/lib/auth";
import { todayInManila } from "@/lib/dates";
import { notifyNewRequest, notifyRushApproval } from "@/lib/email/notifications";
import { loadFormQuestions, loadMarketingTeamIds, loadTierData } from "@/lib/requests/form-data";
import { requestFingerprint, requestToFormValues } from "@/lib/requests/form-values";
import { buildRequestSchema, toSubmitPayload } from "@/lib/requests/schema";
import { createClient } from "@/lib/supabase/server";

// Checks the form again on the server (never trust the browser), then saves
// the request and its answers in one transaction via submit_request().
// `socialPostId`: filed from a Social Media Planner post (owner, Dec 16); the
// new request is linked to that post and the team returns to the planner.
export async function submitRequest(
  values: unknown,
  socialPostId?: string,
  contentRequestId?: string,
): Promise<{ error: string }> {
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

  // No exact copies (owner, Dec 23): every detail the same as one of the
  // requester's own requests (Cancelled ones aside) can't be submitted.
  // Same type and Final Delivery Deadline first, then every detail.
  const { data: similar } = await supabase
    .from("requests")
    .select(
      "request_code, requester_name, requester_email, title, team_id, request_type_id, date_needed, first_draft_due, final_approver_name, final_approver_email, is_deal, deal_name, deal_size, project_overview, bu_head_name, bu_head_email, answers:request_answers(question_id, value)",
    )
    .eq("requester_id", user.id)
    .eq("request_type_id", parsed.data.request_type_id)
    .eq("date_needed", parsed.data.date_needed)
    .neq("status", "cancelled");
  const mine = requestFingerprint(parsed.data, questions, user.email);
  const twin = (similar ?? []).find((r) => requestFingerprint(requestToFormValues(r), questions, user.email) === mine);
  if (twin) {
    return {
      error: `This request has the same details as your request ${twin.request_code}. Please review and update the necessary details before submitting.`,
    };
  }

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
  // The design for a Content Hub request (owner, Dec 29): link it and go back.
  if (contentRequestId && user.isStaff && z.uuid().safeParse(contentRequestId).success) {
    const { data: cr, error: linkError } = await supabase
      .from("content_requests")
      .update({ design_request_id: id, design_template_link: null, template_status: null })
      .eq("id", contentRequestId)
      .is("design_request_id", null)
      .select("request_code")
      .maybeSingle();
    if (linkError) console.error("linking the content request failed", linkError);
    if (cr?.request_code) redirect(`/content/pipeline/${cr.request_code}`);
  }
  redirect(`/requests/submitted?code=${encodeURIComponent(request_code)}`);
}
