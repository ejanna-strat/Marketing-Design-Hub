import { format, parseISO } from "date-fns";
import { ArrowLeftIcon } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { FeedbackSection } from "@/app/content/(hub)/items/[id]/FeedbackSection";
import { LinkCell } from "@/app/content/LibraryTable";
import { ActivityLog, loadRequestView, RequestSections, Row, Section } from "@/app/content/request-view";
import { requireUser } from "@/lib/auth";
import { CONTENT_STATUS_LABELS, CONTENT_STATUS_STYLES } from "@/lib/content";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { RequesterActions } from "./RequesterActions";

const day = (v: string | null) => (v ? format(parseISO(v), "MMM d, yyyy") : "—");

// The requester's view of a content request (owner, Dec 29): in sections,
// with Progress, Feedback once completed, and the Activity log. Marketing
// opening someone else's request goes to the Content Pipeline page.
export default async function ContentRequestPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!/^MCR-\d{2}-\d{4}$/.test(code)) notFound();
  const user = await requireUser();
  const supabase = await createClient();
  const view = await loadRequestView(supabase, code);
  if (!view) notFound();
  const r = view.req;
  if (user.isStaff && r.requester_id !== user.id) redirect(`/content/pipeline/${code}`);

  return (
    <div className="space-y-5">
      <Link
        href="/content/my-requests"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeftIcon className="size-4" />
        Back to My Requests
      </Link>
      <div className="space-y-1">
        <h1 className="flex flex-wrap items-center gap-3 text-2xl font-semibold">
          <span className="font-mono">{r.request_code}</span>
          <span className={cn("rounded-full px-2.5 py-0.5 text-sm font-medium", CONTENT_STATUS_STYLES[r.status])}>
            {CONTENT_STATUS_LABELS[r.status] ?? r.status}
          </span>
        </h1>
        {r.title && <p className="text-lg text-muted-foreground">{r.title}</p>}
      </div>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_22rem] xl:items-start">
        <div className="min-w-0 space-y-5">
          <RequesterActions req={r} />
          {!["new_request", "cancelled", "returned"].includes(r.status) && (
            <Section title="Progress">
              <Row label="Due date">{day(r.due_date)}</Row>
              <Row label="Date started">{day(r.date_started)}</Row>
              <Row label="Date completed">{day(r.date_completed)}</Row>
              {r.status === "completed" && (
                <Row label="Final output">
                  <LinkCell url={r.final_link} label="final output link" full />
                </Row>
              )}
              {r.published && r.website_link && (
                <Row label="Website">
                  <LinkCell url={r.website_link} label="website link" full />
                </Row>
              )}
              {r.published && r.youtube_link && (
                <Row label="YouTube">
                  <LinkCell url={r.youtube_link} label="YouTube link" full />
                </Row>
              )}
            </Section>
          )}
          <RequestSections view={view} />
          {r.status === "completed" && r.library_item_id && (
            <FeedbackSection
              itemId={r.library_item_id}
              completed
              mine={view.feedback.find((f) => f.user_id === user.id) ?? null}
              all={[]}
              isStaff={false}
              askProcess={r.requester_id === user.id}
            />
          )}
        </div>
        <aside className="xl:sticky xl:top-[calc(5rem+var(--strip-h))]">
          <ActivityLog log={view.log} />
        </aside>
      </div>
    </div>
  );
}
