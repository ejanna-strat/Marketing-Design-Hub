import { previousWorkingDay } from "@/lib/holidays";
import { requireUser } from "@/lib/auth";
import { todayInManila } from "@/lib/dates";
import { loadFixedFields, loadFormQuestions, loadTierData } from "@/lib/requests/form-data";
import { createClient } from "@/lib/supabase/server";
import { recentApprovers, recentBuHeads } from "@/lib/requests/recent-approvers";
import { NewRequestForm } from "./NewRequestForm";

// ?post=<id>: filed from a Social Media Planner post (owner, Dec 16). The
// form starts with the post's title, a Final Delivery Deadline one working day
// before the post goes out, and the social media type; the team can change
// anything before submitting.
export default async function NewRequestPage({ searchParams }: { searchParams: Promise<{ post?: string }> }) {
  const { post: postId } = await searchParams;
  const user = await requireUser();
  const supabase = await createClient();

  const [teams, types, questions, tierData, approvers, fixed, buHeads, post] = await Promise.all([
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
  ]);
  const error = teams.error ?? types.error;
  if (error) throw new Error(error.message);

  let prefill: Record<string, string> | undefined;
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
    />
  );
}
