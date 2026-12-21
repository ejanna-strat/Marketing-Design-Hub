import { MailIcon, PencilIcon } from "lucide-react";
import { BackToList } from "@/components/data-table/ListMemory";
import { FeedbackCard } from "@/components/feedback/FeedbackCard";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  DateNeededEditor,
  FirstDraftDueEditor,
  DesignersEditor,
  GeneralInfoEditor,
  LinkEditor,
  StatusSelect,
} from "@/components/requests/editors";
import { Item, RequestInfo } from "@/components/requests/RequestInfo";
import { OnHoldBar } from "@/components/requests/OnHoldBar";
import { RushTag } from "@/components/requests/RushTag";
import { TierEditor } from "@/components/requests/TierPicker";
import { DatesPanel, ProposeDatesButton } from "@/components/requests/DatesProposal";
import { WorkflowPanel } from "@/components/requests/WorkflowPanel";
import { RevisionsBox } from "@/components/requests/RevisionsBox";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireStaff } from "@/lib/auth";
import { formatDate, formatDateTime, todayInManila } from "@/lib/dates";
import { loadOffDayList } from "@/lib/holidays";
import { type EmailLogEntry, loadEmailLog } from "@/lib/email/log";
import { one } from "@/lib/feedback";
import { getRequestByCode } from "@/lib/requests/detail";
import { accepted, joinNames, myRow, sortDesigners } from "@/lib/requests/designers";
import { loadRevisions } from "@/lib/requests/revisions";
import {
  adminOnly,
  designerAccess,
  lastReviewRound,
  OPEN_WORK_STATUSES,
  reviewRoundLabel,
  statusLabel,
} from "@/lib/statuses";
import { TIER_COLUMNS, wipPoints } from "@/lib/tiers";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/supabase/database.types";
import { outputLinks } from "@/lib/links";

