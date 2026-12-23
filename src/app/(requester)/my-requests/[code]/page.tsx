import {
  CheckCircle2Icon,
  CopyIcon,
  FilePlus2Icon,
  PauseCircleIcon,
  PencilIcon,
  UndoIcon,
  XCircleIcon,
} from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CopyButton } from "@/components/CopyButton";
import { BackToList } from "@/components/data-table/ListMemory";
import { FeedbackCard } from "@/components/feedback/FeedbackCard";
import { OutputLinkList } from "@/components/LinkifiedText";
import { outputLinks } from "@/lib/links";
import { Item, RequestInfo } from "@/components/requests/RequestInfo";
import { RevisionsBox } from "@/components/requests/RevisionsBox";
import { StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { formatDate } from "@/lib/dates";
import { one } from "@/lib/feedback";
import { canRequesterEdit, getRequestByCode, withOwnDetails } from "@/lib/requests/detail";
import { accepted } from "@/lib/requests/designers";
import { loadRevisions } from "@/lib/requests/revisions";
import { lastReviewRound } from "@/lib/statuses";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { CancelRequestButton } from "./CancelRequestButton";
import { ProposedDatesBox } from "./ProposedDatesBox";

// One of the signed-in person's own requests, in the same compact two-column
// layout as the staff page (owner, Oct 18). They can edit it until accepted.
export default async function MyRequestDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ saved?: string }>;
}) {
  const { code } = await params;
  const { saved } = await searchParams;
  const user = await requireUser();
  const supabase = await createClient();
  const found = await getRequestByCode(supabase, code, { requesterId: user.id });
  if (!found) notFound();
  const request = withOwnDetails(found, user);
  // Requesters see only designers who have accepted (owner, Nov 12).
  const acceptedDesigners = accepted(request.request_designers);
  const editable = canRequesterEdit(request);
  // Requesters can cancel any time before Completed (owner, Oct 21).
  const cancellable = !["completed", "cancelled", "rejected"].includes(request.status);
  // Revision requests (Release 3): shown once the 1st draft went out.
  const revisions = await loadRevisions(supabase, request.id, { viewerId: user.id, teamLabel: "The design team" });
  const showRevisions = request.review_round > 0 || revisions.length > 0;
  // Requesters can't read staff profiles, so the reviewer's name and email
  // are looked up on the server.
  const returnedBy =
    request.status === "rejected" && request.returned_by
      ? (
          await createAdminClient()
            .from("profiles")
            .select("full_name, email")
            .eq("id", request.returned_by)
            .maybeSingle()
        ).data
      : null;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Back to the tab and filters the request was opened from (owner, Oct 22). */}
      <BackToList fallbackHref="/my-requests" fallbackLabel="My Design Requests" within="/my-requests" />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <p className="font-mono text-sm text-muted-foreground">{request.request_code}</p>
          <h1 className="text-2xl font-bold">{request.title}</h1>
          <p className="text-sm text-muted-foreground">Requested {formatDate(request.created_at)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {/* Start a new request from this one (owner, Dec 23). */}
          {request.requester_id === user.id && (
            <Button asChild variant="outline">
              <Link href={`/requests/new?copy=${request.request_code}`}>
                <CopyIcon />
                Duplicate request
              </Link>
            </Button>
          )}
          {cancellable && <CancelRequestButton requestId={request.id} hasDesigner={!!request.assigned_designer_id} />}
          {editable && (
            <Button asChild>
              <Link href={`/my-requests/${request.request_code}/edit`}>
                <PencilIcon />
                Edit request
              </Link>
            </Button>
          )}
        </div>
      </div>

      {saved && (
        <p className="flex items-center gap-2 rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 p-3 text-sm text-emerald-900 dark:text-emerald-300">
          <CheckCircle2Icon className="size-4 shrink-0" />
          Your changes were saved.
        </p>
      )}
      {request.status === "rejected" && (
        <div className="space-y-3 rounded-xl border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 p-5 text-sm text-red-950 dark:text-red-300">
          <p className="flex items-center gap-2 text-base font-semibold">
            <UndoIcon className="size-5" />
            Your request was returned
          </p>
          <p>
            <span className="font-medium">Reason for Return:</span> {request.return_reason ?? "—"}
          </p>
          <p>
            For any questions or clarifications, you may coordinate with{" "}
            <span className="font-bold">{returnedBy?.full_name ?? "the Design team"}</span>
            {returnedBy?.email && (
              <span className="inline-flex items-center gap-1">
                {" "}
                ({returnedBy.email}
                <CopyButton value={returnedBy.email} label="Copy email" />)
              </span>
            )}{" "}
            that returned the request.
          </p>
          <Button asChild>
            <Link href="/requests/new">
              <FilePlus2Icon />
              Submit a New Design Request
            </Link>
          </Button>
        </div>
      )}
      {request.status === "cancelled" && (
        <div className="space-y-3 rounded-xl border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 p-5 text-sm text-red-950 dark:text-red-300">
          <p className="flex items-center gap-2 text-base font-semibold">
            <XCircleIcon className="size-5" />
            This request was cancelled
          </p>
          {request.cancel_reason && (
            <p>
              <span className="font-medium">Reason for cancellation:</span> {request.cancel_reason}
            </p>
          )}
          <Button asChild>
            <Link href="/requests/new">
              <FilePlus2Icon />
              Submit a New Design Request
            </Link>
          </Button>
        </div>
      )}
      {/* RUSH approval and proposed dates (owner, Dec 14). */}
      {request.proposed_date_needed && (
        <ProposedDatesBox
          requestId={request.id}
          hasDesigner={!!request.assigned_designer_id}
          first={request.proposed_first_draft_due}
          final={request.proposed_date_needed}
          note={request.proposed_note}
          current={{ first: request.first_draft_due, final: request.date_needed }}
        />
      )}
      {request.rush_status === "pending" && request.status === "new_request" && (
        <div className="space-y-1 rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-950 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200">
          <p className="text-base font-semibold">Your RUSH request is waiting for approval</p>
          <p>
            Its deadlines are sooner than the usual turnaround, so a Marketing Lead reviews it first. A designer can be
            assigned once it&apos;s approved.
          </p>
        </div>
      )}
      {request.rush_status === "declined" &&
        !request.proposed_date_needed &&
        (request.status === "new_request" || request.status === "designer_assigned") && (
          <div className="space-y-1 rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-950 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200">
            <p className="text-base font-semibold">Your request wasn&apos;t approved as RUSH</p>
            {request.rush_decline_reason && (
              <p>
                <span className="font-medium">Reason:</span> {request.rush_decline_reason}
              </p>
            )}
            <p>It continues as a regular request. If new dates are needed, you&apos;ll get an email to accept them.</p>
          </div>
        )}
      {/* On hold with the team's reason (owner, Dec 14). */}
      {request.status === "on_hold" && (
        <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-950 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
          <p className="flex items-center gap-2 text-base font-semibold">
            <PauseCircleIcon className="size-5" />
            This request is on hold
          </p>
          {request.on_hold_reason && (
            <p className="whitespace-pre-line">
              <span className="font-medium">Reason:</span> {request.on_hold_reason}
            </p>
          )}
          <p>For questions, please contact the request&apos;s designer.</p>
        </div>
      )}
      {request.status === "rejected" || request.status === "cancelled" ? null : editable ? (
        <p className="text-sm text-muted-foreground">You can edit this request until it is accepted by the reviewer.</p>
      ) : (
        <p className="text-sm text-muted-foreground">
          This request has been accepted, so it can no longer be edited. For changes, please contact the Design team.
        </p>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Status</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
            <Item label="Status" value={<StatusBadge status={request.status} audience="requester" />} />
            <Item
              label={acceptedDesigners.length > 1 ? "Assigned Designers" : "Assigned Designer"}
              value={
                acceptedDesigners.length > 0 && (
                  <ul className="space-y-1">
                    {acceptedDesigners.map((d) => (
                      <li key={d.designer_id} className="inline-flex flex-wrap items-center gap-1">
                        {d.designer?.display_name} · {d.designer?.email}
                        {d.designer?.email && <CopyButton value={d.designer.email} label="Copy designer's email" />}
                      </li>
                    ))}
                  </ul>
                )
              }
            />
            <Item
              label="Link to Output"
              value={outputLinks(request).length > 0 && <OutputLinkList links={outputLinks(request)} />}
            />
            <Item label="Date Completed" value={request.date_completed && formatDate(request.date_completed)} />
          </dl>
        </CardContent>
      </Card>

      {showRevisions && (
        <RevisionsBox
          requestId={request.id}
          code={request.request_code}
          status={request.status}
          reviewRound={request.review_round}
          lastRound={lastReviewRound(request.tier_info?.revision_rounds)}
          revisions={revisions}
          audience="requester"
          canAct={request.requester_id === user.id}
        />
      )}

      <FeedbackCard
        feedback={one(request.feedback)}
        status={request.status}
        code={request.request_code}
        audience="requester"
      />

      <RequestInfo request={request} />
    </div>
  );
}
