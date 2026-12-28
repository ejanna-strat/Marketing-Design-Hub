import type { CurrentUser } from "@/lib/auth";
import { canHandleContent } from "@/lib/content";
import { loadAbmQuestions, loadFormOptions, loadSettings, optionValues } from "@/lib/content-data";
import { todayInManila } from "@/lib/dates";
import { loadFields } from "@/lib/planner-data";
import type { createClient } from "@/lib/supabase/server";
import type { PlannerList } from "./new/ContentRequestForm";

// What the content request form needs (new and edit, owner Dec 29).
export async function loadFormProps(user: CurrentUser, supabase: Awaited<ReturnType<typeof createClient>>) {
  // Asset types: Marketing sees all; others only those shown to requesters.
  let types = supabase.from("content_asset_types").select("name, revision_limit").eq("active", true);
  if (!user.isStaff) types = types.eq("requester_visible", true);
  const [{ data: teams }, options, fields, { data: assetTypes }, settings, abmQuestions] = await Promise.all([
    supabase.from("teams").select("id, name").eq("active", true).order("sort_order"),
    loadFormOptions(supabase),
    loadFields(supabase),
    types.order("sort_order").order("name"),
    loadSettings(supabase),
    loadAbmQuestions(supabase),
  ]);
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
    user: { name: user.fullName, email: user.email, teamId: user.teamId },
    canInitiate: canHandleContent(user),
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