// Request Details window for the Marketing team. Everyone on the team can edit
// Status, Link, Date Needed and General Information; Super Admins and Lead
// Designers also review new requests and assign or remove the designer.
export default async function AdminRequestDetailPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const user = await requireStaff();
  const supabase = await createClient();
  // All three load at once: the activity log is matched by request code, so
  // it doesn't have to wait for the request itself.
  const [request, { data: designers }, { data: log }, { data: teams }, { data: tiers }, { data: openWork }, offDays] =
    await Promise.all([
      getRequestByCode(supabase, code),
      supabase.from("designers").select("id, display_name, active").order("display_name"),
      supabase
        .from("activity_log")
        .select(
          "id, action, from_value, to_value, note, created_at, actor_label, actor:profiles(full_name), request:requests!inner(request_code)",
        )
        .eq("request.request_code", code.toUpperCase())
        .order("created_at", { ascending: false }),
      supabase.from("teams").select("id, name").eq("active", true).order("sort_order"),
      supabase.from("tiers").select(TIER_COLUMNS).order("id"),
      // For the WIP points beside each designer in Accept & assign (Dec 14).
      supabase
        .from("requests")
        .select("designer_ids, status, tier")
        .in("status", ["new_request", ...OPEN_WORK_STATUSES]),
      // Greyed-out holidays ahead, for the RUSH check (owner, Dec 21).
      loadOffDayList(supabase, todayInManila()),
    ]);
  if (!request) notFound();
  const [{ data: returnedBy }, { data: cancelledBy }, { data: proposedBy }, { data: rushDecider }, emails, revisions] =
    await Promise.all([
      request.returned_by
        ? supabase.from("profiles").select("full_name").eq("id", request.returned_by).maybeSingle()
        : { data: null },
      request.cancelled_by && request.cancelled_by !== request.requester_id
        ? supabase.from("profiles").select("full_name").eq("id", request.cancelled_by).maybeSingle()
        : { data: null },
      request.proposed_by
        ? supabase.from("profiles").select("full_name").eq("id", request.proposed_by).maybeSingle()
        : { data: null },
      request.rush_decided_by
        ? supabase.from("profiles").select("full_name").eq("id", request.rush_decided_by).maybeSingle()
        : { data: null },
      loadEmailLog(request.id),
      loadRevisions(supabase, request.id, { viewerId: user.id }),
    ]);
  const designerOptions = (designers ?? []).map((d) => ({ id: d.id, name: d.display_name, active: d.active }));

  const closed = request.status === "cancelled" || request.status === "rejected";
  const viewer = {
    designerId: user.designerId,
    isManager: user.isManager,
    isAdmin: user.isAdmin,
    isMarketingLead: user.isMarketingLead,
  };
  const team = sortDesigners(request.request_designers);
  const access = designerAccess(request.status, request.designer_ids, viewer);
  // A designer on it who hasn't accepted yet can't change the status or links
  // (owner, Nov 12); Super Admins and Lead Designers keep their rights.
  const awaitingMe = !user.isManager && myRow(team, user.designerId)?.response === "pending";
  // The latest Ask to reassign, shown while other designers are still on it
  // (until the designers change again).
  // The tier: the request's designers and Lead Designers / Super Admins set
  // or change it until it's cancelled or returned; Completed too, so past
  // requests can be tagged RUSH (owner, Dec 14–15).
  const wip = wipPoints(openWork ?? [], tiers ?? []);
  const tierCtx = {
    tiers: tiers ?? [],
    tier: request.tier,
    isRush: request.is_rush,
    firstDraftDue: request.first_draft_due,
    dateNeeded: request.date_needed,
    offDays,
  };
  const canChangeTier =
    !adminOnly(viewer) &&
    !closed &&
    (user.isManager || (!!user.designerId && request.designer_ids.includes(user.designerId)));
  // Proposed dates (owner, Dec 14): before work starts, Super Admins / Lead
  // Designers propose new deadlines; a declined RUSH needs them until the
  // requester has accepted new dates.
  const beforeWork = request.status === "new_request" || request.status === "designer_assigned";
  const canProposeDates = user.isManager && beforeWork && request.rush_status !== "pending";
  const datesSettledAfterDecline = (log ?? []).some(
    (e) => e.action === "dates_accepted" && !!request.rush_decided_at && e.created_at > request.rush_decided_at,
  );
  const currentDates = { first: request.first_draft_due, final: request.date_needed };
  const lastDesignerEvent = (log ?? []).find((e) =>
    ["designer_added", "designer_removed", "designer_accepted", "reassign_requested", "designer"].includes(e.action),
  );
  const lastReassign =
    lastDesignerEvent?.action === "reassign_requested" && team.length > 0
      ? {
          name: lastDesignerEvent.actor?.full_name ?? lastDesignerEvent.actor_label ?? "A designer",
          reason: lastDesignerEvent.note ?? "",
        }
      : null;

  return (
    <div className="space-y-6">
      <BackToList fallbackHref="/admin/pipeline" fallbackLabel="Marketing Design Pipeline" />
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <p className="flex items-center gap-2 font-mono text-sm text-muted-foreground">
            {request.request_code}
            {request.is_rush && <RushTag />}
          </p>
          <h1 className="text-2xl font-bold">{request.title}</h1>
          <p className="text-sm text-muted-foreground">
            {request.request_type?.name} · Requested by {request.requester_name} ({request.team?.name})
          </p>
        </div>
        <WorkflowPanel
          isManager={user.isManager}
          myDesignerId={user.designerId}
          canAddMe={access.canAddMe}
          tier={tierCtx}
          isMarketingLead={user.isMarketingLead}
          designers={designerOptions
            .filter((d) => d.active)
            .map((d) => ({ id: d.id, name: d.name, wip: wip[d.id] ?? 0 }))}
          state={{
            requestId: request.id,
            status: request.status,
            designers: team.map((d) => ({
              id: d.designer_id,
              name: d.designer?.display_name ?? "the designer",
              response: d.response,
              respondedAt: d.responded_at,
            })),
            lastReassign,
            returnReason: request.return_reason,
            returnedByName: returnedBy?.full_name ?? null,
            reassignReason: request.reassign_reason,
            cancelReason: request.cancel_reason,
            cancelledByName:
              request.cancelled_by && request.cancelled_by === request.requester_id
                ? "the requester"
                : (cancelledBy?.full_name ?? null),
            rushStatus: request.rush_status,
            datesProposed: !!request.proposed_date_needed,
          }}
        />
      </div>

      <DatesPanel
        requestId={request.id}
        current={currentDates}
        canPropose={canProposeDates}
        proposed={
          request.proposed_date_needed
            ? {
                first: request.proposed_first_draft_due,
                final: request.proposed_date_needed,
                note: request.proposed_note,
                by: proposedBy?.full_name ?? null,
                at: request.proposed_at ?? request.updated_at,
              }
            : null
        }
        declined={
          request.rush_status === "declined" && beforeWork && !datesSettledAfterDecline
            ? { reason: request.rush_decline_reason, by: rushDecider?.full_name ?? null }
            : null
        }
      />

      {request.status === "on_hold" && (
        <OnHoldBar
          requestId={request.id}
          since={request.on_hold_since}
          from={request.on_hold_from}
          reason={request.on_hold_reason}
          canAct={!adminOnly(viewer) && !awaitingMe}
        />
      )}

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Pipeline</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
                <Item
                  label="Status"
                  value={
                    <StatusSelect
                      requestId={request.id}
                      value={request.status}
                      hasDesigner={team.length > 0}
                      hasLink={outputLinks(request).length > 0}
                      accepted={request.designer_response === "accepted"}
                      designTeamOnly={adminOnly(viewer)}
                      awaitingMe={awaitingMe}
                      reviewRound={request.review_round}
                      lastRound={lastReviewRound(request.tier_info?.revision_rounds)}
                      canCorrectRound={user.isManager || myRow(team, user.designerId)?.response === "accepted"}
                    />
                  }
                />
                <Item
                  label="Tier"
                  value={<TierEditor requestId={request.id} ctx={tierCtx} canEdit={canChangeTier} />}
                />
                <Item
                  label={team.length > 1 ? "Assigned Designers" : "Assigned Designer"}
                  value={
                    <DesignersEditor
                      requestId={request.id}
                      value={team}
                      designers={designerOptions}
                      canEdit={access.canEdit}
                      locked={access.locked}
                      selfId={user.designerId}
                    />
                  }
                />
                <Item
                  label="Link to Output"
                  value={
                    <LinkEditor
                      requestId={request.id}
                      links={request}
                      locked={closed || awaitingMe}
                      notStarted={!request.date_started}
                    />
                  }
                />
                <Item
                  label="First Draft Deadline"
                  value={
                    closed ? (
                      formatDate(request.first_draft_due)
                    ) : (
                      <FirstDraftDueEditor
                        requestId={request.id}
                        value={request.first_draft_due}
                        dateNeeded={request.date_needed}
                      />
                    )
                  }
                />
                <Item
                  label="Final Delivery Deadline"
                  value={
                    closed ? (
                      formatDate(request.date_needed)
                    ) : (
                      <DateNeededEditor
                        requestId={request.id}
                        value={request.date_needed}
                        firstDraftDue={request.first_draft_due}
                      />
                    )
                  }
                />
                {canProposeDates && !request.proposed_date_needed && request.rush_status !== "declined" && (
                  <Item
                    label="Dates not feasible?"
                    value={<ProposeDatesButton requestId={request.id} current={currentDates} />}
                  />
                )}
                {/* Turnaround counts from here (owner, Dec 15). */}
                <Item label="Dates settled" value={formatDate(request.dates_settled_at)} />
                <Item label="Date Started" value={formatDate(request.date_started)} />
                <Item label="Date Completed" value={formatDate(request.date_completed)} />
              </dl>
            </CardContent>
          </Card>
          {/* Revision requests (Release 3, owner Dec 14). */}
          {(request.review_round > 0 || revisions.length > 0) && (
            <RevisionsBox
              requestId={request.id}
              code={request.request_code}
              status={request.status}
              reviewRound={request.review_round}
              lastRound={lastReviewRound(request.tier_info?.revision_rounds)}
              revisions={revisions}
              audience="team"
              canAct={user.isManager || myRow(team, user.designerId)?.response === "accepted"}
              designerName={
                joinNames(
                  accepted(team)
                    .map((d) => d.designer?.display_name)
                    .filter((n): n is string => !!n),
                ) || "the designer"
              }
            />
          )}
          <FeedbackCard
            feedback={one(request.feedback)}
            status={request.status}
            code={request.request_code}
            audience="staff"
          />
          <RequestInfo
            request={request}
            copyApprover
            // Cancelled and Returned requests are read-only except the status (owner, Oct 21).
            specsActions={
              closed ? undefined : (
                <Button asChild variant="outline" size="sm">
                  <Link href={`/admin/requests/${request.request_code}/specifications`}>
                    <PencilIcon />
                    Edit specifications
                  </Link>
                </Button>
              )
            }
            generalActions={
              closed ? undefined : (
                <GeneralInfoEditor
                  requestId={request.id}
                  teams={teams ?? []}
                  value={{
                    title: request.title,
                    projectOverview: request.project_overview ?? "",
                    requesterName: request.requester_name,
                    teamId: request.team_id,
                    dateNeeded: request.date_needed,
                    firstDraftDue: request.first_draft_due ?? "",
                    approverName: request.final_approver_name,
                    approverEmail: request.final_approver_email,
                    isDeal: request.is_deal,
                    dealName: request.deal_name ?? "",
                    dealSize: request.deal_size === null ? "" : String(request.deal_size),
                  }}
                />
              )
            }
          />
        </div>

        <Card className="xl:sticky xl:top-20">
          <CardHeader>
            <CardTitle>Activity Log</CardTitle>
          </CardHeader>
          <CardContent>
            <ActivityLog entries={log ?? []} emails={emails} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

type LogEntry = Pick<
  Tables<"activity_log">,
  "id" | "action" | "from_value" | "to_value" | "note" | "created_at" | "actor_label"
> & {
  actor: { full_name: string } | null;
};

const FIELD_NAMES: Record<string, string> = {
  title: "Request Title",
  requester_name: "Requester's Name",
  team: "Business Unit",
  final_approver: "Final Approver",
  status: "Status",
  designer: "Assigned Designer",
  link_to_output: "Link to Output",
  link_to_output_2: "Link to Output 2",
  link_to_output_3: "Link to Output 3",
  date_needed: "Final Delivery Deadline",
  first_draft_due: "First Draft Deadline",
  output_needed: "Output Needed",
  tier: "Tier",
  rush: "RUSH",
};

// Log entries that are a sentence on their own (no old → new values).
const SENTENCES: Record<string, string> = {
  created: "submitted the request",
  edited: "edited the request details",
  specs: "edited the request specifications",
  designer_accepted: "accepted the request",
  reassign_requested: "asked to reassign the request",
  returned: "returned the request",
  cancelled: "cancelled the request",
  kept_on_hold: "kept the request on hold",
  on_hold_reason: "gave the reason for On hold",
  rush_approved: "approved the RUSH request",
  rush_declined: "declined the RUSH request",
  dates_accepted: "accepted the proposed dates",
  revision_edited: "edited the revision request",
  revision_started: "started work on the revisions",
  final_approved: "approved the final output",
  auto_completed: "marked the request Completed after two review reminders",
  project_overview: "changed Project Overview and Background",
};

// Designer changes since several designers (owner, Nov 12), as sentences.
function designerSentence(e: LogEntry): string | null {
  if (e.action === "designer_added") {
    if (e.note === "Took the request") return "took the request";
    if (e.note === "Added themselves") return "added themselves as a designer";
    return `added ${e.to_value ?? "a designer"} as a designer`;
  }
  if (e.action === "designer_removed") return `removed ${e.from_value ?? "a designer"} as a designer`;
  return null;
}

// The old single-designer entries keep their wording: a taken request reads
// like the new one.
// Revision requests (Release 3): the round they were on.
function revisionSentence(e: LogEntry): string | null {
  const round = reviewRoundLabel(Number(e.to_value) || 1);
  if (e.action === "revision_requested") return `requested revisions on ${round}`;
  if (e.action === "revision_resolved") return `resolved the revisions on ${round}`;
  return null;
}

const sentence = (e: LogEntry) =>
  revisionSentence(e) ??
  designerSentence(e) ??
  (e.action === "designer" && e.note === "Took the request" ? "took the request" : null) ??
  SENTENCES[e.action] ??
  null;

function showValue(action: string, value: string | null) {
  if (!value) return "—";
  if (action === "status") return statusLabel(value);
  if (action === "date_needed" || action === "first_draft_due") return formatDate(value);
  if (action === "tier") return `Tier ${value}`;
  if (action === "dates_proposed" || action === "dates_accepted")
    return value
      .split(" / ")
      .map((d) => (d ? formatDate(d) : "—"))
      .join(" / ");
  return value;
}

function LogItem({ e }: { e: LogEntry }) {
  return (
    <li className="relative text-sm">
      <span className="absolute top-1.5 -left-[25px] size-2.5 rounded-full border-2 border-background bg-brand" />
      <p>
        <span className="font-medium">{e.actor?.full_name ?? e.actor_label ?? "System"}</span>{" "}
        {sentence(e) ? (
          sentence(e)
        ) : e.action === "feedback" ? (
          <>
            shared feedback: <span className="font-medium">{Number(e.to_value).toFixed(1)} ⭐</span>
          </>
        ) : e.action === "dates_proposed" ? (
          <>
            proposed new dates <span className="text-muted-foreground">(first draft / final)</span>
          </>
        ) : (
          <>
            changed <span className="font-medium">{FIELD_NAMES[e.action] ?? e.action}</span>
          </>
        )}
      </p>
      {!sentence(e) && e.action !== "feedback" && (
        <p className="mt-1 break-words text-muted-foreground">
          <span className="line-through decoration-muted-foreground/50">{showValue(e.action, e.from_value)}</span>
          {" → "}
          <span className="text-foreground">{showValue(e.action, e.to_value)}</span>
        </p>
      )}
      {e.note &&
        (!sentence(e) ||
          [
            "returned",
            "reassign_requested",
            "on_hold_reason",
            "rush_declined",
            "revision_requested",
            "revision_resolved",
          ].includes(e.action)) &&
        e.note !== "Took the request" && <p className="mt-1 text-muted-foreground">{e.note}</p>}
      <time className="mt-1 block text-xs text-muted-foreground" dateTime={e.created_at}>
        {formatDateTime(e.created_at)}
      </time>
    </li>
  );
}

// Automated emails sit in the same timeline (owner, Dec 15), with a grey
// envelope instead of the blue dot.
function EmailItem({ e }: { e: EmailLogEntry }) {
  const shown = e.to.slice(0, 3);
  const more = e.to.length - shown.length;
  return (
    <li className="relative text-sm">
      <span className="absolute top-0.5 -left-[29px] flex size-4.5 items-center justify-center rounded-full border-2 border-background bg-muted text-muted-foreground">
        <MailIcon className="size-2.5" />
      </span>
      <p>
        <span className="text-muted-foreground">Email sent:</span> <span className="font-medium">{e.name}</span>
      </p>
      {e.to.length > 0 && (
        <p className="mt-1 break-words text-muted-foreground" title={more > 0 ? e.to.join(", ") : undefined}>
          To {shown.join(", ")}
          {more > 0 && ` and ${more} more`}
        </p>
      )}
      <time className="mt-1 block text-xs text-muted-foreground" dateTime={e.sentAt}>
        {formatDateTime(e.sentAt)}
      </time>
    </li>
  );
}

function ActivityLog({ entries, emails }: { entries: LogEntry[]; emails: EmailLogEntry[] }) {
  if (entries.length === 0 && emails.length === 0)
    return <p className="text-sm text-muted-foreground">No activity yet.</p>;
  // One timeline, newest first.
  const items = [
    ...entries.map((e) => ({ at: e.created_at, entry: e, email: null })),
    ...emails.map((m) => ({ at: m.sentAt, entry: null, email: m })),
  ].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
  return (
    <ol className="relative space-y-5 border-l pl-5">
      {items.map(({ entry: e, email }) =>
        email ? <EmailItem key={`email-${email.id}`} e={email} /> : <LogItem key={e!.id} e={e!} />,
      )}
    </ol>
  );
}
