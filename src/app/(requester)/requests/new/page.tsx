import { previousWorkingDay } from "@/lib/holidays";
import { requireUser } from "@/lib/auth";
import { todayInManila } from "@/lib/dates";
import { loadFixedFields, loadFormQuestions, loadTierData } from "@/lib/requests/form-data";
import { getRequestByCode } from "@/lib/requests/detail";
import { requestFingerprint, requestToFormValues } from "@/lib/requests/form-values";
import type { RequestFormValues } from "@/lib/requests/schema";
import { createClient } from "@/lib/supabase/server";
import { recentApprovers, recentBuHeads } from "@/lib/requests/recent-approvers";
import { NewRequestForm } from "./NewRequestForm";

// ?post=<id>: filed from a Social Media Planner post (owner, Dec 16). The
// form starts with the post's title, a Final Delivery Deadline one working day
// before the post goes out, and the social media type; the team can change
// anything before submitting.
// ?copy=<Request ID>: Duplicate request (owner, Dec 23): the form starts with
// one of the requester's own requests filled in. It can't be submitted while
// every detail is the same as one of their requests (see submitRequest()).
export default async function NewRequestPage({
  searchParams,
}: {
  searchParams: Promise<{ post?: string; copy?: string; content?: string }>;
}) {
  const { post: postId, copy: copyCode, content: contentCode } = await searchParams;
  const user = await requireUser();
  const supabase = await createClient();

  const [teams, types, questions, tierData, approvers, fixed, buHeads, post, source] = await Promise.all([
    supabase.from("teams").select("id, name, is_marketing").eq("active", true).order("sort_order"),
    supabase.from("request_types").select("id, name").eq("active", true).order("sort_order"),
    loadFormQuestions(supabase, null),
    loadTierData(supabase),
    recentApprovers(supabase, user.id, user.email),
    loadFixedFields(supabase),
    recentBuHeads(supabase, user.id),
    user.isStaff && postId && /^[0-9a-f-]{36}$/i.test(postId)
      ? supabase
          .from("social_posts")
          .select("id, title, publish_date, fields, design_request_id")
          .eq("id", postId)
          .maybeSingle()
          .then((r) => r.data)
      : null,
    copyCode && /^MDR-\d{2}-\d{4,}$/i.test(copyCode)
      ? getRequestByCode(supabase, copyCode, { requesterId: user.id })
      : null,
  ]);
  const error = teams.error ?? types.error;
  if (error) throw new Error(error.message);

  let prefill: Partial<RequestFormValues> | undefined;
  let copyOf: { code: string; fingerprint: string; values: RequestFormValues } | undefined;
  if (source) {
    const today = todayInManila();
    const values = requestToFormValues(source);
    // Answers to questions still on the form; a hidden type or business
    // unit has to be picked again.
    const live = new Set(questions.map((q) => q.id));
    values.answers = Object.fromEntries(Object.entries(values.answers).filter(([id]) => live.has(id)));
    if (!(types.data ?? []).some((t) => t.id === values.request_type_id)) {
      values.request_type_id = "";
      values.answers = {};
    }
    if (!(teams.data ?? []).some((t) => t.id === values.team_id)) values.team_id = "";
    copyOf = { code: source.request_code, fingerprint: requestFingerprint(values, questions, user.email), values };
    prefill = {
      ...values,
      requester_name: user.fullName,
      // Past deadlines can't be submitted, so they start empty.
      date_needed: values.date_needed >= today ? values.date_needed : "",
      first_draft_due: values.first_draft_due >= today ? values.first_draft_due : "",
      acknowledged: false,
    };
  }
  let socialPost: { id: string; title: string; date: string | null } | undefined;
  if (post && !post.design_request_id) {
    const fields = (post.fields ?? {}) as Record<string, unknown>;
    const asset = String(fields.asset_type ?? "").toLowerCase();
    const dynamic = /video|reel|gif|motion|animation/.test(asset);
    const type = (types.data ?? []).find((t) =>
      t.name.toLowerCase().startsWith(dynamic ? "social media materials (dynamic)" : "social media materials (static)"),
    );
    const today = todayInManila();
    const dayBefore = post.publish_date ? previousWorkingDay(post.publish_date, new Set(tierData.offDays)) : "";
    const overview = [
      `For the social media post "${post.title}"${post.publish_date ? ` going out on ${post.publish_date}` : ""}.`,
      fields.campaign ? `Campaign: ${String(fields.campaign)}.` : "",
      typeof fields.copy_link === "string" ? `Copy: ${fields.copy_link}` : "",
    ]
      .filter(Boolean)
      .join(" ");
    prefill = {
      title: post.title,
      project_overview: overview,
      ...(type ? { request_type_id: type.id } : {}),
      ...(dayBefore && dayBefore >= today ? { date_needed: dayBefore } : {}),
    };
    socialPost = { id: post.id, title: post.title, date: post.publish_date };
  }

  // ?content=MCR-…: the design for a Content Hub request (owner, Dec 29).
  let contentRequest: { id: string; code: string; title: string } | undefined;
  if (user.isStaff && contentCode && /^MCR-\d{2}-\d{4}$/.test(contentCode)) {
    const { data: cr } = await supabase
      .from("content_requests")
      .select("id, request_code, title, objectives, due_date, needed_by, design_request_id")
      .eq("request_code", contentCode)
      .maybeSingle();
    if (cr && !cr.design_request_id && cr.request_code) {
      const today = todayInManila();
      const due = cr.due_date ?? cr.needed_by;
      prefill = {
        ...prefill,
        title: cr.title ?? cr.request_code,
        project_overview:
          `Design for content request ${cr.request_code}${cr.title ? ` "${cr.title}"` : ""}. ${cr.objectives}`.slice(
            0,
            5000,
          ),
        ...(due && due >= today ? { date_needed: due } : {}),
      };
      contentRequest = { id: cr.id, code: cr.request_code, title: cr.title ?? "" };
    }
  }

  return (
    <NewRequestForm
      user={{ name: user.fullName, email: user.email, teamId: user.teamId }}
      teams={teams.data ?? []}
      requestTypes={types.data ?? []}
      questions={questions}
      tiers={tierData.tiers}
      mapping={tierData.mapping}
      offDays={tierData.offDays}
      recentApprovers={approvers}
      recentBuHeads={buHeads}
      fixed={fixed}
      prefill={prefill}
      socialPost={socialPost}
      contentRequest={contentRequest}
      copyOf={copyOf}
    />
  );
}
