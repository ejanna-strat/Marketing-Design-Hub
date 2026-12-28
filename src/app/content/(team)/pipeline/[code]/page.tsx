import { ArrowLeftIcon, PencilIcon } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FeedbackSection } from "@/app/content/(hub)/items/[id]/FeedbackSection";
import { ActivityLog, loadRequestView, RequestSections } from "@/app/content/request-view";
import { Button } from "@/components/ui/button";
import { requireStaff } from "@/lib/auth";
import { canHandleContent, CONTENT_STATUS_LABELS, CONTENT_STATUS_STYLES } from "@/lib/content";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { ActionBar, DesignCard, PipelineCard } from "./Workflow";

// A content request for Marketing (owner, Dec 29), like Creative Hub's staff
// request page: the writer's actions, Pipeline, Design, the request in
// sections, Feedback and the Activity log. Inside the left-menu layout.
export default async function ContentPipelineRequestPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!/^MCR-\d{2}-\d{4}$/.test(code)) notFound();
  const user = await requireStaff();
  const supabase = await createClient();
  const view = await loadRequestView(supabase, code);
  if (!view) notFound();
  const r = view.req;
  const editable = !["completed", "cancelled", "returned"].includes(r.status);

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <Link
        href="/content/pipeline"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeftIcon className="size-4" />
        Back to Content Pipeline
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h1 className="flex flex-wrap items-center gap-3 text-2xl font-semibold">
            <span className="font-mono">{r.request_code}</span>
            <span className={cn("rounded-full px-2.5 py-0.5 text-sm font-medium", CONTENT_STATUS_STYLES[r.status])}>
              {CONTENT_STATUS_LABELS[r.status] ?? r.status}
            </span>
          </h1>
          {r.title && <p className="text-lg text-muted-foreground">{r.title}</p>}
        </div>
        {editable && (
          <Button asChild variant="outline">
            <Link href={`/content/requests/${r.request_code}/edit`}>
              <PencilIcon />
              Edit details
            </Link>
          </Button>
        )}
      </div>
      <ActionBar req={r} canHandle={canHandleContent(user)} />
      <div className="grid gap-5 lg:grid-cols-2">
        <PipelineCard req={r} />
        <DesignCard req={r} design={view.design} />
      </div>
      <RequestSections view={view} />
      {r.library_item_id && (
        <FeedbackSection
          itemId={r.library_item_id}
          completed
          mine={view.feedback.find((f) => f.user_id === user.id) ?? null}
          all={view.feedback}
          isStaff
          askProcess={r.requester_id === user.id}
        />
      )}
      <ActivityLog log={view.log} />
    </div>
  );
}
