"use client";

import { CheckCircle2Icon, HammerIcon, MessageSquarePlusIcon, PencilIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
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
import { formatDateTime } from "@/lib/dates";
import {
  approveFinalOutput,
  editRevision,
  requestRevision,
  resolveRevision,
  startRevision,
} from "@/lib/requests/revision-actions";
import { LAST_ROUND_NOTE, reviewRoundLabel, reviewStage } from "@/lib/statuses";
import { cn } from "@/lib/utils";

// Release 3 (owner, Dec 14): the "Revision requests" box on the request page.
// One revision request = one round and can list many points. The requester
// edits it until a designer clicks Work in progress; Resolved sends the next
// version for review. The requester can also approve the final output here.

export type RevisionItem = {
  id: string;
  round: number;
  body: string;
  status: "open" | "in_progress" | "resolved";
  on_behalf: boolean;
  created_at: string;
  edited_at: string | null;
  started_at: string | null;
  resolved_at: string | null;
  resolved_note: string | null;
  creator: string | null;
  starter: string | null;
  resolver: string | null;
};

const STATE: Record<RevisionItem["status"], { label: string; className: string }> = {
  open: {
    label: "Waiting for the designer",
    className: "bg-amber-100 text-amber-900 dark:bg-amber-500/15 dark:text-amber-200",
  },
  in_progress: {
    label: "Designer working on it",
    className: "bg-blue-100 text-blue-900 dark:bg-blue-500/15 dark:text-blue-200",
  },
  resolved: {
    label: "Resolved",
    className: "bg-green-100 text-green-900 dark:bg-green-500/15 dark:text-green-200",
  },
};

const MAX = 5000;

export function RevisionsBox({
  requestId,
  code,
  status,
  reviewRound,
  lastRound,
  revisions,
  audience,
  canAct,
}: {
  requestId: string;
  code: string;
  status: string;
  reviewRound: number;
  lastRound: number;
  revisions: RevisionItem[];
  audience: "requester" | "team";
  // Team: the request's accepted designers and Super Admins / Lead Designers.
  // Requester: their own request.
  canAct: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [writing, setWriting] = useState(false);
  const [text, setText] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [resolving, setResolving] = useState<RevisionItem | null>(null);
  const [note, setNote] = useState("");
  const [approving, setApproving] = useState(false);
  const [thanked, setThanked] = useState(false);

  const stage = reviewStage(status);
  const totalRounds = lastRound - 1;
  const left = Math.max(0, lastRound - Math.max(1, reviewRound));
  const inReview = stage !== null;
  const canRequest = canAct && inReview && left > 0;

  function run(action: () => Promise<{ ok: true } | { ok: false; error: string }>, success: string, done: () => void) {
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(success);
      done();
      router.refresh();
    });
  }

  const roundsText =
    totalRounds <= 0
      ? "No revision rounds for this tier"
      : `${left} of ${totalRounds} revision round${totalRounds === 1 ? "" : "s"} left`;

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2">
        <div className="space-y-1.5">
          <CardTitle>Revision requests</CardTitle>
          <CardDescription>
            {audience === "requester"
              ? "Put all your changes for a round in one revision request. You can edit it until the designer starts."
              : "One revision request is one round. Click Work in progress when you start and Resolved when the next version is ready."}
          </CardDescription>
        </div>
        <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium whitespace-nowrap">{roundsText}</span>
      </CardHeader>
      <CardContent className="space-y-4">
        {inReview && audience === "requester" && canAct && (
          <div className="space-y-3 rounded-lg border border-brand/30 bg-brand/5 p-4">
            <p className="text-sm">
              <span className="font-medium">{reviewRoundLabel(stage)} is ready for your review.</span>{" "}
              {left > 0
                ? "Approve it as the final output, or request revisions."
                : "This is the last review round, so it can only be approved."}
            </p>
            {left === 0 && (
              <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-100">
                {LAST_ROUND_NOTE}{" "}
                <Link href="/requests/new" className="font-medium text-brand underline-offset-2 hover:underline">
                  File a new request
                </Link>
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={() => setApproving(true)} disabled={pending}>
                <CheckCircle2Icon />
                Approve final output
              </Button>
              {canRequest && !writing && (
                <Button size="sm" variant="outline" onClick={() => setWriting(true)} disabled={pending}>
                  <MessageSquarePlusIcon />
                  Request revisions
                </Button>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              No answer? We send a reminder after 2 working days and another 2 working days later. Two working days
              after that, the request is marked Completed.
            </p>
          </div>
        )}

        {audience === "team" && canRequest && !writing && (
          <Button size="sm" variant="outline" onClick={() => setWriting(true)} disabled={pending}>
            <MessageSquarePlusIcon />
            Add revisions for the requester
          </Button>
        )}

        {writing && (
          <div className="space-y-2">
            <Label htmlFor={`revision-new-${requestId}`}>
              Revisions on {reviewRoundLabel(stage ?? 1)}
              {audience === "team" && " (on the requester's behalf)"}
            </Label>
            <Textarea
              id={`revision-new-${requestId}`}
              rows={6}
              maxLength={MAX}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={"List every change for this round, e.g.\n1. Make the logo bigger\n2. Use the darker blue"}
            />
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                disabled={pending || !text.trim()}
                onClick={() =>
                  run(
                    () => requestRevision(requestId, text),
                    "Revisions sent to the designer",
                    () => {
                      setWriting(false);
                      setText("");
                    },
                  )
                }
              >
                Send revisions
              </Button>
              <Button size="sm" variant="outline" disabled={pending} onClick={() => setWriting(false)}>
                Cancel
              </Button>
            </div>
          </div>
        )}

        {revisions.length === 0 ? (
          !writing && (
            <p className="text-sm text-muted-foreground">
              {inReview || reviewRound > 0
                ? "No revisions requested yet."
                : "Revisions can be requested once the 1st draft is ready for review."}
            </p>
          )
        ) : (
          <ol className="space-y-3">
            {revisions.map((v) => (
              <li key={v.id} className="space-y-2 rounded-lg border p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium">Revisions on {reviewRoundLabel(v.round)}</p>
                  <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", STATE[v.status].className)}>
                    {STATE[v.status].label}
                  </span>
                </div>

                {editing === v.id ? (
                  <div className="space-y-2">
                    <Textarea
                      rows={6}
                      maxLength={MAX}
                      value={editText}
                      onChange={(e) => setEditText(e.target.value)}
                      aria-label="Edit revisions"
                    />
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        disabled={pending || !editText.trim()}
                        onClick={() =>
                          run(
                            () => editRevision(v.id, editText, code),
                            "Revisions updated",
                            () => setEditing(null),
                          )
                        }
                      >
                        Save
                      </Button>
                      <Button size="sm" variant="outline" disabled={pending} onClick={() => setEditing(null)}>
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : (
                  <p className="break-words whitespace-pre-wrap">{v.body}</p>
                )}

                <p className="text-xs text-muted-foreground">
                  {v.creator ?? "Someone"}
                  {v.on_behalf && " (on the requester's behalf)"} · {formatDateTime(v.created_at)}
                  {v.edited_at && " · edited"}
                  {v.started_at && v.status !== "open" && v.starter && ` · started by ${v.starter}`}
                </p>

                {v.status === "resolved" && (
                  <div className="rounded-md bg-muted/60 px-3 py-2 text-xs">
                    <span className="font-medium">Resolved</span>
                    {v.resolver && ` by ${v.resolver}`}
                    {v.resolved_at && ` · ${formatDateTime(v.resolved_at)}`}
                    {v.resolved_note && <p className="mt-1 whitespace-pre-wrap text-foreground">{v.resolved_note}</p>}
                  </div>
                )}

                {audience === "requester" && canAct && v.status === "open" && editing !== v.id && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={pending}
                    onClick={() => {
                      setEditing(v.id);
                      setEditText(v.body);
                    }}
                  >
                    <PencilIcon />
                    Edit
                  </Button>
                )}

                {audience === "team" && canAct && v.status !== "resolved" && (
                  <div className="flex flex-wrap gap-2">
                    {v.status === "open" && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={pending}
                        onClick={() =>
                          run(
                            () => startRevision(v.id, code),
                            "Marked as work in progress",
                            () => {},
                          )
                        }
                      >
                        <HammerIcon />
                        Work in progress
                      </Button>
                    )}
                    <Button
                      size="sm"
                      disabled={pending || status !== "for_revision"}
                      onClick={() => {
                        setNote("");
                        setResolving(v);
                      }}
                    >
                      <CheckCircle2Icon />
                      Resolved
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ol>
        )}
      </CardContent>

      <Dialog open={!!resolving} onOpenChange={(o) => !o && setResolving(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Revisions resolved</DialogTitle>
            <DialogDescription>
              The request moves to {reviewRoundLabel((resolving?.round ?? reviewRound) + 1)} for review and the
              requester gets an email. Make sure the Link to Output has the new version.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor={`resolve-note-${requestId}`}>Note for the requester (optional)</Label>
            <Textarea
              id={`resolve-note-${requestId}`}
              rows={3}
              maxLength={2000}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Logo enlarged; kept the blue as it's the brand colour."
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setResolving(null)}>
              Cancel
            </Button>
            <Button
              disabled={pending}
              onClick={() =>
                resolving &&
                run(
                  () => resolveRevision(resolving.id, note, requestId),
                  "Sent for review",
                  () => setResolving(null),
                )
              }
            >
              Mark resolved
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={approving} onOpenChange={setApproving}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Approve the final output?</DialogTitle>
            <DialogDescription>
              Your request will be marked Completed and no more revisions can be requested. You&apos;ll get an email
              with the final output and a link to share feedback.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setApproving(false)}>
              Not yet
            </Button>
            <Button
              disabled={pending}
              onClick={() =>
                run(
                  () => approveFinalOutput(requestId),
                  "Final output approved",
                  () => {
                    setApproving(false);
                    setThanked(true);
                  },
                )
              }
            >
              Approve
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* After approving, a link to the feedback form (Lead Designer, Dec 22). */}
      <Dialog open={thanked} onOpenChange={setThanked}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Thank you! Your request is Completed.</DialogTitle>
            <DialogDescription>
              Could you spare a few minutes to tell us how we did? Your feedback helps the Marketing Brand Team improve
              the process and the outputs we deliver.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setThanked(false)}>
              Maybe later
            </Button>
            <Button asChild>
              <Link href={`/feedback/${code}`}>Share feedback</Link>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
