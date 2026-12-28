import { ArrowLeftIcon, PencilIcon } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FeedbackSection } from "@/app/content/(hub)/items/[id]/FeedbackSection";
import { ActivityLog, loadRequestView, RequestSections } from "@/app/content/request-view";
import { Button } from "@/components/ui/button";
import { requireStaff } from "@/lib/auth";
import { canHandleContent, CONTENT_STATUS_LABELS, CONTENT_STATUS_STYLES } from "@/lib/content";
import type { FieldValue, PostStatus } from "@/lib/planner";
import { loadDates, loadFields } from "@/lib/planner-data";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { type PromoEntry, SocialPromotion } from "./SocialPromotion";
import { ActionBar, DesignCard, PipelineCard } from "./Workflow";

// A content request for Marketing (owner, Dec 29), laid out like Creative
// Hub's staff request page: the writer's actions, then Pipeline, Design and
// Social Promotion, the request in sections and Feedback on the left; the
// Activity log on the right. Inside the left-menu layout.
export default async function ContentPipelineRequestPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!/^MCR-\d{2}-\d{4}$/.test(code)) notFound();
  const user = await requireStaff();
  const supabase = await createClient();
  const view = await loadRequestView(supabase, code);
  if (!view) notFound();
  const r = view.req;
  const [{ data: posts }, fields, dates] = await Promise.all([
    supabase
      .from("social_posts")
      .select("id, title, status, publish_date, publish_time, fields")
      .eq("content_request_id", r.id)
      .order("publish_date", { ascending: true, nullsFirst: false }),
    loadFields(supabase),
    loadDates(supabase),
  ]);
  const entries: PromoEntry[] = (posts ?? []).map((p) => {
    const platforms = ((p.fields ?? {}) as Record<string, FieldValue>).platforms;
    return {
      id: p.id,
      title: p.title,
      status: p.status as PostStatus,
      publish_date: p.publish_date,
      publish_time: p.publish_time,
      platforms: Array.isArray(platforms) ? platforms : platforms ? [platforms] : [],
    };
  });
  const closed = ["completed", "cancelled", "returned"].includes(r.status);

  return (
    <div className="space-y-5">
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
        {!closed && (
          <Button asChild variant="outline">
            <Link href={`/content/requests/${r.request_code}/edit?from=pipeline`}>
              <PencilIcon />
              Edit details
            </Link>
          </Button>
        )}
      </div>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_22rem] xl:items-start">
        <div className="min-w-0 space-y-5">
          <ActionBar req={r} canHandle={canHandleContent(user)} />
          <PipelineCard req={r} />
          <DesignCard req={r} design={view.design} />
          <SocialPromotion
            requestId={r.id}
            title={r.title ?? r.request_code}
            entries={entries}
            fields={fields}
            dates={dates}
            closed={r.status === "cancelled" || r.status === "returned"}
          />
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
        </div>
        <aside className="xl:sticky xl:top-[calc(5rem+var(--strip-h))]">
          <ActivityLog log={view.log} />
        </aside>
      </div>
    </div>
  );
}
