import { notFound, redirect } from "next/navigation";
import { loadRequestView } from "@/app/content/request-view";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { loadFormProps } from "../../form-props";
import { ContentRequestForm } from "../../new/ContentRequestForm";

// Edit a content request (owner, Dec 29): the requester while it's a New
// request (like Creative Hub), Marketing while it's open.
export default async function EditContentRequestPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!/^MCR-\d{2}-\d{4}$/.test(code)) notFound();
  const user = await requireUser();
  const supabase = await createClient();
  const view = await loadRequestView(supabase, code);
  if (!view) notFound();
  const r = view.req;
  const mine = r.requester_id === user.id;
  const back = user.isStaff && !mine ? `/content/pipeline/${code}` : `/content/requests/${code}`;
  const open = !["completed", "cancelled", "returned"].includes(r.status);
  if (!open || !(user.isStaff || (mine && r.status === "new_request"))) redirect(back);
  const props = await loadFormProps(user, supabase);
  return (
    <ContentRequestForm
      {...props}
      edit={{
        code,
        back,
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
        },
      }}
    />
  );
}
