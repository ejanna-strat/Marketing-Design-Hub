"use client";

import { format, parseISO } from "date-fns";
import {
  CheckCircle2Icon,
  CheckIcon,
  CircleDashedIcon,
  HammerIcon,
  MessageSquarePlusIcon,
  PencilIcon,
  ShieldCheckIcon,
  StarIcon,
  ArrowRightIcon,
} from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import type { ReviewData } from "@/app/content/request-view";
import {
  approveContent,
  leadApproveContent,
  moveContentToFinal,
  requestContentRevision,
  resolveContentRevision,
  startContentRevision,
  updateContentRevisionNote,
} from "@/app/content/review-actions";
import { ActionBanner } from "@/components/request-page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { type ContentRequest, linkName, REVIEW_CONTENT_STATUSES, reviewStage } from "@/lib/content";
import { OutputLinkList } from "@/components/LinkifiedText";
import { cn } from "@/lib/utils";

type Result = { ok: true } | { ok: false; error: string };
export type ReviewViewer = {
  userId: string;
  email: string;
  // 'main' = the Main approver, 'reviewer' = the requester, BU head or a listed reviewer.
  kind: "main" | "reviewer" | null;
  canHandle: boolean;
  isLead: boolean;
};

const when = (v: string) => format(parseISO(v), "MMM d, yyyy, h:mm a");
const STAGE_TEXT: Record<string, string> = {
  for_review_draft: "The 1st draft is ready for review.",
  for_review_applied: "The revised draft is ready for review.",
  for_review_final: "The final output (with layout) is ready for review.",
};

