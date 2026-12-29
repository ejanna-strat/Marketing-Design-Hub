import { format, parseISO } from "date-fns";
import { notFound, redirect } from "next/navigation";
import { FeedbackSection } from "@/app/content/(hub)/items/[id]/FeedbackSection";
import { LinkCell } from "@/app/content/LibraryTable";
import { loadRequestView, RequestSections } from "@/app/content/request-view";
import { ReviewBox } from "@/app/content/ReviewBox";
import { FeedbackCard } from "@/components/feedback/FeedbackCard";
import { OutputLinkList } from "@/components/LinkifiedText";
import { BackToList } from "@/components/data-table/ListMemory";
import { Field, RequestHeader } from "@/components/request-page";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import {
  CONTENT_STATUS_LABELS,
  CONTENT_STATUS_STYLES,
  type ContentLink,
  linkName,
  NEEDS_EDITABLE_LINK,
  NEEDS_FINAL_LINK,
  showReview,
} from "@/lib/content";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { RequesterButtons, RequesterNotices } from "./RequesterActions";

const day = (v: string | null) => (v ? format(parseISO(v), "MMM d, yyyy") : null);

// The requester's view of a content request (owner, Dec 29), laid out like
// Creative Hub's: header with Cancel / Edit, notices, a Status card, the
// request in sections and Feedback once completed. Marketing opening someone
// else's request goes to the Content Pipeline page.
export default async function ContentRequestPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!/^MCR-\d{2}-\d{4}$/.test(code)) notFound();
  const user = await requireUser();
  const supabase = await createClient();
  const view = await loadRequestView(supabase, code);
  if (!view) notFound();
  const r = view.req;
  // The requester, or a reviewer named on the request (owner, Dec 29); anyone
  // else on the Marketing team goes to the Content Pipeline page.
  const mine = r.requester_id === user.id;
  const { data: kind } = await supabase.rpc("content_reviewer_kind", { p_request: r.id });
  if (user.isStaff && !mine && !kind) redirect(`/content/pipeline/${code}`);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <BackToList fallbackHref="/content/my-requests" fallbackLabel="My Requests" within="/content/my-requests" />
      <RequestHeader
        code={r.request_code}
        title={r.title ?? r.request_code}
        subtitle={`Requested ${day(r.created_at)}`}
        actions={mine ? <RequesterButtons req={r} /> : undefined}
      />
      {mine && <RequesterNotices req={r} />}
      <Card>
        <CardHeader>
          <CardTitle>Status</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
            <Field
              label="Status"
              value={
                <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium", CONTENT_STATUS_STYLES[r.status])}>
                  {CONTENT_STATUS_LABELS[r.status] ?? r.status}
                </span>
              }
            />
            <Field label="Date Needed" value={day(r.needed_by)} />
            <Field label="Date started" value={day(r.date_started)} />
            <Field label="Date completed" value={day(r.date_completed)} />
            {/* The links to review (owner, Dec 29): the editable file once it's for
                review, the final output once that's ready. */}
            {/* Once it's at the final output, the draft is done: only the final
                output link is shown (owner, Dec 29). */}
            {NEEDS_EDITABLE_LINK.includes(r.status) && (
              <Field
                label="Editable file"
                value={
                  NEEDS_FINAL_LINK.includes(r.status) ? (
                    <span className="text-muted-foreground">Approved</span>
                  ) : (
                    <Links links={r.editable_links} />
                  )
                }
              />
            )}
            <Field
              label="Final output"
              value={NEEDS_FINAL_LINK.includes(r.status) ? <Links links={r.final_links} /> : null}
            />
            {r.published && r.website_link && (
              <Field label="Website" value={<LinkCell url={r.website_link} label="website link" />} />
            )}
            {r.published && r.youtube_link && (
              <Field label="YouTube" value={<LinkCell url={r.youtube_link} label="YouTube link" />} />
            )}
          </dl>
        </CardContent>
      </Card>
      {showReview(r, view.review) && (
        <ReviewBox
          req={r}
          review={view.review}
          place="reviewer"
          viewer={{
            userId: user.id,
            email: user.email,
            kind: kind === "main" || kind === "reviewer" ? kind : null,
            canHandle: false,
            isLead: false,
          }}
        />
      )}
      <RequestSections view={view} />
      {/* Feedback like Creative Hub's (owner, Dec 29): opens once Completed. */}
      {!mine ? null : r.library_item_id ? (
        <FeedbackSection
          itemId={r.library_item_id}
          completed
          mine={view.feedback.find((f) => f.user_id === user.id) ?? null}
          all={[]}
          isStaff={false}
          askProcess={r.requester_id === user.id}
        />
      ) : (
        <FeedbackCard feedback={null} status="pending" code={r.request_code} audience="requester" />
      )}
    </div>
  );
}

// Like Creative Hub's Link to Output: clickable names (owner, Dec 29).
function Links({ links }: { links: ContentLink[] }) {
  if (!links.length) return null;
  return (
    <OutputLinkList links={links.map((l, i) => ({ url: l.url, label: linkName(links, i), named: !!l.label.trim() }))} />
  );
}
