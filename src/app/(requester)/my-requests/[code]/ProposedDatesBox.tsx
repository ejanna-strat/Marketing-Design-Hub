"use client";

import { CalendarIcon, CheckIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { datesContact } from "@/config/links";
import { formatDate } from "@/lib/dates";
import { acceptProposedDates } from "./actions";
import { CancelRequestButton } from "./CancelRequestButton";

// New dates proposed by the Marketing Design team (owner, Dec 14): the
// requester accepts them or cancels the request. Work starts once they accept.
export function ProposedDatesBox({
  requestId,
  hasDesigner,
  first,
  final,
  note,
  current,
}: {
  requestId: string;
  hasDesigner: boolean;
  first: string | null;
  final: string;
  note: string | null;
  current: { first: string | null; final: string };
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  function accept() {
    startTransition(async () => {
      const result = await acceptProposedDates(requestId);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("New dates accepted");
      router.refresh();
    });
  }
  return (
    <div className="space-y-3 rounded-xl border-2 border-sky-300 bg-sky-50 p-5 text-sm dark:border-sky-800 dark:bg-sky-950/40">
      <p className="flex items-center gap-2 text-base font-semibold">
        <CalendarIcon className="size-5" />
        New dates proposed for your request
      </p>
      <dl className="grid gap-3 sm:grid-cols-2">
        <div>
          <dt className="text-muted-foreground">New First Draft Deadline</dt>
          <dd className="font-medium">{formatDate(first)}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">New Final Delivery Deadline</dt>
          <dd className="font-medium">{formatDate(final)}</dd>
        </div>
      </dl>
      <p className="text-muted-foreground">
        Your dates: {current.first ? `${formatDate(current.first)} (first draft) · ` : ""}
        {formatDate(current.final)} (final)
      </p>
      {note && <p>Note from the team: {note}</p>}
      <p>
        Please accept the new dates or cancel the request. Work starts once you accept. For questions about the dates,
        please coordinate with <span className="font-semibold">{datesContact.name}</span> (
        <a className="font-medium text-brand underline" href={`mailto:${datesContact.email}`}>
          {datesContact.email}
        </a>
        ).
      </p>
      <div className="flex flex-wrap gap-2">
        <Button size="lg" disabled={pending} onClick={accept}>
          <CheckIcon />
          Accept new dates
        </Button>
        <CancelRequestButton
          requestId={requestId}
          hasDesigner={hasDesigner}
          defaultReason="I can't accept the proposed dates."
          size="lg"
        />
      </div>
    </div>
  );
}
