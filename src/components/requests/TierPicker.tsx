"use client";

import { PencilIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { setRequestTier } from "@/app/admin/actions";
import { RushTag } from "@/components/requests/RushTag";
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
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { todayInManila } from "@/lib/dates";
import { isRush, type Tier, tierLabel } from "@/lib/tiers";

// What a request brings to the tier choice (Release 2, owner Dec 14).
export type TierContext = {
  tiers: Tier[];
  tier: number | null;
  isRush: boolean;
  firstDraftDue: string | null;
  dateNeeded: string;
  // Greyed-out holidays ahead: the RUSH check skips them (owner, Dec 21).
  offDays: string[];
};

// The tier choice the designers make on Accept & assign, Take, Accept, or
// later on the request page. Changing the tier re-checks the deadlines from
// today: a RUSH request whose deadlines now fit asks Keep RUSH / Remove
// RUSH; a request that now doesn't fit asks Tag as RUSH / Leave as is.
// Tagging RUSH here needs no approval (owner, Dec 14).
export function useTierChoice(ctx: TierContext) {
  const [tier, setTier] = useState<number | null>(ctx.tier);
  const [answer, setAnswer] = useState<"" | "rush" | "not_rush">("");
  const picked = ctx.tiers.find((t) => t.id === tier);
  const fits = !isRush(picked, ctx.firstDraftDue ?? "", ctx.dateNeeded, todayInManila(), new Set(ctx.offDays));
  // Only asked when the deadlines and the RUSH tag disagree.
  const question = !picked ? null : ctx.isRush && fits ? "remove" : !ctx.isRush && !fits ? "add" : null;
  const ready = !!picked && (question === null || answer !== "");
  // null = leave RUSH as it is.
  const rush = question === null ? null : answer === "rush";
  return {
    tier,
    setTier: (id: number) => {
      setTier(id);
      setAnswer("");
    },
    answer,
    setAnswer,
    question,
    ready,
    rush,
    reset: () => {
      setTier(ctx.tier);
      setAnswer("");
    },
  };
}

export function TierPicker({
  ctx,
  choice,
  id,
  askRush = true,
}: {
  ctx: TierContext;
  choice: ReturnType<typeof useTierChoice>;
  id: string;
  // false: the RUSH question is left to the caller (the request page's
  // editor has its own RUSH choice).
  askRush?: boolean;
}) {
  const picked = ctx.tiers.find((t) => t.id === choice.tier);
  return (
    <div className="space-y-3">
      <div className="space-y-2">
        <Label htmlFor={`${id}-tier`}>
          Tier <span className="text-destructive">*</span>
        </Label>
        <Select value={choice.tier ? String(choice.tier) : ""} onValueChange={(v) => choice.setTier(Number(v))}>
          <SelectTrigger id={`${id}-tier`} className="w-full">
            <SelectValue placeholder="Choose a tier" />
          </SelectTrigger>
          <SelectContent position="popper">
            {ctx.tiers.map((t) => (
              <SelectItem key={t.id} value={String(t.id)}>
                {tierLabel(t)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {picked && (
          <p className="text-xs text-muted-foreground">
            {picked.first_draft_days} working days to the 1st draft, {picked.final_days} to the final ·{" "}
            {picked.revision_rounds} revision rounds (last review round V{picked.revision_rounds + 1}) ·{" "}
            {picked.wip_points} WIP {picked.wip_points === 1 ? "point" : "points"}
            {ctx.tier === null ? "" : ctx.tier === picked.id ? " · current tier" : ` · was Tier ${ctx.tier}`}
          </p>
        )}
      </div>
      {askRush && choice.question && (
        <div className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3 dark:border-amber-800 dark:bg-amber-950/40">
          <p className="text-sm font-medium">
            {choice.question === "remove"
              ? "This request is tagged RUSH, but its deadlines fit this tier's turnaround."
              : "This request's deadlines are sooner than this tier's turnaround."}
          </p>
          <RadioGroup
            value={choice.answer}
            onValueChange={(v) => choice.setAnswer(v as "rush" | "not_rush")}
            className="gap-2"
          >
            {(choice.question === "remove"
              ? [
                  ["rush", "Keep RUSH"],
                  ["not_rush", "Remove RUSH"],
                ]
              : [
                  ["rush", "Tag as RUSH"],
                  ["not_rush", "Leave as is"],
                ]
            ).map(([value, label]) => (
              <div key={value} className="flex items-center gap-2.5">
                <RadioGroupItem id={`${id}-${value}`} value={value} />
                <Label htmlFor={`${id}-${value}`} className="font-normal">
                  {label}
                </Label>
              </div>
            ))}
          </RadioGroup>
        </div>
      )}
    </div>
  );
}

// The tier and RUSH on the staff request page (owner, Dec 14), with a
// Change button for the request's designers and Lead Designers / Super
// Admins. RUSH can be tagged or removed here at any time, also on past
// (Completed) requests (owner, Dec 15); the deadlines check is a hint only.
export function TierEditor({ requestId, ctx, canEdit }: { requestId: string; ctx: TierContext; canEdit: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const choice = useTierChoice(ctx);
  const [rush, setRush] = useState(ctx.isRush);
  const current = ctx.tiers.find((t) => t.id === ctx.tier);
  const picked = ctx.tiers.find((t) => t.id === choice.tier);
  const today = todayInManila();
  // The hint only makes sense while the Final Delivery Deadline is ahead.
  const upcoming = ctx.dateNeeded >= today;
  const tooSoon =
    upcoming && !!picked && isRush(picked, ctx.firstDraftDue ?? "", ctx.dateNeeded, today, new Set(ctx.offDays));
  const unchanged = choice.tier === ctx.tier && rush === ctx.isRush;
  function save() {
    startTransition(async () => {
      const result = await setRequestTier(requestId, choice.tier!, rush);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Saved");
      setOpen(false);
      router.refresh();
    });
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span>{current ? tierLabel(current) : "Not set"}</span>
      {ctx.isRush && <RushTag />}
      {canEdit && (
        <Button
          variant="outline"
          size="sm"
          className="h-7"
          onClick={() => {
            choice.reset();
            setRush(ctx.isRush);
            setOpen(true);
          }}
        >
          <PencilIcon />
          Change tier or RUSH
        </Button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Tier and RUSH</DialogTitle>
            <DialogDescription>
              The tier sets the turnaround, the last review round and the WIP points. Changes show in the activity log.
            </DialogDescription>
          </DialogHeader>
          <TierPicker ctx={ctx} choice={choice} id="tier-edit" askRush={false} />
          <div className="space-y-2">
            <Label>RUSH</Label>
            <RadioGroup
              value={rush ? "rush" : "not_rush"}
              onValueChange={(v) => setRush(v === "rush")}
              className="gap-2"
            >
              {(
                [
                  ["rush", "RUSH request"],
                  ["not_rush", "Not rush"],
                ] as const
              ).map(([value, label]) => (
                <div key={value} className="flex items-center gap-2.5">
                  <RadioGroupItem id={`tier-edit-${value}`} value={value} />
                  <Label htmlFor={`tier-edit-${value}`} className="font-normal">
                    {label}
                  </Label>
                </div>
              ))}
            </RadioGroup>
            {picked && upcoming && (
              <p className="text-xs text-muted-foreground">
                {tooSoon
                  ? "The deadlines are sooner than this tier's turnaround."
                  : "The deadlines fit this tier's turnaround."}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button disabled={!picked || unchanged || pending} onClick={save}>
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </span>
  );
}
