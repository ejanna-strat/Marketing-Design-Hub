import { notFound } from "next/navigation";
import { FeedbackSection } from "@/app/content/(hub)/items/[id]/FeedbackSection";
import { ActivityLog, loadRequestView, RequestSections } from "@/app/content/request-view";
import { ReviewBox } from "@/app/content/ReviewBox";
import { FeedbackCard } from "@/components/feedback/FeedbackCard";
import { BackToList } from "@/components/data-table/ListMemory";
import { RequestColumns, RequestHeader } from "@/components/request-page";
import { requireStaff } from "@/lib/auth";
import { canHandleContent, showReview } from "@/lib/content";
import type { FieldValue, PostStatus } from "@/lib/planner";
import { loadDates, loadFields } from "@/lib/planner-data";
import { createClient } from "@/lib/supabase/server";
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
  const [{ data: posts }, fields, dates, { data: kind }] = await Promise.all([
    supabase
      .from("social_posts")
      .select("id, title, status, publish_date, publish_time, fields")
      .eq("content_request_id", r.id)
      .order("publish_date", { ascending: true, nullsFirst: false }),
    loadFields(supabase),
    loadDates(supabase),
    supabase.rpc("content_reviewer_kind", { p_request: r.id }),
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

  const subtitle = (
    <>
      {r.asset_type ?? r.request_type ?? "Content"} ·{" "}
      {r.marketing_initiated ? (
        "Marketing initiated"
      ) : (
        <>
          Requested by {r.requester_name}
          {view.team ? ` (${view.team})` : ""}
        </>
      )}
    </>
  );

  return (
    <div className="space-y-6">
      <BackToList fallbackHref="/content/pipeline" fallbackLabel="Content Pipeline" within="/content" />
      <RequestHeader
        code={r.request_code}
        title={r.title ?? r.request_code}
        subtitle={subtitle}
        actions={<ActionBar req={r} canHandle={canHandleContent(user)} />}
      />
      <RequestColumns side={<ActivityLog log={view.log} />}>
        <PipelineCard req={r} canHandle={canHandleContent(user)} />
        {showReview(r, view.review) && (
          <ReviewBox
            req={r}
            review={view.review}
            place="team"
            viewer={{
              userId: user.id,
              email: user.email,
              kind: kind === "main" || kind === "reviewer" ? kind : null,
              canHandle: canHandleContent(user),
              isLead: user.isMarketingLead,
            }}
          />
        )}
        <DesignCard req={r} design={view.design} />
        <SocialPromotion
          content={{
            id: r.id,
            code: r.request_code,
            title: r.title ?? r.request_code,
            status: r.status,
            due: r.needed_by,
            final_link: r.final_link,
          }}
          entries={entries}
          fields={fields}
          dates={dates}
          closed={r.status === "cancelled" || r.status === "returned"}
        />
        <RequestSections
          view={view}
          editHref={closed ? undefined : `/content/requests/${r.request_code}/edit?from=pipeline`}
        />
        {/* Feedback like Creative Hub's (owner, Dec 29): opens once Completed. */}
        {r.library_item_id ? (
          <FeedbackSection
            itemId={r.library_item_id}
            completed
            mine={view.feedback.find((f) => f.user_id === user.id) ?? null}
            all={view.feedback}
            isStaff
            askProcess={r.requester_id === user.id}
          />
        ) : (
          <FeedbackCard feedback={null} status="pending" code={r.request_code} audience="staff" />
        )}
      </RequestColumns>
    </div>
  );
}
