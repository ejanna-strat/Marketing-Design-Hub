"use client";

import { InfoIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type { Tier } from "@/lib/tiers";

const days = (n: number) => `${n} day${n === 1 ? "" : "s"}`;

// The ⓘ button beside the estimated tier: the deliverable tiers and their
// turnaround, for the requester's reference (owner, Dec 14). The team sets
// the final tier when it accepts the request.
export function TierGuide({ tiers }: { tiers: Tier[] }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button type="button" variant="ghost" size="icon" className="size-7" aria-label="About the tiers">
          <InfoIcon className="size-4 text-brand" />
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Deliverable tiers and turnaround</DialogTitle>
          <DialogDescription>
            The Marketing Brand Team assigns the final tier when your request is accepted. All timelines are in working
            days (Monday to Friday, not counting holidays).
          </DialogDescription>
        </DialogHeader>
        <div className="overflow-x-auto">
          <table className="zebra w-full text-sm">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="px-2 py-2 font-medium">Tier</th>
                <th className="px-2 py-2 font-medium">Typical deliverables</th>
                <th className="px-2 py-2 font-medium whitespace-nowrap">First draft</th>
                <th className="px-2 py-2 font-medium whitespace-nowrap">Revision rounds</th>
                <th className="px-2 py-2 font-medium whitespace-nowrap">Final delivery</th>
              </tr>
            </thead>
            <tbody>
              {tiers.map((t) => (
                <tr key={t.id} className="border-b align-top last:border-0">
                  <td className="px-2 py-2">
                    <span className="font-medium">Tier {t.id}:</span> {t.name}
                  </td>
                  <td className="px-2 py-2 text-muted-foreground">{t.deliverables}</td>
                  <td className="px-2 py-2 whitespace-nowrap">{days(t.first_draft_days)}</td>
                  <td className="px-2 py-2">{t.revision_rounds}</td>
                  <td className="px-2 py-2 whitespace-nowrap">{days(t.final_days)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </DialogContent>
    </Dialog>
  );
}
