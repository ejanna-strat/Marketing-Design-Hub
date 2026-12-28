"use client";

import { format, parseISO } from "date-fns";
import { CalendarClockIcon, CheckIcon, LibraryIcon, PaletteIcon, Undo2Icon } from "lucide-react";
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
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  CONTENT_STATUS_LABELS,
  type ContentRequest,
  PICKABLE_CONTENT_STATUSES,
  TEMPLATE_STATUS_LABELS,
} from "@/lib/content";
import type { DesignInfo } from "@/app/content/request-view";
import { StatusBadge } from "@/components/StatusBadge";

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
      <p className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
        <strong>Returned.</strong> {req.return_reason}
      </p>
    );
  if (req.status === "cancelled")
    return (
      <p className="rounded-xl border bg-muted/50 p-3 text-sm">
        <strong>Canceled.</strong> {req.cancel_reason}
      </p>
    );
  if (req.status !== "new_request") return null;
  const open = (d: typeof dialog) => {
    setDate(d === "propose" ? "" : req.needed_by);
    setText("");
    setDialog(d);
  };
  return (
    <div className="space-y-3 rounded-xl border border-brand/30 bg-brand-soft/60 p-4">
      {req.proposed_due ? (
        <p className="text-sm">
          <strong>Waiting for the requester</strong> to accept the new deadline of{" "}
          <strong>{day(req.proposed_due)}</strong>
          {req.proposed_note ? ` (${req.proposed_note})` : ""}. They can accept it or cancel the request.
        </p>
      ) : (
        <p className="text-sm">
          <strong>New request.</strong> Accept it and set the due date, propose a later deadline, or return it.
        </p>
      )}
      {canHandle ? (
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => open("accept")}>
            <CheckIcon />
            Accept
          </Button>
          <Button variant="outline" onClick={() => open("propose")}>
            <CalendarClockIcon />
            {req.proposed_due ? "Propose another deadline" : "Propose new deadline"}
          </Button>
          <Button variant="outline" className="text-destructive" onClick={() => open("return")}>
            <Undo2Icon />
            Return
          </Button>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">The content writer accepts or returns new requests.</p>
      )}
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
    </div>
  );
}

// Pipeline: status, dates, links and Published (owner, Dec 29).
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
  const row = (label: string, body: React.ReactNode) => (
    <div className="grid gap-1 py-2.5 sm:grid-cols-[13rem_1fr] sm:items-center sm:gap-3">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-sm">{body}</dd>
    </div>
  );
  return (
    <section className="rounded-xl border bg-background">
      <h2 className="border-b px-4 py-3 text-base font-semibold">Pipeline</h2>
      <dl className="divide-y px-4">
        {row(
          "Status",
          <select
            aria-label="Status"
            className="h-9 w-full max-w-64 rounded-md border bg-transparent px-3 text-sm"
            value={req.status}
            disabled={pending || req.status === "new_request" || closed}
            onChange={(e) => {
              if (e.target.value === "cancelled") {
                setReason("");
                setCancelling(true);
                return;
              }
              run(() => setContentStatus(req.id, e.target.value), "Status changed");
            }}
          >
            {statusOptions.map((s) => (
              <option key={s} value={s} disabled={s === "new_request" || s === "returned"}>
                {CONTENT_STATUS_LABELS[s] ?? s}
              </option>
            ))}
          </select>,
        )}
        {row(
          "Due date",
          <Input
            type="date"
            className="max-w-48"
            value={v.due_date}
            disabled={closed}
            onChange={(e) => setV({ ...v, due_date: e.target.value })}
          />,
        )}
        {row("Date started", req.date_started ? day(req.date_started) : "— (fills in when set to In progress)")}
        {row("Date completed", req.date_completed ? day(req.date_completed) : "— (fills in when set to Completed)")}
        {row(
          "Editable file link",
          <Input
            value={v.editable_link}
            placeholder="https://…"
            disabled={closed}
            onChange={(e) => setV({ ...v, editable_link: e.target.value })}
          />,
        )}
        {row(
          "Final output link",
          <Input
            value={v.final_link}
            placeholder="https://… (needed to complete)"
            disabled={closed}
            onChange={(e) => setV({ ...v, final_link: e.target.value })}
          />,
        )}
        {req.status === "completed" &&
          row(
            "Published",
            <label className="flex items-center gap-2">
              <Checkbox checked={v.published} onCheckedChange={(c) => setV({ ...v, published: c === true })} />
              Released publicly
            </label>,
          )}
        {req.status === "completed" &&
          v.published &&
          row(
            "Website link",
            <Input
              value={v.website_link}
              placeholder="https://…"
              onChange={(e) => setV({ ...v, website_link: e.target.value })}
            />,
          )}
        {req.status === "completed" &&
          v.published &&
          row(
            "YouTube link",
            <Input
              value={v.youtube_link}
              placeholder="https://… (if published on YouTube)"
              onChange={(e) => setV({ ...v, youtube_link: e.target.value })}
            />,
          )}
      </dl>
      {!closed && (
        <div className="flex justify-end border-t px-4 py-3">
          <Button
            disabled={pending || !dirty}
            onClick={() =>
              run(
                () => saveContentPipeline(req.id, v),
                "Saved",
                () => setInitial(JSON.stringify(v)),
              )
            }
          >
            Save
          </Button>
        </div>
      )}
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
    </section>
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
    <section className="rounded-xl border bg-background">
      <h2 className="border-b px-4 py-3 text-base font-semibold">Design</h2>
      <div className="space-y-3 p-4 text-sm">
        {design ? (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <PaletteIcon className="size-4 text-brand" />
              <Link
                href={`/admin/requests/${design.request_code}`}
                className="font-mono font-medium text-brand hover:underline"
              >
                {design.request_code}
              </Link>
              <StatusBadge status={design.status} />
              <span className="min-w-0 flex-1 truncate text-muted-foreground">{design.title}</span>
            </div>
            <dl className="grid gap-x-3 gap-y-1 sm:grid-cols-[8rem_1fr]">
              <dt className="text-muted-foreground">Designer</dt>
              <dd>{design.designers.length ? design.designers.join(", ") : "Not assigned yet"}</dd>
              <dt className="text-muted-foreground">Link to output</dt>
              <dd className="space-y-0.5">
                {design.links.length
                  ? design.links.map((l) => (
                      <a
                        key={l.url}
                        href={l.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block truncate text-brand hover:underline"
                      >
                        {l.label}
                      </a>
                    ))
                  : "—"}
              </dd>
            </dl>
            {!closed && (
              <Button
                variant="ghost"
                size="sm"
                disabled={pending}
                onClick={() => run(() => unlinkContentDesign(req.id), "Unlinked")}
              >
                Unlink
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
      </div>
    </section>
  );
}
