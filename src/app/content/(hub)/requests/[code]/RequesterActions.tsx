"use client";

import { format, parseISO } from "date-fns";
import { PencilIcon, XIcon } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { acceptProposedContentDue, cancelMyContentRequest } from "@/app/content/actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import type { ContentRequest } from "@/lib/content";

const day = (v: string) => format(parseISO(v), "MMM d, yyyy");

// The requester's side of a new request (owner, Dec 29): accept a proposed
// deadline or cancel, edit while it's new, and the Returned / Canceled notes.
export function RequesterActions({ req }: { req: ContentRequest }) {
  const [pending, startTransition] = useTransition();
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState("");
  const run = (
    action: () => Promise<{ ok: true } | { ok: false; error: string }>,
    success: string,
    done?: () => void,
  ) =>
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(success);
      done?.();
    });

  if (req.status === "returned")
    return (
      <p className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
        <strong>Your request was returned.</strong> {req.return_reason} You can{" "}
        <Link href="/content/requests/new" className="font-medium underline">
          file a new request
        </Link>
        .
      </p>
    );
  if (req.status === "cancelled")
    return (
      <p className="rounded-xl border bg-muted/50 p-4 text-sm">
        <strong>Canceled.</strong> {req.cancel_reason}
      </p>
    );
  if (req.status !== "new_request") return null;
  return (
    <div className="space-y-3">
      {req.proposed_due && (
        <div className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100">
          <p>
            <strong>The content writer proposed a new deadline: {day(req.proposed_due)}</strong> (you asked for{" "}
            {day(req.needed_by)}).{req.proposed_note ? ` ${req.proposed_note}` : ""}
          </p>
          <p>Accept it to go ahead, or cancel the request if it&apos;s too late.</p>
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={pending}
              onClick={() => run(() => acceptProposedContentDue(req.id), "New deadline accepted")}
            >
              Accept new deadline
            </Button>
            <Button variant="outline" disabled={pending} onClick={() => setCancelling(true)}>
              Cancel request
            </Button>
          </div>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline">
          <Link href={`/content/requests/${req.request_code}/edit`}>
            <PencilIcon />
            Edit request
          </Link>
        </Button>
        {!req.proposed_due && (
          <Button variant="ghost" className="text-destructive" onClick={() => setCancelling(true)}>
            <XIcon />
            Cancel request
          </Button>
        )}
        <p className="self-center text-xs text-muted-foreground">
          You can edit it until the content writer accepts it.
        </p>
      </div>
      <Dialog open={cancelling} onOpenChange={setCancelling}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Cancel this request?</DialogTitle>
            <DialogDescription>Please tell the content writer why.</DialogDescription>
          </DialogHeader>
          <Textarea
            rows={3}
            maxLength={2000}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Reason"
          />
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setCancelling(false)}>
              Keep it
            </Button>
            <Button
              variant="destructive"
              disabled={pending || !reason.trim()}
              onClick={() =>
                run(
                  () => cancelMyContentRequest(req.id, reason),
                  "Canceled",
                  () => setCancelling(false),
                )
              }
            >
              Cancel request
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
