import { requireUser } from "@/lib/auth";
import { loadFormOptions, optionValues } from "@/lib/content-data";
import { todayInManila } from "@/lib/dates";
import { loadFields } from "@/lib/planner-data";
import { createClient } from "@/lib/supabase/server";
import { ContentRequestForm, type PlannerList } from "./ContentRequestForm";

// New content request (owner, Dec 28): the content writer's Google Form plus
// Request Title, Campaign / Sub-campaign, Industry and Service (the planner's
// lists). Choice lists come from Hub settings → Request form.
export default async function NewContentRequestPage() {
  const user = await requireUser();
  const supabase = await createClient();
  // Asset types: Marketing sees all; others only those shown to requesters.
  let types = supabase.from("content_asset_types").select("name, revision_limit").eq("active", true);
  if (!user.isStaff) types = types.eq("requester_visible", true);
  const [{ data: teams }, options, fields, { data: assetTypes }] = await Promise.all([
    supabase.from("teams").select("id, name").eq("active", true).order("sort_order"),
    loadFormOptions(supabase),
    loadFields(supabase),
    types.order("sort_order").order("name"),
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
  return (
    <ContentRequestForm
      user={{ name: user.fullName, email: user.email, teamId: user.teamId }}
      teams={teams ?? []}
      today={todayInManila()}
      assetTypes={(assetTypes ?? []).map((t) => ({ name: t.name, rounds: t.revision_limit }))}
      lists={{
        requestTypes: optionValues(options, "request_type"),
        channels: optionValues(options, "channel"),
        draftFormats: optionValues(options, "draft_format"),
      }}
      planner={{
        campaign: list("campaign", "Campaign"),
        subCampaign: list("sub_campaign", "Sub-campaign"),
        industry: list("industry", "Industry"),
        service: list("service", "Service"),
      }}
    />
  );
}
