import { format, parseISO } from "date-fns";
import { ArrowLeftIcon } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LinkifiedText } from "@/components/LinkifiedText";
import { requireUser } from "@/lib/auth";
import { CONTENT_STATUS_LABELS, REQUEST_COLUMNS, type Reviewer } from "@/lib/content";
import { createClient } from "@/lib/supabase/server";

// One content request (owner, Dec 28). Read-only for now.
export default async function ContentRequestPage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ filed?: string }>;
}) {
  const [{ code }, sp] = await Promise.all([params, searchParams]);
  if (!/^MCR-\d{2}-\d{4}$/.test(code)) notFound();
  const user = await requireUser();
  const supabase = await createClient();
  const { data: r } = await supabase
    .from("content_requests")
    .select(REQUEST_COLUMNS)
    .eq("request_code", code)
    .maybeSingle();
  if (!r) notFound();
  const { data: team } = r.team_id
    ? await supabase.from("teams").select("name").eq("id", r.team_id).maybeSingle()
    : { data: null };
  const reviewers = (Array.isArray(r.reviewers) ? r.reviewers : []) as Reviewer[];

  const row = (label: string, body: React.ReactNode) => (
    <div className="grid gap-1 py-2.5 sm:grid-cols-[14rem_1fr] sm:gap-3">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-sm break-words whitespace-pre-line">{body}</dd>
    </div>
  );

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Link
        href={r.requester_id === user.id ? "/content/my-requests" : "/content/pipeline"}
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeftIcon className="size-4" />
        {r.requester_id === user.id ? "Back to My Requests" : "Back to Content Pipeline"}
      </Link>
      {sp.filed && (
        <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
          Your content request was submitted. The content writer will confirm it and set the due date.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold">
          <span className="font-mono">{r.request_code}</span>
          {r.title && (
            <span className="block text-lg font-medium text-muted-foreground sm:inline sm:pl-3">{r.title}</span>
          )}
        </h1>
        <span className="rounded-full bg-muted px-2.5 py-0.5 text-sm font-medium">
          {CONTENT_STATUS_LABELS[r.status] ?? r.status}
        </span>
      </div>
      <section className="rounded-xl border px-4 py-2">
        <dl className="divide-y">
          {row("Requested by", `${r.requester_name} (${r.requester_email})`)}
          {row("Business Unit", team?.name ?? "—")}
          {row("Requested on", format(parseISO(r.created_at), "MMM d, yyyy"))}
          {row("Needed by", format(parseISO(r.needed_by), "MMM d, yyyy"))}
          {r.title && row("Request Title", r.title)}
          {r.campaign && row("Campaign", [r.campaign, r.sub_campaign].filter(Boolean).join(" › "))}
          {r.campaign_notes && row("Campaign remarks", r.campaign_notes)}
          {r.campaigns.length > 0 && row("Campaign alignment", r.campaigns.join(", "))}
          {row("Request", r.request_type)}
          {r.asset_type && row("Asset type", r.asset_type)}
          {row("Purpose and objective", r.objectives)}
          {row("Target audience", r.audience)}
          {r.industry && row("Industry", r.industry === "N/A" ? "Not applicable" : r.industry)}
          {r.services.length > 0 &&
            row("Service", r.services.map((x) => (x === "N/A" ? "Not applicable" : x)).join(", "))}
          {row("Channel/s", r.channels.join(", "))}
          {row("Format of the draft", r.draft_format)}
          {row("Word or character count", r.word_count)}
          {row("Link to draft", <LinkifiedText text={r.draft_link} />)}
          {row("Link to template", <LinkifiedText text={r.template_link} />)}
          {row("Content peg or references", <LinkifiedText text={r.content_references} />)}
          {row("Mandatories, dos and don'ts", r.mandatories)}
          {row("Additional notes", <LinkifiedText text={r.notes} />)}
          {row("Marketing Lead approval", "Yes")}
          {row("BU approval", r.needs_bu_approval ? `${r.bu_head_name} (${r.bu_head_email})` : "Not needed")}
          {reviewers.length > 0 && row("Other reviewers", reviewers.map((x) => `${x.name} (${x.email})`).join("\n"))}
        </dl>
      </section>
    </div>
  );
}
