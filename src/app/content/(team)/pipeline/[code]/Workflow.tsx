"use client";

import { format, parseISO } from "date-fns";
import {
  CalendarClockIcon,
  CheckIcon,
  LibraryIcon,
  LinkIcon,
  PaletteIcon,
  PencilIcon,
  PlusIcon,
  Undo2Icon,
  XCircleIcon,
  XIcon,
} from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import {
  acceptContentRequest,
  type PipelineInput,
  proposeContentDue,
  returnContentRequest,
  linkContentDesign,
  saveContentLinks,
  saveContentPipeline,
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
import { type ContentLink, type ContentRequest, linkName, MAX_LINKS, TEMPLATE_STATUS_LABELS } from "@/lib/content";
import { OutputLinkList } from "@/components/LinkifiedText";
import { PageLink } from "@/app/content/LibraryTable";
import { ContentStatusSelect } from "@/app/content/ContentStatusSelect";
import type { DesignInfo } from "@/app/content/request-view";
import { ActionBanner, Field } from "@/components/request-page";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
// Accept (due date = the requester's date, owner Dec 29), Propose new deadline (the requester accepts or
// cancels) or Return (with a reason).
export function ActionBar({ req, canHandle }: { req: ContentRequest; canHandle: boolean }) {
  const { pending, run } = useRun();
  const [returning, setReturning] = useState(false);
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
  return (
    <>
      <ActionBanner
        title={req.proposed_due ? "Waiting for the requester to accept the new date" : "New request waiting for review"}
        hint={
          req.proposed_due
            ? `Proposed ${day(req.proposed_due)}${req.proposed_note ? ` (${req.proposed_note})` : ""}. They can accept it or cancel the request.`
            : canHandle
              ? `Accept it (Date Needed ${day(req.needed_by)}), propose a later date, or return it with a reason.`
              : "The content writer accepts or returns new requests."
        }
      >
        {canHandle && (
          <>
            <Button size="lg" disabled={pending} onClick={() => run(() => acceptContentRequest(req.id), "Accepted")}>
              <CheckIcon />
              Accept
            </Button>
            <ProposeDatesButton req={req} label={req.proposed_due ? "Propose another date" : "Dates not feasible"} />
            <Button
              size="lg"
              variant="outline"
              onClick={() => {
                setText("");
                setReturning(true);
              }}
            >
              <Undo2Icon />
              Return
            </Button>
          </>
        )}
      </ActionBanner>
      <Dialog open={returning} onOpenChange={setReturning}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Return the request</DialogTitle>
            <DialogDescription>The requester sees the reason and can file a new request.</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="flow-text">Reason</Label>
            <Textarea id="flow-text" rows={3} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} />
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setReturning(false)}>
              Cancel
            </Button>
            <Button
              disabled={pending || !text.trim()}
              variant="destructive"
              onClick={() =>
                run(
                  () => returnContentRequest(req.id, text),
                  "Returned",
                  () => setReturning(false),
                )
              }
            >
              Return
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

// Pipeline: status, Date Needed, links and Published (owner, Dec 29), in
// Creative Hub's Pipeline grid (small labels over the values, three per row).
// Due date is gone: Date Needed is the one deadline, editable here, and
// "Dates not feasible?" proposes a later one while work hasn't started.
export function PipelineCard({ req, canHandle }: { req: ContentRequest; canHandle: boolean }) {
  const { pending, run } = useRun();
  const start = (): PipelineInput => ({
    needed_by: req.needed_by,
    published: req.published,
    website_link: req.website_link ?? "",
    youtube_link: req.youtube_link ?? "",
  });
  const [v, setV] = useState(start);
  const [initial, setInitial] = useState(() => JSON.stringify(start()));
  const dirty = JSON.stringify(v) !== initial;
  const closed = ["cancelled", "returned"].includes(req.status);
  const completed = req.status === "completed";
  const canPropose = canHandle && ["new_request", "confirmed"].includes(req.status);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Pipeline</CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Status" value={<ContentStatusSelect req={req} />} />
          <Field
            label="Date Needed"
            value={
              <Input
                type="date"
                className="h-8 max-w-44"
                value={v.needed_by}
                disabled={closed}
                onChange={(e) => setV({ ...v, needed_by: e.target.value })}
              />
            }
          />
          <Field label="Dates settled" value={req.dates_settled_at ? day(req.dates_settled_at) : null} />
          {canPropose && (
            <Field
              label="Dates not feasible?"
              value={
                req.proposed_due ? (
                  <span className="text-sm">
                    Proposed {day(req.proposed_due)}, waiting for the requester.{" "}
                    <ProposeDatesButton req={req} label="Propose another date" variant="link" />
                  </span>
                ) : (
                  <ProposeDatesButton req={req} label="Propose new dates" />
                )
              }
            />
          )}
          <Field label="Date started" value={req.date_started ? day(req.date_started) : null} />
          <Field label="Date completed" value={req.date_completed ? day(req.date_completed) : null} />
          {/* The two link lists side by side, shown like Creative Hub's Link to
              Output: clickable names, a pencil to edit (owner, Dec 29). */}
          <div className="grid gap-x-6 gap-y-5 sm:col-span-2 sm:grid-cols-2 lg:col-span-3">
            <Field label="Editable file link" value={<LinksField req={req} kind="editable" disabled={closed} />} />
            <Field label="Final output link" value={<LinksField req={req} kind="final" disabled={closed} />} />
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
                <PageLinkInput
                  key={req.website_link ?? ""}
                  saved={req.website_link}
                  label="Website link"
                  value={v.website_link}
                  placeholder="https://…"
                  onChange={(x) => setV({ ...v, website_link: x })}
                />
              }
            />
          )}
          {completed && v.published && (
            <Field
              label="YouTube link"
              value={
                <PageLinkInput
                  key={req.youtube_link ?? ""}
                  saved={req.youtube_link}
                  label="YouTube link"
                  value={v.youtube_link}
                  placeholder="https://… (if on YouTube)"
                  onChange={(x) => setV({ ...v, youtube_link: x })}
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
    </Card>
  );
}

// Website / YouTube link (owner, Dec 29): once saved, a clickable link with
// copy and a pencil; the pencil (or no link yet) shows the box.
function PageLinkInput({
  saved,
  label,
  value,
  placeholder,
  onChange,
}: {
  saved: string | null;
  label: string;
  value: string;
  placeholder: string;
  onChange: (v: string) => void;
}) {
  const [editing, setEditing] = useState(!saved);
  if (saved && !editing)
    return (
      <span className="flex items-center gap-1">
        <PageLink url={saved} label={label} />
        <Button variant="ghost" size="icon-sm" aria-label={`Edit ${label}`} onClick={() => setEditing(true)}>
          <PencilIcon />
        </Button>
      </span>
    );
  return <Input className="h-8" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />;
}

// The links as clickable names with a pencil that opens the editor.
function LinksField({ req, kind, disabled }: { req: ContentRequest; kind: "editable" | "final"; disabled: boolean }) {
  const { pending, run } = useRun();
  const saved = kind === "editable" ? req.editable_links : req.final_links;
  const [open, setOpen] = useState(false);
  const [links, setLinks] = useState<ContentLink[]>(saved);
  const title = kind === "editable" ? "Editable file link" : "Final output link";
  return (
    <span className="flex items-start gap-2">
      {saved.length ? (
        <OutputLinkList
          links={saved.map((l, i) => ({ url: l.url, label: linkName(saved, i), named: !!l.label.trim() }))}
        />
      ) : (
        <span className="text-muted-foreground">
          — {kind === "editable" ? "Needed for review" : "Needed for the final output review"}
        </span>
      )}
      {!disabled && (
        <Button
          variant="ghost"
          size="icon-sm"
          className="-mt-1"
          aria-label={`Edit ${title.toLowerCase()}`}
          onClick={() => {
            setLinks(saved.length ? saved : [{ url: "", label: "" }]);
            setOpen(true);
          }}
        >
          <PencilIcon />
        </Button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>
              Up to 3 links. A name is optional for one link and needed for 2 or more.
            </DialogDescription>
          </DialogHeader>
          <LinkList links={links} disabled={false} hint="https://" onChange={setLinks} />
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={pending}
              onClick={() =>
                run(
                  () => saveContentLinks(req.id, kind, links),
                  "Saved",
                  () => setOpen(false),
                )
              }
            >
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </span>
  );
}

// Up to 3 links, each with an optional name; with 2 or more every link needs
// a name (owner, Dec 29, like Creative Hub's Link to Output).
function LinkList({
  links,
  onChange,
  disabled,
  hint,
}: {
  links: ContentLink[];
  onChange: (links: ContentLink[]) => void;
  disabled: boolean;
  hint: string;
}) {
  const many = links.filter((l) => l.url.trim()).length > 1 || links.length > 1;
  const set = (i: number, patch: Partial<ContentLink>) =>
    onChange(links.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  return (
    <span className="block space-y-2">
      {links.map((l, i) => (
        <span key={i} className="flex gap-2">
          <Input
            className="h-8 w-32 shrink-0"
            value={l.label}
            maxLength={60}
            placeholder={many ? "Name *" : "Name (optional)"}
            aria-label={`Link ${i + 1} name`}
            disabled={disabled}
            onChange={(e) => set(i, { label: e.target.value })}
          />
          <Input
            className="h-8"
            value={l.url}
            placeholder={hint === "https://" ? "https://…" : `https://… (${hint.toLowerCase()})`}
            aria-label={`Link ${i + 1}`}
            disabled={disabled}
            onChange={(e) => set(i, { url: e.target.value })}
          />
          {links.length > 1 && !disabled && (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`Remove link ${i + 1}`}
              onClick={() => onChange(links.filter((_, j) => j !== i))}
            >
              <XIcon />
            </Button>
          )}
        </span>
      ))}
      {!disabled && links.length < MAX_LINKS && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 px-2"
          onClick={() => onChange([...links, { url: "", label: "" }])}
        >
          <PlusIcon />
          Add another link
        </Button>
      )}
    </span>
  );
}

// Propose a later Date Needed (owner, Dec 29): from the review bar and the
// Pipeline card. The requester accepts it or cancels the request.
function ProposeDatesButton({
  req,
  label,
  variant = "outline",
}: {
  req: ContentRequest;
  label: string;
  variant?: "outline" | "link";
}) {
  const { pending, run } = useRun();
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState("");
  const [note, setNote] = useState("");
  return (
    <>
      <Button
        size={variant === "link" ? "sm" : "default"}
        variant={variant}
        className={variant === "link" ? "h-auto p-0" : undefined}
        onClick={() => {
          setDate("");
          setNote("");
          setOpen(true);
        }}
      >
        {variant === "outline" && <CalendarClockIcon />}
        {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Propose a new Date Needed</DialogTitle>
            <DialogDescription>
              A date later than the current one ({day(req.needed_by)}). The requester accepts it or cancels the request;
              work can&apos;t start until they answer.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="propose-date">New Date Needed</Label>
            <Input
              id="propose-date"
              type="date"
              value={date}
              min={req.needed_by}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="propose-note">Note for the requester (optional)</Label>
            <Textarea
              id="propose-note"
              rows={3}
              maxLength={2000}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={pending || !date}
              onClick={() =>
                run(
                  () => proposeContentDue(req.id, date, note),
                  "New date sent to the requester",
                  () => setOpen(false),
                )
              }
            >
              Send to the requester
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

// Design: file a Creative Hub design request or use a template (owner, Dec 29,
// like the planner). Completing the content waits for the design.

export function DesignCard({ req, design }: { req: ContentRequest; design: DesignInfo | null }) {
  const { pending, run } = useRun();
  const [templating, setTemplating] = useState(!!req.design_template_link || !!req.template_status);
  const [link, setLink] = useState(req.design_template_link ?? "");
  const [status, setStatus] = useState(req.template_status ?? "not_started");
  const [code, setCode] = useState("");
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
              If the content needs design, file a Creative Hub design request (pre-filled from this request), link one
              filed earlier by its Request ID, or use a template. The content can only be completed once the design is
              done.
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
            {/* Link a design request filed earlier (owner, Dec 29). */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Input
                className="h-8 w-44 font-mono uppercase"
                placeholder="MDR-26-0001"
                aria-label="Design request ID to link"
                value={code}
                maxLength={11}
                onChange={(e) => setCode(e.target.value)}
              />
              <Button
                size="sm"
                variant="outline"
                disabled={pending || !code.trim()}
                onClick={() =>
                  run(
                    () => linkContentDesign(req.id, code),
                    "Design request linked",
                    () => setCode(""),
                  )
                }
              >
                <LinkIcon />
                Link existing design request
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
