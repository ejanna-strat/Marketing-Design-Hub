"use client";

import { format, parseISO } from "date-fns";
import { CalendarClockIcon, CheckIcon, LibraryIcon, PaletteIcon, Undo2Icon, XCircleIcon } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import {
  acceptContentRequest,
  type PipelineInput,
  proposeContentDue,
  returnContentRequest,
  saveContentPipeline,
  setContentStatus,
  setContentTemplate,
  unlinkContentDesign,
} from "@/app/content/actions";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  CONTENT_STATUS_LABELS,
  CONTENT_STATUS_STYLES,
  type ContentRequest,
  PICKABLE_CONTENT_STATUSES,
  TEMPLATE_STATUS_LABELS,
} from "@/lib/content";
import type { DesignInfo } from "@/app/content/request-view";
import { ActionBanner, Field } from "@/components/request-page";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/StatusBadge";
import { cn } from "@/lib/utils";

type Result = { ok: true } | { ok: false; error: string };
const day = (v: string | null) => (v ? format(parseISO(v), "MMM d, yyyy") : "—");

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

// The writer's turn on a new request (owner, Dec 29, like Creative Hub):
// Accept (set the due date), Propose new deadline (the requester accepts or
// cancels) or Return (with a reason).
export function ActionBar({ req, canHandle }: { req: ContentRequest; canHandle: boolean }) {
  const { pending, run } = useRun();
  const [dialog, setDialog] = useState<"accept" | "propose" | "return" | null>(null);
  const [date, setDate] = useState(req.needed_by);
  const [text, setText] = useState("");
  if (req.status === "returned")
    return (
      <ActionBanner
        tone="red"
        icon={Undo2Icon}
        title="Returned to the requester"
        hint={req.return_reason ?? undefined}
      />
    );
  if (req.status === "cancelled")
    return <ActionBanner tone="amber" icon={XCircleIcon} title="Canceled" hint={req.cancel_reason ?? undefined} />;
  if (req.status !== "new_request") return null;
  const open = (d: typeof dialog) => {
    setDate(d === "propose" ? "" : req.needed_by);
    setText("");
    setDialog(d);
  };
  return (
    <>
      <ActionBanner
        title={
          req.proposed_due ? "Waiting for the requester to accept the new deadline" : "New request waiting for review"
        }
        hint={
          req.proposed_due
            ? `Proposed ${day(req.proposed_due)}${req.proposed_note ? ` (${req.proposed_note})` : ""}. They can accept it or cancel the request.`
            : canHandle
              ? "Accept it and set the due date, propose a later deadline, or return it to the requester with a reason."
              : "The content writer accepts or returns new requests."
        }
      >
        {canHandle && (
          <>
            <Button size="lg" onClick={() => open("accept")}>
              <CheckIcon />
              Accept
            </Button>
            <Button size="lg" variant="outline" onClick={() => open("propose")}>
              <CalendarClockIcon />
              {req.proposed_due ? "Propose another deadline" : "Dates not feasible"}
            </Button>
            <Button size="lg" variant="outline" onClick={() => open("return")}>
              <Undo2Icon />
              Return
            </Button>
          </>
        )}
      </ActionBanner>
      <Dialog open={!!dialog} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {dialog === "accept"
                ? "Accept the request"
                : dialog === "propose"
                  ? "Propose a new deadline"
                  : "Return the request"}
            </DialogTitle>
            <DialogDescription>
              {dialog === "accept"
                ? `Set the due date, on or before the requester's date (${day(req.needed_by)}).`
                : dialog === "propose"
                  ? `A date later than the requester's (${day(req.needed_by)}). They accept it or cancel the request.`
                  : "The requester sees the reason and can file a new request."}
            </DialogDescription>
          </DialogHeader>
          {dialog !== "return" && (
            <div className="space-y-1.5">
              <Label htmlFor="flow-date">{dialog === "accept" ? "Due date" : "New deadline"}</Label>
              <Input
                id="flow-date"
                type="date"
                value={date}
                min={dialog === "propose" ? req.needed_by : undefined}
                max={dialog === "accept" ? req.needed_by : undefined}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
          )}
          {dialog !== "accept" && (
            <div className="space-y-1.5">
              <Label htmlFor="flow-text">{dialog === "return" ? "Reason" : "Note for the requester (optional)"}</Label>
              <Textarea
                id="flow-text"
                rows={3}
                maxLength={2000}
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setDialog(null)}>
              Cancel
            </Button>
            <Button
              disabled={pending || (dialog !== "return" && !date) || (dialog === "return" && !text.trim())}
              variant={dialog === "return" ? "destructive" : "default"}
              onClick={() =>
                run(
                  () =>
                    dialog === "accept"
                      ? acceptContentRequest(req.id, date)
                      : dialog === "propose"
                        ? proposeContentDue(req.id, date, text)
                        : returnContentRequest(req.id, text),
                  dialog === "accept" ? "Accepted" : dialog === "propose" ? "New deadline sent" : "Returned",
                  () => setDialog(null),
                )
              }
            >
              {dialog === "accept" ? "Accept" : dialog === "propose" ? "Send to the requester" : "Return"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

// Pipeline: status, dates, links and Published (owner, Dec 29), in Creative
// Hub's Pipeline grid (small labels over the values, three per row).
export function PipelineCard({ req }: { req: ContentRequest }) {
  const { pending, run } = useRun();
  const start = (): PipelineInput => ({
    due_date: req.due_date ?? "",
    editable_link: req.editable_link ?? "",
    final_link: req.final_link ?? "",
    published: req.published,
    website_link: req.website_link ?? "",
    youtube_link: req.youtube_link ?? "",
  });
  const [v, setV] = useState(start);
  const [initial, setInitial] = useState(() => JSON.stringify(start()));
  const dirty = JSON.stringify(v) !== initial;
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState("");
  const closed = ["cancelled", "returned"].includes(req.status);
  const statusOptions = [...new Set([req.status, ...PICKABLE_CONTENT_STATUSES])];
  const completed = req.status === "completed";
  return (
    <Card>
      <CardHeader>
        <CardTitle>Pipeline</CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
          <Field
            label="Status"
            value={
              // Rectangular, arrow inside the colour (owner, Dec 29).
              <Select
                value={req.status}
                disabled={pending || req.status === "new_request" || closed}
                onValueChange={(value) => {
                  if (value === "cancelled") {
                    setReason("");
                    setCancelling(true);
                    return;
                  }
                  run(() => setContentStatus(req.id, value), "Status changed");
                }}
              >
                <SelectTrigger
                  aria-label="Status"
                  size="sm"
                  className={cn(
                    "w-fit max-w-56 gap-2 rounded-md border-0 text-xs font-medium shadow-none [&_svg]:!text-current",
                    CONTENT_STATUS_STYLES[req.status],
                  )}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {statusOptions.map((st) => (
                    <SelectItem key={st} value={st} disabled={st === "new_request" || st === "returned"}>
                      {CONTENT_STATUS_LABELS[st] ?? st}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            }
          />
          <Field
            label="Due date"
            value={
              <Input
                type="date"
                className="h-8 max-w-44"
                value={v.due_date}
                disabled={closed}
                onChange={(e) => setV({ ...v, due_date: e.target.value })}
              />
            }
          />
          <Field label="Needed by (requester)" value={day(req.needed_by)} />
          <Field label="Date started" value={req.date_started ? day(req.date_started) : null} />
          <Field label="Date completed" value={req.date_completed ? day(req.date_completed) : null} />
          {/* The two links side by side (owner, Dec 29). */}
          <div className="grid gap-x-6 gap-y-5 sm:col-span-2 sm:grid-cols-2 lg:col-span-3">
            <Field
              label="Editable file link"
              value={
                <Input
                  className="h-8"
                  value={v.editable_link}
                  placeholder="https://…"
                  disabled={closed}
                  onChange={(e) => setV({ ...v, editable_link: e.target.value })}
                />
              }
            />
            <Field
              label="Final output link"
              value={
                <Input
                  className="h-8"
                  value={v.final_link}
                  placeholder="https://… (needed to complete)"
                  disabled={closed}
                  onChange={(e) => setV({ ...v, final_link: e.target.value })}
                />
              }
            />
          </div>
          {completed && (
            <Field
              label="Published"
              value={
                <label className="flex items-center gap-2">
                  <Checkbox checked={v.published} onCheckedChange={(c) => setV({ ...v, published: c === true })} />
                  Released publicly
                </label>
              }
            />
          )}
          {completed && v.published && (
            <Field
              label="Website link"
              value={
                <Input
                  className="h-8"
                  value={v.website_link}
                  placeholder="https://…"
                  onChange={(e) => setV({ ...v, website_link: e.target.value })}
                />
              }
            />
          )}
          {completed && v.published && (
            <Field
              label="YouTube link"
              value={
                <Input
                  className="h-8"
                  value={v.youtube_link}
                  placeholder="https://… (if on YouTube)"
                  onChange={(e) => setV({ ...v, youtube_link: e.target.value })}
                />
              }
            />
          )}
        </dl>
        {!closed && dirty && (
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setV(JSON.parse(initial))}>
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={pending}
              onClick={() =>
                run(
                  () => saveContentPipeline(req.id, v),
                  "Saved",
                  () => setInitial(JSON.stringify(v)),
                )
              }
            >
              Save changes
            </Button>
          </div>
        )}
      </CardContent>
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
              onClick={() =>
                run(
                  () => setContentStatus(req.id, "cancelled", reason),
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
    </Card>
  );
}

// Design: file a Creative Hub design request or use a template (owner, Dec 29,
// like the planner). Completing the content waits for the design.

export function DesignCard({ req, design }: { req: ContentRequest; design: DesignInfo | null }) {
  const { pending, run } = useRun();
  const [templating, setTemplating] = useState(!!req.design_template_link || !!req.template_status);
  const [link, setLink] = useState(req.design_template_link ?? "");
  const [status, setStatus] = useState(req.template_status ?? "not_started");
  const closed = ["cancelled", "returned", "completed"].includes(req.status);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Design</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {design ? (
          <div className="space-y-4">
            <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
              <Field
                label="Design request"
                value={
                  <Link
                    href={`/admin/requests/${design.request_code}`}
                    className="inline-flex items-center gap-1.5 font-mono font-medium text-brand hover:underline"
                  >
                    <PaletteIcon className="size-4" />
                    {design.request_code}
                  </Link>
                }
              />
              <Field label="Status" value={<StatusBadge status={design.status} />} />
              <Field label="Assigned designer" value={design.designers.length ? design.designers.join(", ") : null} />
              <Field label="Title" value={design.title} wide />
              <Field
                label="Link to output"
                value={
                  design.links.length ? (
                    <span className="space-y-0.5">
                      {design.links.map((l) => (
                        <a
                          key={l.url}
                          href={l.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block truncate text-brand hover:underline"
                        >
                          {l.label}
                        </a>
                      ))}
                    </span>
                  ) : null
                }
              />
            </dl>
            {!closed && (
              <Button
                variant="ghost"
                size="sm"
                disabled={pending}
                onClick={() => run(() => unlinkContentDesign(req.id), "Unlinked")}
              >
                Unlink the design request
              </Button>
            )}
          </div>
        ) : templating ? (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
              <div className="space-y-1.5">
                <Label htmlFor="template-link">Template link</Label>
                <Input
                  id="template-link"
                  value={link}
                  placeholder="https://…"
                  disabled={closed}
                  onChange={(e) => setLink(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="template-status">Template status</Label>
                <select
                  id="template-status"
                  className="h-9 w-full rounded-md border bg-transparent px-3 text-sm"
                  value={status}
                  disabled={closed}
                  onChange={(e) => setStatus(e.target.value)}
                >
                  {Object.entries(TEMPLATE_STATUS_LABELS).map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            {!closed && (
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  disabled={pending}
                  onClick={() => run(() => setContentTemplate(req.id, link, status), "Saved")}
                >
                  Save template
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={pending}
                  onClick={() =>
                    run(
                      () => setContentTemplate(req.id, "", null),
                      "Template removed",
                      () => {
                        setTemplating(false);
                        setLink("");
                      },
                    )
                  }
                >
                  Remove template
                </Button>
              </div>
            )}
          </div>
        ) : closed ? (
          <p className="text-muted-foreground">No design linked.</p>
        ) : (
          <div className="space-y-2">
            <p className="text-muted-foreground">
              If the content needs design, file a Creative Hub design request (pre-filled from this request) or use a
              template. The content can only be completed once the design is done.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button asChild size="sm">
                <Link href={`/requests/new?content=${req.request_code}`}>
                  <PaletteIcon />
                  File design request
                </Link>
              </Button>
              <Button size="sm" variant="outline" onClick={() => setTemplating(true)}>
                Use template
              </Button>
            </div>
          </div>
        )}
        {req.library_item_id && (
          <p className="flex items-center gap-2 border-t pt-3">
            <LibraryIcon className="size-4 text-brand" />
            <Link href={`/content/items/${req.library_item_id}`} className="text-brand hover:underline">
              View it in the Library
            </Link>
          </p>
        )}
      </CardContent>
    </Card>
  );
}