// The content review flow (owner, Dec 29), on the Marketing and requester /
// reviewer pages: who approved this round, the current revision round and its
// notes, the buttons for whoever's turn it is, and every earlier round.
// place "team" (Content Pipeline): the writer's and Marketing Lead's buttons;
// reviewers approve, ask for and edit revisions on their review page (My
// Requests), even when they're on the Marketing team (owner, Dec 29).
export function ReviewBox({
  req,
  review,
  viewer,
  place,
}: {
  req: ContentRequest;
  review: ReviewData;
  viewer: ReviewViewer;
  place: "team" | "reviewer";
}) {
  const [pending, startTransition] = useTransition();
  const [dialog, setDialog] = useState<
    | { kind: "revise"; onBehalf: boolean }
    | { kind: "approve" }
    | { kind: "resolve" }
    | { kind: "lead" }
    | { kind: "edit"; noteId: string; body: string }
    | null
  >(null);
  const [text, setText] = useState("");
  const run = (action: () => Promise<Result>, success: string) =>
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(success);
      setDialog(null);
    });
  const open = (d: NonNullable<typeof dialog>, start = "") => {
    setText(start);
    setDialog(d);
  };

  const inReview = REVIEW_CONTENT_STATUSES.includes(req.status);
  const stage = reviewStage(req.status);
  const reviewLinks = stage === "final" ? req.final_links : req.editable_links;
  const used = review.revisions.length;
  const left = review.limit === null ? null : Math.max(0, review.limit - used);
  const me = viewer.email.toLowerCase();
  // This round's approvals (a round = one For review status).
  const roundApprovals = review.approvals.filter((a) => a.round === req.review_round);
  const mainApproved = roundApprovals.some((a) => a.is_main);
  const iApproved = roundApprovals.some((a) => a.approver_email.toLowerCase() === me);
  const mainEmail = req.main_approver_email?.toLowerCase() ?? "";

  // Everyone who reviews: requester, BU head (when needed), listed reviewers.
  const people: { name: string; email: string; role: string }[] = [];
  const add = (name: string | null, email: string | null, role: string) => {
    const e = email?.trim().toLowerCase();
    if (!e || people.some((p) => p.email === e)) return;
    people.push({ name: name?.trim() || e, email: e, role });
  };
  add(req.requester_name, req.requester_email, req.marketing_initiated ? "Marketing initiated" : "Requester");
  if (req.needs_bu_approval) add(req.bu_head_name, req.bu_head_email, "BU head");
  for (const r of req.reviewers) add(r.name, r.email, "Reviewer");
  add(req.main_approver_name, req.main_approver_email, "Reviewer");
  const leadApproval = roundApprovals.find((a) => a.on_behalf);

  // Reviewer buttons only on the review page.
  const isReviewer = viewer.kind !== null && place === "reviewer";
  const handles = viewer.canHandle && place === "team";
  const canLead = viewer.isLead && inReview && review.waited >= review.leadDays;
  const canMoveOn = handles && inReview && stage === "draft" && roundApprovals.length > 0 && !mainApproved;
  const showChecklist = inReview || ["draft_approved", "final_approved"].includes(req.status);

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2">
        <div className="space-y-1.5">
          <CardTitle>Review</CardTitle>
          <CardDescription>
            {handles
              ? "One revision request is one round. Click Work in progress when you start and Resolved when the next version is ready."
              : "Put your changes for a round in one revision request (bullets or a short note are fine). You can edit it until the content writer starts."}
          </CardDescription>
        </div>
        {left !== null && (
          <Badge variant="secondary">
            {left} of {review.limit} revision {review.limit === 1 ? "round" : "rounds"} left
          </Badge>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        {/* The Marketing Lead's bypass (owner, Dec 29). */}
        {canLead && (
          <ActionBanner
            tone="red"
            icon={ShieldCheckIcon}
            title={`Waiting ${review.waited} working days for the Main approver`}
            hint={`You can approve on ${req.main_approver_name ?? "the Main approver"}'s behalf so the content moves on. The reviewers get an email with your reason.`}
          >
            <Button variant="destructive" onClick={() => open({ kind: "lead" })}>
              <ShieldCheckIcon />
              Approve on behalf of the Main approver
            </Button>
          </ActionBanner>
        )}

        {/* The reviewer's turn (pic 6). */}
        {inReview && isReviewer && (
          <div className="space-y-3 rounded-xl border border-brand/30 bg-brand-soft/40 p-4">
            <p>
              <strong>{STAGE_TEXT[req.status]}</strong>{" "}
              {iApproved
                ? viewer.kind === "main"
                  ? "You approved it."
                  : `You approved it. The ${req.main_approver_name ? `Main approver, ${req.main_approver_name},` : "Main approver"} still needs to approve it to move it on.`
                : viewer.kind === "main"
                  ? "You're the Main approver: your approval moves it to the next step."
                  : "Approve it, or request revisions."}
            </p>
            {/* What to review (owner, Dec 29). */}
            {reviewLinks.length > 0 && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                <span className="text-muted-foreground">
                  Review the {stage === "final" ? "final output" : "editable file"}:
                </span>
                <OutputLinkList
                  links={reviewLinks.map((l, i) => ({
                    url: l.url,
                    label: linkName(reviewLinks, i),
                    named: !!l.label.trim(),
                  }))}
                />
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              {!iApproved && (
                <Button disabled={pending} onClick={() => open({ kind: "approve" })}>
                  <CheckCircle2Icon />
                  {stage === "final" ? "Approve final output" : "Approve draft"}
                </Button>
              )}
              {(left === null || left > 0) && (
                <Button variant="outline" disabled={pending} onClick={() => open({ kind: "revise", onBehalf: false })}>
                  <MessageSquarePlusIcon />
                  Request revisions
                </Button>
              )}
            </div>
            {left === 0 && (
              <p className="text-sm text-muted-foreground">
                All revision rounds are used. For bigger changes, please file a new request.
              </p>
            )}
          </div>
        )}

        {place === "team" && viewer.kind && (
          <p className="rounded-lg border border-dashed p-3 text-sm">
            You&apos;re a reviewer on this request.{" "}
            <Link href={`/content/requests/${req.request_code}`} className="font-medium text-brand hover:underline">
              Open your review page
            </Link>{" "}
            to approve it or ask for revisions.
          </p>
        )}

        {/* The writer's buttons; Work in progress and Resolved sit in the round's box. */}
        {handles && inReview && (
          <div className="flex flex-wrap gap-2">
            {(left === null || left > 0) && (
              <Button variant="outline" disabled={pending} onClick={() => open({ kind: "revise", onBehalf: true })}>
                <MessageSquarePlusIcon />
                Add revisions for a reviewer
              </Button>
            )}
            {canMoveOn && (
              <Button
                variant="outline"
                disabled={pending}
                onClick={() => run(() => moveContentToFinal(req.id), "Moved on to the final output")}
              >
                <ArrowRightIcon />
                Move to final output without Main approver sign-off
              </Button>
            )}
          </div>
        )}
        {req.final_without_main && stage && (
          <p className="text-sm text-muted-foreground">
            Moved on to the final output without the Main approver&apos;s sign-off on the draft; their approval of the
            final output covers it.
          </p>
        )}

        {/* Approvals this round. */}
        {showChecklist && people.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              {stage === "final" ? "Final output" : "Draft"} approvals
            </p>
            <ul className="divide-y rounded-lg border">
              {people.map((p) => {
                const a = roundApprovals.find((x) => x.approver_email.toLowerCase() === p.email);
                const main = p.email === mainEmail;
                const ok = !!a || (main && !!leadApproval);
                return (
                  <li key={p.email} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm">
                    {ok ? (
                      <CheckCircle2Icon className="size-4 text-emerald-600" aria-label="Approved" />
                    ) : (
                      <CircleDashedIcon className="size-4 text-muted-foreground" aria-label="Waiting" />
                    )}
                    <span className="font-medium">{p.name}</span>
                    <span className="text-muted-foreground">{p.role}</span>
                    {main && (
                      <Badge variant="outline" className="gap-1">
                        <StarIcon className="size-3 fill-amber-400 text-amber-500" />
                        Main approver
                      </Badge>
                    )}
                    <span className="ml-auto text-xs text-muted-foreground">
                      {a
                        ? `Approved ${when(a.created_at)}`
                        : main && leadApproval
                          ? `Approved by the Marketing Lead (${leadApproval.approver_name})`
                          : "Waiting"}
                    </span>
                    {a?.note && <p className="basis-full pl-7 text-muted-foreground">{a.note}</p>}
                  </li>
                );
              })}
            </ul>
            {leadApproval && (
              <p className="text-sm text-muted-foreground">
                {leadApproval.approver_name} approved on the Main approver&apos;s behalf: {leadApproval.note}
              </p>
            )}
          </div>
        )}

        {/* Revision rounds, newest first. */}
        {review.revisions.length === 0 ? (
          <p className="text-sm text-muted-foreground">No revisions requested yet.</p>
        ) : (
          <ol className="space-y-3">
            {[...review.revisions].reverse().map((v, i) => (
              <li key={v.id} className="space-y-2 rounded-lg border p-3">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="font-medium">
                    Round {review.revisions.length - i} · {v.stage === "final" ? "Final output" : "Draft"}
                  </span>
                  <Badge
                    variant="secondary"
                    className={cn(
                      v.status === "open" && "bg-orange-100 text-orange-800",
                      v.status === "in_progress" && "bg-violet-100 text-violet-800",
                      v.status === "resolved" && "bg-emerald-100 text-emerald-800",
                    )}
                  >
                    {v.status === "open" ? "New" : v.status === "in_progress" ? "Work in progress" : "Resolved"}
                  </Badge>
                  <span className="text-xs text-muted-foreground">{when(v.created_at)}</span>
                  {handles && v.status !== "resolved" && (
                    <span className="ml-auto flex flex-wrap gap-2">
                      {v.status === "open" && (
                        <Button
                          size="sm"
                          disabled={pending}
                          onClick={() => run(() => startContentRevision(req.id), "Revising")}
                        >
                          <HammerIcon />
                          Work in progress
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant={v.status === "open" ? "outline" : "default"}
                        disabled={pending}
                        onClick={() => open({ kind: "resolve" })}
                      >
                        <CheckIcon />
                        Resolved
                      </Button>
                    </span>
                  )}
                </div>
                {v.status === "open" && (
                  <p className="text-xs text-muted-foreground">
                    Other reviewers can add their notes to this round until the content writer clicks Work in progress.
                  </p>
                )}
                <ul className="space-y-2">
                  {v.notes.map((n) => (
                    <li key={n.id} className="rounded-md bg-muted/40 p-2.5 text-sm">
                      <p className="mb-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <span className="font-medium text-foreground">{n.author_name}</span>
                        {n.on_behalf && <span>(added for a reviewer)</span>}
                        <span>{when(n.created_at)}</span>
                        {n.updated_at !== n.created_at && <span>· edited</span>}
                        {v.status === "open" && place === "reviewer" && n.author_id === viewer.userId && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="ml-auto h-6 px-2"
                            onClick={() => open({ kind: "edit", noteId: n.id, body: n.body }, n.body)}
                          >
                            <PencilIcon />
                            Edit
                          </Button>
                        )}
                      </p>
                      <p className="whitespace-pre-line break-words">{n.body}</p>
                    </li>
                  ))}
                </ul>
                {v.status === "open" && isReviewer && !v.notes.some((n) => n.author_id === viewer.userId) && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => open({ kind: "revise", onBehalf: false })}
                    disabled={pending}
                  >
                    <MessageSquarePlusIcon />
                    Add your notes to this round
                  </Button>
                )}
                {v.resolved_note && (
                  <p className="text-sm">
                    <span className="font-medium">Writer&apos;s note:</span> {v.resolved_note}
                  </p>
                )}
              </li>
            ))}
          </ol>
        )}
      </CardContent>

      <Dialog open={!!dialog} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {dialog?.kind === "revise"
                ? dialog.onBehalf
                  ? "Add revisions for a reviewer"
                  : "Request revisions"
                : dialog?.kind === "approve"
                  ? stage === "final"
                    ? "Approve the final output"
                    : "Approve the draft"
                  : dialog?.kind === "resolve"
                    ? "Revisions resolved"
                    : dialog?.kind === "lead"
                      ? "Approve on behalf of the Main approver"
                      : "Edit your revisions"}
            </DialogTitle>
            <DialogDescription>
              {dialog?.kind === "revise"
                ? "Write all your changes for this round: bullets, or a short note such as “please see comments on the file”. The content writer gets an email."
                : dialog?.kind === "approve"
                  ? viewer.kind === "main"
                    ? "As the Main approver, your approval moves the content to the next step."
                    : "Your approval shows on the request. The Main approver's approval moves it to the next step."
                  : dialog?.kind === "resolve"
                    ? "The next version goes back to the reviewers, who get an email. Add a note for them if it helps."
                    : dialog?.kind === "lead"
                      ? "The content moves to the next step and the reviewers get an email with your reason."
                      : "You can edit it until the content writer starts on it."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="review-text">
              {dialog?.kind === "lead"
                ? "Reason"
                : dialog?.kind === "approve" || dialog?.kind === "resolve"
                  ? "Note (optional)"
                  : "Revisions"}
            </Label>
            <Textarea
              id="review-text"
              rows={dialog?.kind === "revise" || dialog?.kind === "edit" ? 6 : 3}
              maxLength={dialog?.kind === "revise" || dialog?.kind === "edit" ? 5000 : 2000}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setDialog(null)}>
              Cancel
            </Button>
            <Button
              disabled={
                pending ||
                ((dialog?.kind === "revise" || dialog?.kind === "edit" || dialog?.kind === "lead") && !text.trim())
              }
              variant={dialog?.kind === "lead" ? "destructive" : "default"}
              onClick={() => {
                if (!dialog) return;
                if (dialog.kind === "revise")
                  run(() => requestContentRevision(req.id, text, dialog.onBehalf), "Revisions sent");
                else if (dialog.kind === "approve") run(() => approveContent(req.id, text), "Approved");
                else if (dialog.kind === "resolve")
                  run(() => resolveContentRevision(req.id, text), "Sent back for review");
                else if (dialog.kind === "lead") run(() => leadApproveContent(req.id, text), "Approved");
                else run(() => updateContentRevisionNote(dialog.noteId, text), "Saved");
              }}
            >
              {dialog?.kind === "revise"
                ? "Send revisions"
                : dialog?.kind === "approve"
                  ? "Approve"
                  : dialog?.kind === "resolve"
                    ? "Send for review"
                    : dialog?.kind === "lead"
                      ? "Approve"
                      : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
