"use client";

import { format, parseISO } from "date-fns";
import { CalendarClockIcon, PencilIcon, UndoIcon, XIcon } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { acceptProposedContentDue, cancelMyContentRequest } from "@/app/content/actions";
import { ActionBanner } from "@/components/request-page";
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
type Result = { ok: true } | { ok: false; error: string };

function useRun() {
  const [pending, startTransition] = useTransition();
  const run = (action: () => Promise<Result>, success: string, done?: () => void) =>
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(success);
      done?.();
    });
  return { pending, run };
}

function CancelDialog({
  req,
  open,
  onOpenChange,
}: {
  req: ContentRequest;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const { pending, run } = useRun();
  const [reason, setReason] = useState("");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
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
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Keep it
          </Button>
          <Button
            variant="destructive"
            disabled={pending || !reason.trim()}
            onClick={() =>
              run(
                () => cancelMyContentRequest(req.id, reason),
                "Canceled",
                () => onOpenChange(false),
              )
            }
          >
            Cancel request
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// Header buttons, like Creative Hub's requester page (owner, Dec 29): Cancel
// and Edit while it's a New request.
export function RequesterButtons({ req }: { req: ContentRequest }) {
  const [cancelling, setCancelling] = useState(false);
  if (req.status !== "new_request") return null;
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" onClick={() => setCancelling(true)}>
        <XIcon />
        Cancel request
      </Button>
      <Button asChild>
        <Link href={`/content/requests/${req.request_code}/edit`}>
          <PencilIcon />
          Edit request
        </Link>
      </Button>
      <CancelDialog req={req} open={cancelling} onOpenChange={setCancelling} />
    </div>
  );
}

// Notes under the header: a proposed Date Needed to accept, or Returned / Canceled.
export function RequesterNotices({ req }: { req: ContentRequest }) {
  const { pending, run } = useRun();
  const [cancelling, setCancelling] = useState(false);
  if (req.status === "returned")
    return (
      <div className="space-y-3 rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-950 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
        <p className="flex items-center gap-2 text-base font-semibold">
          <UndoIcon className="size-5" />
          Your request was returned
        </p>
        <p>
          <span className="font-medium">Reason for Return:</span> {req.return_reason ?? "—"}
        </p>
        <Button asChild size="sm" variant="outline">
          <Link href="/content/requests/new">Submit a New Content Request</Link>
        </Button>
      </div>
    );
  if (req.status === "cancelled")
    return (
      <p className="rounded-xl border bg-muted/50 p-4 text-sm">
        <strong>Canceled.</strong> {req.cancel_reason}
      </p>
    );
  if (req.status === "confirmed" && !req.proposed_due) return null;
  if (req.status !== "new_request" && req.status !== "confirmed") return null;
  if (!req.proposed_due)
    return (
      <p className="text-sm text-muted-foreground">
        You can edit or cancel your request until the content writer accepts it.
      </p>
    );
  return (
    <>
      <ActionBanner
        tone="amber"
        icon={CalendarClockIcon}
        title={`The content writer proposed a new Date Needed: ${day(req.proposed_due)}`}
        hint={`You asked for ${day(req.needed_by)}.${req.proposed_note ? ` ${req.proposed_note}` : ""} Accept it to go ahead, or cancel the request if it's too late.`}
      >
        <Button
          size="lg"
          disabled={pending}
          onClick={() => run(() => acceptProposedContentDue(req.id), "New date accepted")}
        >
          Accept new date
        </Button>
        <Button size="lg" variant="outline" disabled={pending} onClick={() => setCancelling(true)}>
          Cancel request
        </Button>
      </ActionBanner>
      <CancelDialog req={req} open={cancelling} onOpenChange={setCancelling} />
    </>
  );
}
