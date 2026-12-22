"use client";

import { CalendarClockIcon, CalendarIcon, XCircleIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { proposeDates } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatDate, todayInManila } from "@/lib/dates";

// Proposed dates (owner, Dec 14): one flow for a declined RUSH request and
// for dates that aren't feasible. Super Admins / Lead Designers propose new
// deadlines; the requester accepts them or cancels; work can't start before.
export function ProposeDatesButton({
  requestId,
  label = "Propose new dates",
  current,
  size = "sm",
  variant = "outline",
}: {
  requestId: string;
  label?: string;
  current: { first: string | null; final: string };
  size?: "sm" | "lg" | "default";
  variant?: "outline" | "default";
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [first, setFirst] = useState(current.first ?? "");
  const [final, setFinal] = useState(current.final);
  const [note, setNote] = useState("");
  const [pending, startTransition] = useTransition();
  const today = todayInManila();
  const problem =
    !first || !final
      ? "Please choose both dates."
      : first < today || final < today
        ? "The dates can't be in the past."
        : first > final
          ? "The First Draft Deadline must be on or before the Final Delivery Deadline."
          : null;
  function save() {
    startTransition(async () => {
      const result = await proposeDates(requestId, first, final, note);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("New dates sent to the requester");
      setOpen(false);
      router.refresh();
    });
  }
  return (
    <>
      <Button
        size={size}
        variant={variant}
        onClick={() => {
          setFirst(current.first && current.first >= today ? current.first : "");
          setFinal(current.final >= today ? current.final : "");
          setNote("");
          setOpen(true);
        }}
      >
        <CalendarClockIcon />
        {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Propose new dates</DialogTitle>
            <DialogDescription>
              The requester gets an email to accept the new dates or cancel the request, and a reminder every working
              day until they answer. Work can&apos;t start until they accept.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor={`propose-first-${requestId}`}>
                First Draft Deadline <span className="text-destructive">*</span>
              </Label>
              <Input
                id={`propose-first-${requestId}`}
                type="date"
                min={today}
                value={first}
                onChange={(e) => setFirst(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor={`propose-final-${requestId}`}>
                Final Delivery Deadline <span className="text-destructive">*</span>
              </Label>
              <Input
                id={`propose-final-${requestId}`}
                type="date"
                min={first || today}
                value={final}
                onChange={(e) => setFinal(e.target.value)}
              />
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            Requested: {current.first ? `${formatDate(current.first)} (first draft) · ` : ""}
            {formatDate(current.final)} (final)
          </p>
          <div className="space-y-2">
            <Label htmlFor={`propose-note-${requestId}`}>Note for the requester (optional)</Label>
            <Textarea
              id={`propose-note-${requestId}`}
              rows={3}
              maxLength={1000}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. The team is fully booked until next week."
            />
          </div>
          {problem && (first || final) && <p className="text-sm text-destructive">{problem}</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button disabled={!!problem || pending} onClick={save}>
              Send to requester
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

// On the staff request page: proposed dates waiting for the requester, or a
// declined RUSH request that still needs dates.
export function DatesPanel({
  requestId,
  proposed,
  declined,
  current,
  canPropose,
}: {
  requestId: string;
  proposed: { first: string | null; final: string; note: string | null; by: string | null; at: string } | null;
  declined: { reason: string | null; by: string | null } | null;
  current: { first: string | null; final: string };
  canPropose: boolean;
}) {
  if (proposed) {
    return (
      <div
        role="region"
        aria-label="Proposed dates"
        className="flex basis-full flex-wrap items-center justify-between gap-4 rounded-xl border-2 border-sky-300 bg-sky-50 p-4 dark:border-sky-800 dark:bg-sky-950/40"
      >
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-sky-600 text-white">
            <CalendarIcon className="size-5" aria-hidden />
          </span>
          <div className="text-sm">
            <p className="text-base font-semibold">Waiting for the requester to accept the new dates</p>
            <p>
              {proposed.first ? `${formatDate(proposed.first)} (first draft) · ` : ""}
              {formatDate(proposed.final)} (final)
              <span className="text-muted-foreground">
                {" "}
                · proposed {proposed.by ? `by ${proposed.by} ` : ""}on {formatDate(proposed.at)}
              </span>
            </p>
            {proposed.note && <p className="text-muted-foreground">Note: {proposed.note}</p>}
            <p className="text-muted-foreground">
              Work can&apos;t start until they accept. They get a reminder every working day at 8AM.
            </p>
          </div>
        </div>
        {canPropose && <ProposeDatesButton requestId={requestId} current={current} label="Change the proposed dates" />}
      </div>
    );
  }
  if (declined) {
    return (
      <div
        role="region"
        aria-label="RUSH declined"
        className="flex basis-full flex-wrap items-center justify-between gap-4 rounded-xl border-2 border-red-200 bg-red-50 p-4 dark:border-red-900 dark:bg-red-950/40"
      >
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-red-600 text-white">
            <XCircleIcon className="size-5" aria-hidden />
          </span>
          <div className="text-sm">
            <p className="text-base font-semibold">
              RUSH declined{declined.by ? ` by ${declined.by}` : ""}: new dates needed
            </p>
            {declined.reason && <p>Reason: {declined.reason}</p>}
            <p className="text-muted-foreground">
              {canPropose
                ? "Propose new dates; the requester accepts them or cancels."
                : "A Lead Designer proposes new dates; the requester accepts them or cancels."}
            </p>
          </div>
        </div>
        {canPropose && <ProposeDatesButton requestId={requestId} current={current} size="lg" variant="default" />}
      </div>
    );
  }
  return null;
}
