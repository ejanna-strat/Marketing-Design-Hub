"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { useLeaveGuard } from "@/components/form/UnsavedChangesGuard";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { type ContentItem, HIDDEN_NOTE } from "@/lib/content";
import type { ContentLists } from "@/lib/content-data";
import { type ItemInput, saveItem } from "./actions";

const select = "h-9 w-full min-w-0 rounded-md border bg-transparent px-3 text-sm";

// Add or edit a library item (Marketing). Pick-lists allow typing a new value
// (owner, Dec 28) through suggestions.
export function ItemDialog({
  item,
  stage,
  lists,
  onClose,
}: {
  item: ContentItem | null;
  stage: "completed" | "in_progress";
  lists: ContentLists;
  onClose: () => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const start = (): ItemInput => ({
    id: item?.id,
    title: item?.title ?? "",
    stage: item?.stage ?? stage,
    services: item?.services ?? [],
    asset_type: item?.asset_type ?? "",
    industry: item?.industry ?? "",
    published_on: item?.published_on ?? "",
    published_year: item?.published_on ? "" : (item?.published_year?.toString() ?? ""),
    page_link: item?.page_link ?? "",
    youtube_link: item?.youtube_link ?? "",
    final_link: item?.final_link ?? "",
    editable_link: item?.editable_link ?? "",
    campaign: item?.campaign ?? "",
    client: item?.client ?? "",
    partner: item?.partner ?? "",
    format: item?.format ?? "",
    award_name: item?.award_name ?? "",
    event_name: item?.event_name ?? "",
    notes: item?.notes ?? "",
    publicly_available: item?.publicly_available ?? false,
    hidden: item?.hidden ?? false,
    writer: item?.writer ?? "",
    approvers: item?.approvers ?? "",
  });
  const [initial] = useState(() => JSON.stringify(start()));
  const [v, setV] = useState<ItemInput>(start);
  const dirty = JSON.stringify(v) !== initial;
  const set = <K extends keyof ItemInput>(k: K, value: ItemInput[K]) => setV((x) => ({ ...x, [k]: value }));
  const { tryClose, guard } = useLeaveGuard({ dirty, onClose, onSave: () => formRef.current?.requestSubmit() });

  // Asset type / industry answers no longer in the list stay selectable.
  const withCurrent = (list: string[], cur: string) => (cur && !list.includes(cur) ? [...list, cur] : list);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const result = await saveItem(v);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Saved");
      onClose();
      if (!item && result.id) router.push(`/content/items/${result.id}`);
    });
  }

  const suggest = (id: string, label: string, key: keyof ItemInput, options: string[], hint: string) => (
    <div className="min-w-0 space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        list={`${id}-list`}
        value={v[key] as string}
        maxLength={200}
        onChange={(e) => set(key, e.target.value as never)}
        placeholder={hint}
      />
      <datalist id={`${id}-list`}>
        {options.map((o) => (
          <option key={o} value={o} />
        ))}
      </datalist>
    </div>
  );
  const text = (id: string, label: string, key: keyof ItemInput, hint = "https://…") => (
    <div className="min-w-0 space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} value={v[key] as string} onChange={(e) => set(key, e.target.value as never)} placeholder={hint} />
    </div>
  );

  return (
    <Dialog open onOpenChange={(o) => !o && tryClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{item ? "Edit content" : "Add content"}</DialogTitle>
          <DialogDescription>Only the title is required. Add what you know; you can edit it later.</DialogDescription>
        </DialogHeader>
        <form ref={formRef} onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="item-title">Title</Label>
            <Input
              id="item-title"
              value={v.title}
              maxLength={300}
              onChange={(e) => set("title", e.target.value)}
              autoFocus
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="item-stage">Where it belongs</Label>
              <select
                id="item-stage"
                className={select}
                value={v.stage}
                onChange={(e) => set("stage", e.target.value as ItemInput["stage"])}
              >
                <option value="completed">Library (completed)</option>
                <option value="in_progress">In progress</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="item-asset">Asset type</Label>
              <select
                id="item-asset"
                className={select}
                value={v.asset_type}
                onChange={(e) => set("asset_type", e.target.value)}
              >
                <option value="">Choose…</option>
                {withCurrent(lists.assetTypes, v.asset_type).map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
            </div>
          </div>
          <fieldset className="space-y-1.5">
            <legend className="text-sm font-medium">Service</legend>
            <div className="flex flex-wrap gap-x-4 gap-y-2">
              {[...lists.services, ...v.services.filter((s) => !lists.services.includes(s))].map((o) => (
                <label key={o} className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={v.services.includes(o)}
                    onCheckedChange={(c) =>
                      set("services", c === true ? [...v.services, o] : v.services.filter((x) => x !== o))
                    }
                  />
                  {o}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="item-industry">Industry</Label>
              <select
                id="item-industry"
                className={select}
                value={v.industry}
                onChange={(e) => set("industry", e.target.value)}
              >
                <option value="">Choose…</option>
                {withCurrent(lists.industries, v.industry).map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="item-date">Date published</Label>
              <Input
                id="item-date"
                type="date"
                value={v.published_on}
                onChange={(e) => set("published_on", e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="item-year">Or year only</Label>
              <Input
                id="item-year"
                inputMode="numeric"
                maxLength={4}
                disabled={!!v.published_on}
                value={v.published_on ? v.published_on.slice(0, 4) : v.published_year}
                onChange={(e) => set("published_year", e.target.value.replace(/\D/g, ""))}
                placeholder="Year"
              />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {text("item-page", "Website link", "page_link")}
            {text("item-youtube", "YouTube link", "youtube_link")}
            {text("item-final", "Final material", "final_link")}
            {text("item-editable", "Editable file", "editable_link")}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {suggest("item-campaign", "Campaign", "campaign", lists.campaigns, "The campaign")}
            {suggest("item-client", "Client", "client", lists.clients, "The client")}
            {suggest("item-partner", "Partner", "partner", lists.partners, "The partner")}
            {suggest("item-format", "Format", "format", lists.formats, "e.g. video style")}
            {suggest("item-event", "Event name (optional)", "event_name", lists.events, "The event")}
            {suggest("item-award", "Award name (optional)", "award_name", lists.awards, "The award")}
            {text("item-writer", "Writer", "writer", "Name of the writer")}
            {text("item-approvers", "Approver(s)", "approvers", "Names of the approvers")}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="item-notes">Notes</Label>
            <Textarea
              id="item-notes"
              rows={3}
              maxLength={2000}
              value={v.notes}
              onChange={(e) => set("notes", e.target.value)}
            />
          </div>
          <div className="space-y-2 rounded-lg border p-3">
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={v.publicly_available} onCheckedChange={(c) => set("publicly_available", c === true)} />
              Publicly available (released publicly, e.g. on the website or YouTube)
            </label>
            <label className="flex items-start gap-2 text-sm">
              <Checkbox className="mt-0.5" checked={v.hidden} onCheckedChange={(c) => set("hidden", c === true)} />
              <span>
                Hidden
                <span className="block text-xs text-muted-foreground">
                  {HIDDEN_NOTE} Outside Marketing, only shown when Hub settings allow it.
                </span>
              </span>
            </label>
          </div>
          <DialogFooter className="sticky -bottom-4 gap-2 bg-background py-2">
            <Button type="button" variant="outline" onClick={tryClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending || !dirty || !v.title.trim()}>
              Save
            </Button>
          </DialogFooter>
        </form>
        {guard}
      </DialogContent>
    </Dialog>
  );
}
