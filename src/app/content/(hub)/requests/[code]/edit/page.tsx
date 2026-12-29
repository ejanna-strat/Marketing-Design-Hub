import { notFound, redirect } from "next/navigation";
import { loadRequestView } from "@/app/content/request-view";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { loadFormProps } from "../../form-props";
import { ContentRequestForm } from "../../new/ContentRequestForm";

// Edit a content request (owner, Dec 29): the requester while it's a New
// request (like Creative Hub), Marketing while it's open.
export default async function EditContentRequestPage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ from?: string }>;
}) {
  const [{ code }, sp] = await Promise.all([params, searchParams]);
  if (!/^MCR-\d{2}-\d{4}$/.test(code)) notFound();
  const user = await requireUser();
  const supabase = await createClient();
  const view = await loadRequestView(supabase, code);
  if (!view) notFound();
  const r = view.req;
  const mine = r.requester_id === user.id;
  // Started from the Content Pipeline: go back there (owner, Dec 29).
  const from = user.isStaff && (sp.from === "pipeline" || !mine) ? "pipeline" : "mine";
  const back = from === "pipeline" ? `/content/pipeline/${code}` : `/content/requests/${code}`;
  const open = !["completed", "cancelled", "returned"].includes(r.status);
  if (!open || !(user.isStaff || (mine && r.status === "new_request"))) redirect(back);
  const props = await loadFormProps(user, supabase);
  return (
    <ContentRequestForm
      {...props}
      abm={{ show: props.abm.show || r.is_abm === true, questions: props.abm.questions }}
      edit={{
        code,
        back,
        from,
        values: {
          requester_name: r.requester_name,
          team_id: r.team_id ?? "",
          title: r.title ?? "",
          campaign: r.campaign ?? "",
          sub_campaign: r.sub_campaign ?? "",
          campaign_notes: r.campaign_notes ?? "",
          asset_type: r.asset_type ?? "",
          objectives: r.objectives,
          audience: r.audience,
          industry: r.industry ?? "",
          services: r.services,
          channels: r.channels,
          draft_format: r.draft_format,
          word_count: r.word_count,
          draft_link: r.draft_link,
          template_link: r.template_link,
          content_references: r.content_references,
          mandatories: r.mandatories,
          notes: r.notes,
          needed_by: r.needed_by,
          needs_bu_approval: r.needs_bu_approval,
          bu_head_name: r.bu_head_name ?? "",
          bu_head_email: r.bu_head_email ?? "",
          reviewers: r.reviewers,
          main_approver:
            !r.needs_bu_approval && r.main_approver_email && r.main_approver_email !== r.requester_email.toLowerCase()
              ? r.main_approver_email
              : "",
          is_deal: r.is_deal === null ? "" : r.is_deal ? "yes" : "no",
          deal_name: r.deal_name ?? "",
          deal_size: r.deal_size === null ? "" : r.deal_size.toLocaleString("en-US"),
          is_abm: r.is_abm === null ? "" : r.is_abm ? "yes" : "no",
          abm_answers: r.abm_answers ?? {},
          marketing_initiated: r.marketing_initiated,
        },
      }}
    />
  );
}
