"use client";

import { CheckIcon, XIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { decideRush } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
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

// Approve / Decline for Marketing Leads (owner, Dec 14), on the Rush
// Approvals page and the request page. Declining asks for a reason, which the
// requester sees.
export function RushDecisionButtons({ requestId, size = "default" }: { requestId: string; size?: "default" | "lg" }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState("");
  function decide(approve: boolean) {
    startTransition(async () => {
      const result = await decideRush(requestId, approve, approve ? "" : reason);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(approve ? "RUSH request approved" : "RUSH request declined");
      setDeclining(false);
      setReason("");
      router.refresh();
    });
  }
  return (
    <div className="flex flex-wrap gap-2">
      <Button size={size} disabled={pending} onClick={() => decide(true)}>
        <CheckIcon />
        Approve RUSH
      </Button>
      <Button size={size} variant="outline" disabled={pending} onClick={() => setDeclining(true)}>
        <XIcon />
        Decline
      </Button>
      <Dialog open={declining} onOpenChange={setDeclining}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Decline the RUSH request</DialogTitle>
            <DialogDescription>
              The requester sees your reason and gets an email. The request continues as a regular request, and a Lead
              Designer proposes new dates.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor={`rush-reason-${requestId}`}>
              Reason <span className="text-destructive">*</span>
            </Label>
            <Textarea
              id={`rush-reason-${requestId}`}
              rows={4}
              maxLength={1000}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. The team is fully booked this week; this can follow the usual turnaround."
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeclining(false)}>
              Go back
            </Button>
            <Button variant="destructive" disabled={!reason.trim() || pending} onClick={() => decide(false)}>
              Decline RUSH
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
