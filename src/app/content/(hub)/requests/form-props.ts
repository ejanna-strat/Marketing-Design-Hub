import type { CurrentUser } from "@/lib/auth";
import { canHandleContent } from "@/lib/content";
import { loadAbmQuestions, loadFormOptions, loadSettings, loadWording, optionValues } from "@/lib/content-data";
import { todayInManila } from "@/lib/dates";
import { loadFields } from "@/lib/planner-data";
import type { createClient } from "@/lib/supabase/server";
import type { PlannerList } from "./new/ContentRequestForm";

// What the content request form needs (new and edit, owner Dec 29).
export async function loadFormProps(user: CurrentUser, supabase: Awaited<ReturnType<typeof createClient>>) {
  // Asset types: Marketing sees all; others only those shown to requesters.
  let types = supabase.from("content_asset_types").select("name, revision_limit").eq("active", true);
  if (!user.isStaff) types = types.eq("requester_visible", true);
  const [
    { data: teams },
    options,
    fields,
    { data: assetTypes },
    settings,
    abmQuestions,
    { data: past },
    { data: profile },
    wording,
  ] = await Promise.all([
    supabase.from("teams").select("id, name").eq("active", true).order("sort_order"),
    loadFormOptions(supabase),
    loadFields(supabase),
    types.order("sort_order").order("name"),
    loadSettings(supabase),
    loadAbmQuestions(supabase),
    supabase
      .from("content_requests")
      .select("reviewers, created_at")
      .eq("requester_id", user.id)
      .order("created_at", { ascending: false })
      .limit(30),
    supabase.from("profiles").select("hidden_approvers").eq("id", user.id).maybeSingle(),
    loadWording(supabase),
  ]);
  // × on a suggestion hides it until that reviewer is used again (same list as approvers).
  const hidden = (profile?.hidden_approvers ?? {}) as Record<string, string>;
  // Earlier reviewers, one per email, newest first (owner, Dec 29).
  const pastReviewers: { name: string; email: string }[] = [];
  for (const row of past ?? [])
    for (const r of (Array.isArray(row.reviewers) ? row.reviewers : []) as { name?: string; email?: string }[]) {
      const email = r.email?.trim();
      const key = email?.toLowerCase() ?? "";
      if (!email || !r.name?.trim() || key === user.email.toLowerCase()) continue;
      if (hidden[key] && row.created_at <= hidden[key]) continue;
      if (!pastReviewers.some((p) => p.email.toLowerCase() === key)) pastReviewers.push({ name: r.name.trim(), email });
    }
  const list = (key: string, fallback: string): PlannerList => {
    const f = fields.find((x) => x.key === key);
    return {
      label: f?.label ?? fallback,
      options: f?.options ?? [],
      parents: f?.option_parents ?? {},
      allowOther: !!f?.allow_other,
      allowNa: !!f?.allow_na,
    };
  };
  return {
    wording,
    user: { name: user.fullName, email: user.email, teamId: user.teamId },
    canInitiate: canHandleContent(user),
    pastReviewers: pastReviewers.slice(0, 5),
    teams: teams ?? [],
    today: todayInManila(),
    assetTypes: (assetTypes ?? []).map((t) => ({ name: t.name, rounds: t.revision_limit })),
    lists: { channels: optionValues(options, "channel"), draftFormats: optionValues(options, "draft_format") },
    abm: { show: settings.show_abm_section, questions: abmQuestions },
    planner: {
      campaign: list("campaign", "Campaign"),
      subCampaign: list("sub_campaign", "Sub-campaign"),
      industry: list("industry", "Industry"),
      service: list("service", "Service"),
    },
  };
}
