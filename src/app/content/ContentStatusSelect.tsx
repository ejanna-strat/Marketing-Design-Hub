"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { setContentStatus } from "@/app/content/actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  CONTENT_STATUS_LABELS,
  CONTENT_STATUS_ORDER,
  CONTENT_STATUS_STYLES,
  type ContentRequest,
  linkNeed,
  PICKABLE_CONTENT_STATUSES,
  pickBlock,
} from "@/lib/content";
import { cn } from "@/lib/utils";

// The Content Hub's status dropdown (owner, Dec 29): on the request page's
// Pipeline card and in the Content Pipeline table. Rectangular, arrow inside
// the colour. Statuses that need a link, or come later in the flow, stay
// greyed out with the reason; the review buttons set the rest (owner, Dec 29).
// Canceled asks for a reason.
export function ContentStatusSelect({
  req,
  className,
}: {
  req: Pick<ContentRequest, "id" | "status" | "editable_links" | "final_links" | "proposed_due">;
  className?: string;
}) {
  const [pending, startTransition] = useTransition();
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState("");
  const closed = ["cancelled", "returned"].includes(req.status);
  // The flow's order, whatever the current status (owner, Dec 29); the
  // current one stays in its place, highlighted and ticked.
  const options = CONTENT_STATUS_ORDER.filter((st) => st === req.status || PICKABLE_CONTENT_STATUSES.includes(st));
  const change = (status: string, why = "") =>
    startTransition(async () => {
      const result = await setContentStatus(req.id, status, why);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(status === "cancelled" ? "Canceled" : "Status changed");
      setCancelling(false);
    });
  return (
    // Clicks here shouldn't open the table row.
    <div onClick={(e) => e.stopPropagation()} className="w-fit">
      <Select
        value={req.status}
        disabled={pending || req.status === "new_request" || closed}
        onValueChange={(value) => {
          if (value === "cancelled") {
            setReason("");
            setCancelling(true);
            return;
          }
          change(value);
        }}
      >
        <SelectTrigger
          aria-label="Status"
          size="sm"
          title={req.status === "new_request" ? "Accept or return it on the request page first" : undefined}
          className={cn(
            "w-fit max-w-56 gap-2 rounded-md border-0 text-xs font-medium shadow-none [&_svg]:!text-current",
            CONTENT_STATUS_STYLES[req.status],
            className,
          )}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent position="popper">
          {options.map((st) => {
            const need =
              st === req.status
                ? null
                : (pickBlock(req.status, st) ?? linkNeed(st, req.editable_links.length, req.final_links.length));
            return (
              <SelectItem
                key={st}
                value={st}
                disabled={st !== req.status && (st === "new_request" || st === "returned" || !!need)}
                className="data-[state=checked]:bg-brand-soft"
              >
                {CONTENT_STATUS_LABELS[st] ?? st}
                {need && <span className="text-xs text-muted-foreground">· {need}</span>}
              </SelectItem>
            );
          })}
        </SelectContent>
      </Select>
      <Dialog open={cancelling} onOpenChange={setCancelling}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Cancel this request?</DialogTitle>
            <DialogDescription>The requester sees the reason.</DialogDescription>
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
              onClick={() => change("cancelled", reason)}
            >
              Cancel request
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
