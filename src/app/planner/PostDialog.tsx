"use client";

import { format, parseISO } from "date-fns";
import {
  CheckIcon,
  ChevronDownIcon,
  CopyIcon,
  ExternalLinkIcon,
  FilePlus2Icon,
  HistoryIcon,
  LinkIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
import Link from "next/link";
import { ContentBox } from "./ContentBox";
import { useRouter } from "next/navigation";
import { Fragment, useEffect, useId, useState, useTransition } from "react";
import { toast } from "sonner";
import { PlatformIcon } from "@/components/planner/PlatformIcon";
import { TimeInput } from "@/components/planner/TimeInput";
import { StatusBadge } from "@/components/StatusBadge";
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
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatDateTime } from "@/lib/dates";
import {
  COLOR_FIELD,
  isEmptyValue,
  type FieldValue,
  type PlannerField,
  type PlannerPost,
  type PostContent,
  type PostDesign,
  APPROVALS,
  type ApprovalKind,
  approvalOf,
  approvalOk,
  APPROVED,
  GO_WITHOUT,
  isApprovalField,
  COPY_FIELD,
  designAllowed,
  isCopyField,
  isSocmedField,
  scheduleGap,
  sortPlatforms,
  SOCMED_DONE,
  SOCMED_FIELD,
  startingStages,
  isNA,
  isOther,
  linkPlatforms,
  NOT_APPLICABLE,
  optionsFor,
  OTHER_PREFIX,
  type PostStatus,
  STATUS_LABELS,
  TEMPLATE_STATUS_LABELS,
  type TemplateStatus,
  timeText,
  valueText,
} from "@/lib/planner";
import { statusLabel } from "@/lib/statuses";
import { cn } from "@/lib/utils";
import {
  type ActivityEntry,
  deletePost,
  loadActivity,
  lookupRequest,
  type PostInput,
  savePost,
  setApproval,
  setCopyStatus,
  setPlatformLink,
  setQuickStatus,
} from "./actions";

// History wording (owner, Dec 16).
// A field answer as text, for the history.
function answerText(v: unknown): string {
  if (v === null || v === undefined || v === "") return "";
  if (Array.isArray(v)) return v.join(", ");
  return String(v);
}

// Edits to the title and each field (owner, Dec 17), from the JSON detail.
function editText(a: ActivityEntry, fields: PlannerField[]): string {
  let d: { key?: string; from?: unknown; to?: unknown };
  try {
    d = JSON.parse(a.detail ?? "{}");
  } catch {
    return "edited the entry";
  }
  if (a.action === "title") return `renamed the entry from "${d.from ?? ""}" to "${d.to ?? ""}"`;
  const field = fields.find((f) => f.key === d.key);
  const label = field?.label ?? d.key ?? "a field";
  const from = answerText(d.from);
  const to = answerText(d.to);
  if (field?.field_type === "long_text") return to ? `updated ${label}` : `cleared ${label}`;
  // Lists (e.g. Platforms): what was added and removed.
  if (Array.isArray(d.from) || Array.isArray(d.to)) {
    const before = (Array.isArray(d.from) ? d.from : []) as string[];
    const after = (Array.isArray(d.to) ? d.to : []) as string[];
    const added = after.filter((x) => !before.includes(x));
    const removed = before.filter((x) => !after.includes(x));
    const parts = [
      added.length ? `added ${added.join(", ")} to ${label}` : "",
      removed.length ? `removed ${removed.join(", ")} from ${label}` : "",
    ].filter(Boolean);
    if (parts.length) return parts.join("; ");
  }
  if (!from) return `set ${label} to ${to}`;
  if (!to) return `cleared ${label} (was ${from})`;
  return `changed ${label} from ${from} to ${to}`;
}

function activityText(a: ActivityEntry, fields: PlannerField[]): string {
  const when = (d: string | null) => {
    if (!d) return "";
    const [date, time] = d.split(" ");
    return `${format(parseISO(date!), "MMM d, yyyy")}${time ? ` ${timeText(time)}` : ""}`;
  };
  switch (a.action) {
    case "title":
    case "field":
      return editText(a, fields);
    // Before the approvals became fields (staging only, Dec 17).
    case "approval": {
      try {
        const d = JSON.parse(a.detail ?? "{}") as { kind?: ApprovalKind; to?: string | null };
        const which = APPROVALS.find((x) => x.kind === d.kind)?.short ?? "an approval";
        const names: Record<string, string> = {
          approved: APPROVED,
          pending: "Pending approval",
          revisions: "Asked for revisions",
          go_without: GO_WITHOUT,
        };
        return d.to ? `set ${which} to ${names[d.to] ?? d.to}` : `cleared ${which}`;
      } catch {
        return "updated an approval";
      }
    }
    case "approval_note": {
      try {
        const d = JSON.parse(a.detail ?? "{}") as { key?: string; note?: string };
        const label = fields.find((f) => f.key === d.key)?.label ?? approvalOf(d.key ?? "")?.short ?? "an approval";
        return `noted why ${label} is ${GO_WITHOUT}: ${d.note ?? ""}`;
      } catch {
        return "added an approval note";
      }
    }
    case "platform_link": {
      try {
        const d = JSON.parse(a.detail ?? "{}") as { platform?: string; from?: string | null; to?: string | null };
        const what = `the ${d.platform ?? ""} post link`;
        return !d.to ? `removed ${what}` : d.from ? `changed ${what}` : `added ${what}`;
      } catch {
        return "updated a post link";
      }
    }
    case "added_idea":
      return "added it to Ideas";
    case "added":
      return `added it to the calendar (${when(a.detail)})`;
    case "plotted":
      return `plotted it on ${when(a.detail)}`;
    case "rescheduled":
      return `rescheduled it to ${when(a.detail)}`;
    case "moved_to_ideas":
      return "moved it back to Ideas";
    case "unpublished":
      return `unpublished it (now ${STATUS_LABELS[a.detail as PostStatus] ?? a.detail})`;
    case "unscheduled":
      return `unscheduled it (now ${STATUS_LABELS[a.detail as PostStatus] ?? a.detail})`;
    case "status":
      return a.detail === "cancelled"
        ? "cancelled the entry"
        : `marked it ${STATUS_LABELS[a.detail as PostStatus] ?? a.detail}`;
    case "content_done":
      return "marked the content finalized";
    case "content_reopened":
      return "unmarked Content finalized";
    case "request_linked":
      return `linked design request ${a.detail ?? ""}`;
    case "request_unlinked":
      return `unlinked design request ${a.detail ?? ""}`;
    case "design_status":
      return a.detail === "completed"
        ? "Design output ready (Completed)"
        : `Design request is now ${statusLabel(a.detail ?? "")}`;
    case "links":
      return "updated the post links";
    case "template_on":
      return "chose to use a template";
    case "template_off":
      return "stopped using a template";
    case "design_links":
      return "updated the design links";
    case "template_status":
      return `set the template design to ${TEMPLATE_STATUS_LABELS[(a.detail ?? "not_started") as TemplateStatus] ?? a.detail}`;
    default:
      return a.action;
  }
}

// Add or edit a post (owner, Dec 16). Title, date to publish and release time
// are built in; the rest come from the planner's fields. No date = an idea.
const GATE_HINT =
  "Scheduled and Published need both approvals on Approved, Go without approval or Not applicable, and SocMed Copy Status on Approved.";

// The statuses a post on the calendar can have, with a short hint.
const STATUS_CHOICES = [
  ["placeholder", "Placeholder", "Date or time not final yet"],
  ["planned", "Planned", "Set to publish on this date"],
  ["scheduled", "Scheduled", "Queued in the scheduling tool"],
  ["published", "Published", "Already posted"],
  ["cancelled", "Cancelled", "Not posting for now; kept here"],
] as const;

// The red outline on a field that needs attention.
const errorRing = "rounded-md ring-2 ring-destructive ring-offset-4 ring-offset-background";

export function PostDialog({
  post,
  date,
  time,
  title: initialTitle,
  fields,
  suggestions,
  blockedOn,
  onClose,
  copyOf = null,
  onDuplicate,
  content: contentFor,
}: {
  post: PlannerPost | null;
  date: string | null;
  time: string | null;
  title: string;
  fields: PlannerField[];
  suggestions: Record<string, string[]>;
  blockedOn: (date: string) => string[];
  onClose: () => void;
  // Duplicate (owner, Dec 17): the post this new one copies, and the action
  // behind the duplicate icon in the post details.
  copyOf?: PlannerPost | null;
  onDuplicate?: (post: PlannerPost) => void;
  // Content Hub Social Promotion (owner, Dec 29): a new entry links to this request.
  content?: PostContent;
}) {
  const router = useRouter();
  const uid = useId();
  const [pending, startTransition] = useTransition();
  const [title, setTitle] = useState(post?.title ?? copyOf?.title ?? initialTitle);
  const [publishDate, setPublishDate] = useState(post?.publish_date ?? copyOf?.publish_date ?? date ?? "");
  const [publishTime, setPublishTime] = useState(
    (post?.publish_time ?? copyOf?.publish_time ?? time ?? "").slice(0, 5),
  );
  // A copy of a Scheduled / Published / Cancelled post starts as Planned.
  const [status, setStatus] = useState<Exclude<PostStatus, "idea">>(
    post && post.status !== "idea"
      ? post.status
      : copyOf && (copyOf.status === "placeholder" || copyOf.status === "planned")
        ? copyOf.status
        : "planned",
  );
  const [links, setLinks] = useState<string[]>(post?.published_links.length ? post.published_links : [""]);
  const [platformLinks, setPlatformLinks] = useState<Record<string, string>>(post?.platform_links ?? {});
  // A new post starts at "Not started" (or the first stage) for Artwork Copy
  // Status (owner, Dec 17).
  const [values, setValues] = useState<Record<string, FieldValue>>(() => {
    if (post) return post.fields;
    // A duplicate copies the answers except the approvals and the stages
    // (Artwork and SocMed Copy Status start again, owner Dec 17).
    const base: Record<string, FieldValue> = { ...(copyOf?.fields ?? {}) };
    for (const a of APPROVALS) delete base[a.key];
    return { ...base, ...startingStages(fields) };
  });
  // Approvals (owner, Dec 17): two fields; their notes are kept here.
  const [approvalNote, setApprovalNote] = useState<Record<ApprovalKind, string>>({
    bu: post?.bu_approval_note ?? "",
    lead: post?.lead_approval_note ?? "",
  });
  // Everything Scheduled / Published needs: approvals + SocMed copy (Dec 17).
  const approvalsIn = scheduleGap(values) === null;
  const noteFor = (kind: ApprovalKind, v: Record<string, FieldValue>, notes: Record<ApprovalKind, string>) =>
    v[APPROVALS.find((a) => a.kind === kind)!.key] === GO_WITHOUT ? notes[kind] : null;
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [linkCode, setLinkCode] = useState("");
  const [activity, setActivity] = useState<ActivityEntry[] | null>(null);
  // The design: a linked request, or a template the team uses themselves. A
  // linked or unlinked request is saved with the post (owner, Dec 16).
  const [designId, setDesignId] = useState(post?.design_request_id ?? null);
  const [design, setDesign] = useState<PostDesign | null>(post?.design ?? null);
  // Content Hub link (owner, Dec 29): the entry can't be dated before its due date.
  const [content, setContent] = useState<PostContent | null>(post?.content ?? contentFor ?? null);
  const minDate = content?.due ?? undefined;
  const [template, setTemplate] = useState(post?.design_template ?? false);
  const [designLinks, setDesignLinks] = useState<string[]>(post?.design_links.length ? post.design_links : [""]);
  // Template designs: Not started (when Use template is clicked), For review, Ready (owner, Dec 16).
  const [templateStatus, setTemplateStatus] = useState<TemplateStatus>(post?.template_status ?? "not_started");
  const [leaving, setLeaving] = useState(false);
  // A saved post opens read-only; the pencil switches to editing (owner, Dec 17).
  const [editMode, setEditMode] = useState(!post);

  // Speed (owner, Dec 17): the history loads only when Activity is opened.
  // Actions on a page run one at a time, so loading it on every open made the
  // first click wait behind it.
  const [activityOpen, setActivityOpen] = useState(false);
  useEffect(() => {
    if (post && activityOpen && activity === null) loadActivity(post.id).then(setActivity);
  }, [post, activityOpen, activity]);
  // After a change: reload if open, otherwise load fresh next time it opens.
  const refreshActivity = () => {
    if (!post) return;
    if (activityOpen) loadActivity(post.id).then(setActivity);
    else setActivity(null);
  };

  const isIdea = !publishDate;
  // Scheduled, Published and Cancelled posts are read-only (owner, Dec 17):
  // only the status chips (and post links once published) can change.
  const frozen = !!post && (status === "scheduled" || status === "published" || status === "cancelled");
  // A published post keeps its date and time (owner, Dec 16).
  const dateLocked = post?.status === "published" && status === "published";
  const blocked = publishDate ? blockedOn(publishDate) : [];
  // Changing a field clears answers of fields connected to it that no longer fit.
  const set = (key: string, value: FieldValue) => {
    if (errorField === key) setErrorField(null);
    setValues((v) => {
      const next = { ...v, [key]: value };
      for (const child of fields.filter((f) => f.depends_on === key)) {
        const cv = next[child.key];
        if (cv === undefined) continue;
        const allowed = optionsFor(child, value);
        const keep = (x: string) => isOther(x) || x === NOT_APPLICABLE || allowed.includes(x);
        if (Array.isArray(cv)) next[child.key] = cv.filter(keep);
        else if (!keep(cv)) delete next[child.key];
      }
      return next;
    });
  };
  const input = (): PostInput => ({
    id: post?.id,
    title,
    status: isIdea ? "idea" : status,
    publish_date: publishDate || null,
    publish_time: publishTime || null,
    published_links: links,
    platform_links: platformLinks,
    bu_approval_note: noteFor("bu", values, approvalNote),
    lead_approval_note: noteFor("lead", values, approvalNote),
    design_request_id: template ? null : designId,
    design_template: template,
    design_links: template ? designLinks : [],
    template_status: template ? templateStatus : null,
    fields: values,
    ...(post ? {} : { content_request_id: content?.id ?? null }),
  });
  // Ask before closing with unsaved changes (owner, Dec 16).
  const [initial, setInitial] = useState(() => JSON.stringify(input()));
  // A duplicate always counts as unsaved, so closing it asks first (owner, Dec 17).
  const dirty = !!copyOf || JSON.stringify(input()) !== initial;
  // Until the title or date changes, the copy is the same post twice.
  const sameAsCopy =
    !!copyOf &&
    title.trim().toLowerCase().replace(/\s+/g, " ") === copyOf.title.trim().toLowerCase().replace(/\s+/g, " ") &&
    publishDate === (copyOf.publish_date ?? "");
  const requestClose = () => (dirty ? setLeaving(true) : onClose());

  // Missing or wrong answers (owner, Dec 16): scroll to the field and mark it.
  const [errorField, setErrorField] = useState<string | null>(null);
  const showError = (message: string, field?: string) => {
    toast.error(message);
    if (!field) return;
    setErrorField(field);
    requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>(`[data-field="${field}"]`);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      el?.querySelector<HTMLElement>("input:not([type=checkbox]), select, textarea, button")?.focus({
        preventScroll: true,
      });
    });
  };
  // The same checks as the server, so the form can point at the first gap.
  function firstGap(): { field: string; message: string } | null {
    if (!title.trim()) return { field: "title", message: "Please give the entry a title." };
    if (minDate && publishDate && publishDate < minDate && (!post || publishDate !== post.publish_date))
      return {
        field: "date",
        message: `${content!.code} is due ${format(parseISO(minDate), "MMM d, yyyy")}, so the entry can be dated that day or later.`,
      };
    for (const f of fields) {
      const needed = f.key === COLOR_FIELD || (f.required && !isIdea);
      if (needed && isEmptyValue(values[f.key])) return { field: f.key, message: `Please fill in ${f.label}.` };
    }
    for (const a of APPROVALS) {
      if (values[a.key] === GO_WITHOUT && !approvalNote[a.kind].trim())
        return { field: a.key, message: `Please add a note on why ${a.short} is Go without approval.` };
    }
    if ((status === "scheduled" || status === "published") && status !== post?.status && !isIdea && !approvalsIn) {
      const a = APPROVALS.find((x) => !approvalOk(values[x.key]));
      if (!a)
        return {
          field: SOCMED_FIELD,
          message: "SocMed Copy Status must be Approved before the entry can be Scheduled or Published.",
        };
      return {
        field: a.key,
        message: `${a.short} must be Approved, Go without approval or Not applicable before the entry can be Scheduled or Published.`,
      };
    }
    return null;
  }

  function save(then?: (id: string) => void) {
    const gap = firstGap();
    if (gap) {
      showError(gap.message, gap.field);
      return;
    }
    startTransition(async () => {
      const result = await savePost(input());
      if (!result.ok) {
        showError(result.error, result.field);
        return;
      }
      if (then) {
        then(result.id!);
        return;
      }
      toast.success(post ? "Entry saved" : isIdea ? "Idea added" : "Entry added");
      onClose();
    });
  }

  // File Design Request (owner, Dec 16): saves the post, then opens the New
  // Design Request form filled in from it; the request links back on submit.
  // Artwork Copy Status (owner, Dec 17): File Design Request and Use template
  // open up at the stages ticked in Settings.
  const copyField = fields.find((f) => f.key === COPY_FIELD);
  const designOk = designAllowed(copyField, values[COPY_FIELD]);
  const designHint = copyField?.design_options.length
    ? `Set ${copyField.label} to ${copyField.design_options.join(" or ")} first.`
    : `No ${copyField?.label ?? "Artwork Copy Status"} stage allows design requests yet (Planner Settings → Fields).`;
  const canFile = designOk && !isIdea && !designId;
  // Faster (owner, Dec 16): the request form is fetched ahead, and an
  // unchanged, saved post opens it straight away without saving again.
  const [opening, setOpening] = useState(false);
  useEffect(() => {
    if (canFile) router.prefetch("/requests/new");
  }, [canFile, router]);
  function fileRequest() {
    const gap = firstGap();
    if (gap) {
      showError(gap.message, gap.field);
      return;
    }
    setOpening(true);
    if (post && !dirty) {
      router.push(`/requests/new?post=${post.id}`);
      return;
    }
    startTransition(async () => {
      const result = await savePost(input());
      if (!result.ok) {
        showError(result.error, result.field);
        setOpening(false);
        return;
      }
      router.push(`/requests/new?post=${result.id}`);
    });
  }

  function act(action: () => Promise<{ ok: true } | { ok: false; error: string }>, success: string) {
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(success);
      onClose();
    });
  }

  // Scheduled and Published wait for both approvals (owner, Dec 17).
  const gated = (value: string) => (value === "scheduled" || value === "published") && !approvalsIn;

  const label = (text: string, htmlFor: string, required?: boolean) => (
    <Label htmlFor={htmlFor}>
      {text}
      {required && <span className="text-destructive"> *</span>}
    </Label>
  );

  return (
    <Dialog open onOpenChange={(open) => !open && requestClose()}>
      <DialogContent
        className="max-h-[90vh] overflow-y-auto sm:max-w-2xl"
        // While editing, a click outside or Escape always asks first, edits or
        // not (owner, Dec 16); viewing closes straight away (owner, Dec 17).
        onPointerDownOutside={(e) => {
          e.preventDefault();
          if (editMode) setLeaving(true);
          else onClose();
        }}
        onEscapeKeyDown={(e) => {
          e.preventDefault();
          if (editMode) setLeaving(true);
          else onClose();
        }}
        // Ctrl+S / ⌘S saves while editing (owner, Dec 18).
        onKeyDown={(e) => {
          if (!editMode || !(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== "s") return;
          e.preventDefault();
          if (!pending && title.trim() && dirty) save();
        }}
      >
        {!editMode && !frozen && (
          <Button
            variant="ghost"
            size="icon"
            className="absolute top-2 right-10"
            aria-label="Edit entry"
            title="Edit"
            onClick={() => setEditMode(true)}
          >
            <PencilIcon />
          </Button>
        )}
        {!editMode && post && onDuplicate && (
          <Button
            variant="ghost"
            size="icon"
            className="absolute top-2 right-[5rem]"
            aria-label="Duplicate entry"
            title="Duplicate"
            onClick={() => onDuplicate(post)}
          >
            <CopyIcon />
          </Button>
        )}
        <DialogHeader>
          <DialogTitle className="pr-28">
            {post
              ? editMode
                ? post.status === "idea"
                  ? "Edit idea"
                  : "Edit entry"
                : post.title
              : copyOf
                ? "Duplicate entry"
                : isIdea
                  ? "New idea"
                  : "New entry"}
          </DialogTitle>
          <DialogDescription>
            {editMode
              ? "Leave the date empty to keep it as an idea. Required fields apply once it has a date."
              : post?.status === "idea"
                ? "Idea · click the pencil to edit."
                : frozen
                  ? `${status === "scheduled" ? "Scheduled" : status === "published" ? "Published" : "Cancelled"} · read-only. To edit, set the status back to Planned or Placeholder.`
                  : "Entry details · click the pencil to edit."}
          </DialogDescription>
        </DialogHeader>

        <div className="min-w-0 space-y-4">
          {sameAsCopy && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200">
              <span className="font-medium">This is a copy of &ldquo;{copyOf!.title}&rdquo;.</span> Update the details
              (at least the title or the date) so it isn&apos;t the same entry twice, then click Save. Approvals,
              Artwork Copy Status and the design start fresh.
            </div>
          )}
          {!editMode && post ? (
            <PostView
              frozen={frozen}
              post={post}
              fields={fields}
              blocked={blocked}
              status={status}
              pending={pending}
              platformLinks={platformLinks}
              copyField={copyField}
              designOk={designOk}
              designHint={designHint}
              canFile={canFile}
              onFileRequest={fileRequest}
              onUseTemplate={() => {
                setTemplate(true);
                setTemplateStatus("not_started");
                setEditMode(true);
              }}
              content={content}
              onContentChange={setContent}
              onCopySaved={(v, key = COPY_FIELD) => {
                const nextV = { ...values };
                if (v === null) delete nextV[key];
                else nextV[key] = v;
                setValues(nextV);
                setInitial(JSON.stringify({ ...input(), fields: nextV }));
                refreshActivity();
              }}
              current={values}
              approvalNote={approvalNote}
              approvalsIn={approvalsIn}
              onApprovalSaved={(kind, value, note) => {
                const key = APPROVALS.find((a) => a.kind === kind)!.key;
                const nextV = { ...values };
                if (value === null) delete nextV[key];
                else nextV[key] = value;
                const nextN = { ...approvalNote, [kind]: note };
                setValues(nextV);
                setApprovalNote(nextN);
                setInitial(
                  JSON.stringify({
                    ...input(),
                    fields: nextV,
                    bu_approval_note: noteFor("bu", nextV, nextN),
                    lead_approval_note: noteFor("lead", nextV, nextN),
                  }),
                );
                refreshActivity();
              }}
              onLinkSaved={(platform, url) => {
                const next = { ...platformLinks };
                if (url) next[platform] = url;
                else delete next[platform];
                setPlatformLinks(next);
                setInitial(JSON.stringify({ ...input(), platform_links: next }));
                refreshActivity();
              }}
              onStatus={(next) => {
                // Status chips (owner, Dec 17): one click saves the new status.
                // It shows straight away and switches back if the save fails.
                const before = { status, initial };
                setStatus(next);
                setInitial(JSON.stringify({ ...input(), status: next }));
                startTransition(async () => {
                  const result = await setQuickStatus(post.id, next);
                  if (!result.ok) {
                    setStatus(before.status);
                    setInitial(before.initial);
                    toast.error(result.error);
                    return;
                  }
                  refreshActivity();
                });
              }}
            />
          ) : (
            <>
              <div data-field="title" className={cn("space-y-2", errorField === "title" && errorRing)}>
                {label("Title of the entry", `${uid}-title`, true)}
                <Input
                  id={`${uid}-title`}
                  value={title}
                  maxLength={200}
                  aria-invalid={errorField === "title" || undefined}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    if (errorField === "title") setErrorField(null);
                  }}
                  placeholder="e.g. Happy New Year greeting"
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div data-field="date" className={cn("min-w-0 space-y-2", errorField === "date" && errorRing)}>
                  {label("Date to publish", `${uid}-date`)}
                  <Input
                    id={`${uid}-date`}
                    type="date"
                    disabled={dateLocked}
                    min={minDate}
                    value={publishDate}
                    onChange={(e) => setPublishDate(e.target.value)}
                  />
                </div>
                <div className="min-w-0 space-y-2">
                  {label("Release time", `${uid}-time`)}
                  <TimeInput
                    id={`${uid}-time`}
                    label="Release time"
                    disabled={dateLocked}
                    value={publishTime}
                    onChange={setPublishTime}
                  />
                </div>
              </div>
              {dateLocked && (
                <p className="text-xs text-muted-foreground">
                  Published, so the date and time are fixed. Choose Scheduled or Planned below to change them.
                </p>
              )}
              {blocked.length > 0 && (
                <p className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
                  This date is greyed out on the calendar ({blocked.join(", ")}).
                </p>
              )}
              {!isIdea && (
                <div className="space-y-2">
                  <Label>Status</Label>
                  <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Status">
                    {STATUS_CHOICES.map(([value, text, hint]) => (
                      <button
                        key={value}
                        type="button"
                        role="radio"
                        aria-checked={status === value}
                        disabled={gated(value) && status !== value}
                        title={gated(value) ? GATE_HINT : undefined}
                        onClick={() => setStatus(value)}
                        className={cn(
                          "rounded-lg border px-3 py-1.5 text-left text-sm",
                          "disabled:cursor-not-allowed disabled:opacity-50",
                          status === value ? "border-brand bg-brand-soft text-brand" : "hover:bg-muted",
                        )}
                      >
                        <span className="block font-medium">{text}</span>
                        <span className="block text-xs text-muted-foreground">{hint}</span>
                      </button>
                    ))}
                  </div>
                  {!approvalsIn && <p className="text-xs text-muted-foreground">{GATE_HINT}</p>}
                </div>
              )}

              {fields.map((f) => {
                // Artwork Copy Status sits in the Design box (owner, Dec 17).
                if (isCopyField(f.key)) return null;
                // SocMed Copy Status (owner, Dec 17): the same dropdown.
                if (isSocmedField(f.key))
                  return (
                    <div key={f.key} data-field={f.key} className={cn("space-y-2", errorField === f.key && errorRing)}>
                      <Label>{f.label}</Label>
                      {f.help_text && <p className="text-xs text-muted-foreground">{f.help_text}</p>}
                      <OptionSelect
                        label={f.label}
                        options={f.options}
                        highlight={[SOCMED_DONE]}
                        highlightNote="Needed before Scheduled or Published"
                        value={typeof values[f.key] === "string" ? (values[f.key] as string) : null}
                        onPick={(v) => {
                          if (v === null)
                            setValues((m) => {
                              const copy = { ...m };
                              delete copy[f.key];
                              return copy;
                            });
                          else set(f.key, v);
                          if (errorField === f.key) setErrorField(null);
                        }}
                      />
                    </div>
                  );
                // Approval fields (owner, Dec 17): chips, and a note for Go without approval.
                if (isApprovalField(f.key)) {
                  const a = approvalOf(f.key)!;
                  const v = values[f.key];
                  return (
                    <ApprovalPicker
                      key={f.key}
                      field={f}
                      value={typeof v === "string" ? v : null}
                      note={approvalNote[a.kind]}
                      invalid={errorField === f.key}
                      onValue={(next) => {
                        if (next === null)
                          setValues((m) => {
                            const copy = { ...m };
                            delete copy[f.key];
                            return copy;
                          });
                        else set(f.key, next);
                        if (errorField === f.key) setErrorField(null);
                      }}
                      onNote={(n) => setApprovalNote((m) => ({ ...m, [a.kind]: n }))}
                    />
                  );
                }
                const id = `${uid}-${f.key}`;
                const value = values[f.key];
                // Campaign is needed even for ideas (owner, Dec 16).
                const required = f.key === COLOR_FIELD || (f.required && !isIdea);
                // Connected fields (owner, Dec 16): only the options under the parent's answer.
                const options = optionsFor(f, f.depends_on ? values[f.depends_on] : undefined);
                const parentLabel = fields.find((x) => x.key === f.depends_on)?.label ?? "";
                const parentValue = f.depends_on ? values[f.depends_on] : undefined;
                const parentChosen = !!parentValue && !isNA(parentValue) && valueText(parentValue).trim() !== "";
                const na = isNA(value);
                // Descriptions of the chosen options (owner, Dec 16).
                const chosenHelp = (Array.isArray(value) ? value : value ? [value] : [])
                  .filter((o) => f.option_help[o])
                  .map((o) => ({ o, help: f.option_help[o]! }));
                return (
                  <Fragment key={f.key}>
                    <div
                      data-field={f.key}
                      aria-invalid={errorField === f.key || undefined}
                      className={cn("space-y-2", errorField === f.key && errorRing)}
                    >
                      <div className="flex items-center justify-between gap-3">
                        {label(f.label, id, required)}
                        {/* Not applicable (owner, Dec 16), where the field allows it. */}
                        {f.allow_na && (
                          <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                            <Checkbox
                              checked={na}
                              onCheckedChange={(c) =>
                                c === true
                                  ? set(f.key, NOT_APPLICABLE)
                                  : setValues((v) => {
                                      const next = { ...v };
                                      delete next[f.key];
                                      return next;
                                    })
                              }
                            />
                            Not applicable
                          </label>
                        )}
                      </div>
                      {f.help_text && <p className="text-xs text-muted-foreground">{f.help_text}</p>}
                      {na ? (
                        <p className="rounded-md border border-dashed px-3 py-2 text-sm text-muted-foreground">
                          Not applicable
                        </p>
                      ) : f.field_type === "long_text" ? (
                        <Textarea
                          id={id}
                          rows={3}
                          maxLength={5000}
                          value={typeof value === "string" ? value : ""}
                          onChange={(e) => set(f.key, e.target.value)}
                        />
                      ) : f.field_type === "multi_select" ? (
                        <div className="flex flex-wrap gap-2" role="group" aria-label={f.label}>
                          {f.depends_on && options.length === 0 && (
                            <p className="text-xs text-muted-foreground">
                              {parentChosen ? `No options under this ${parentLabel}.` : `Choose ${parentLabel} first.`}
                            </p>
                          )}
                          {options.map((o) => {
                            const list = Array.isArray(value) ? value : [];
                            const on = list.includes(o);
                            return (
                              <button
                                key={o}
                                type="button"
                                aria-pressed={on}
                                onClick={() => set(f.key, on ? list.filter((x) => x !== o) : [...list, o])}
                                className={cn(
                                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm",
                                  on
                                    ? "border-brand bg-brand-soft font-medium text-brand"
                                    : "text-muted-foreground hover:bg-muted",
                                )}
                              >
                                {f.key === "platforms" && <PlatformIcon name={o} size={14} />}
                                {o}
                              </button>
                            );
                          })}
                          {f.allow_other && (!f.depends_on || parentChosen) && (
                            <OtherInput
                              value={(Array.isArray(value) ? value : []).find(isOther) ?? null}
                              onChange={(other) => {
                                const rest = (Array.isArray(value) ? value : []).filter((x) => !isOther(x));
                                set(f.key, other === null ? rest : [...rest, other]);
                              }}
                              label={f.label}
                            />
                          )}
                        </div>
                      ) : f.field_type === "select" ? (
                        <div className="flex items-center gap-2">
                          {typeof value === "string" && f.option_colors[value] && (
                            <span
                              className="size-3 shrink-0 rounded-full"
                              style={{ backgroundColor: f.option_colors[value] }}
                            />
                          )}
                          <select
                            id={id}
                            value={typeof value === "string" ? (isOther(value) ? "__other__" : value) : ""}
                            onChange={(e) => set(f.key, e.target.value === "__other__" ? OTHER_PREFIX : e.target.value)}
                            // Connected fields wait for their parent, Other included (owner, Dec 28).
                            disabled={!!f.depends_on && (!parentChosen || (options.length === 0 && !f.allow_other))}
                            className="h-9 w-full min-w-0 rounded-md border bg-transparent px-3 text-sm"
                          >
                            <option value="">
                              {f.depends_on && !parentChosen ? `Choose ${parentLabel} first` : "—"}
                            </option>
                            {options.map((o) => (
                              <option key={o} value={o}>
                                {o}
                              </option>
                            ))}
                            {f.allow_other && (!f.depends_on || parentChosen) && (
                              <option value="__other__">Other…</option>
                            )}
                          </select>
                          {typeof value === "string" && isOther(value) && (
                            <Input
                              autoFocus
                              aria-label={`${f.label}: other`}
                              placeholder="Type your answer"
                              maxLength={150}
                              value={value.slice(OTHER_PREFIX.length)}
                              onChange={(e) => set(f.key, OTHER_PREFIX + e.target.value)}
                            />
                          )}
                        </div>
                      ) : (
                        <>
                          <Input
                            id={id}
                            type={f.field_type === "url" ? "url" : "text"}
                            maxLength={500}
                            list={f.field_type === "suggest" ? `${id}-list` : undefined}
                            placeholder={f.field_type === "url" ? "https://" : undefined}
                            value={typeof value === "string" ? value : ""}
                            onChange={(e) => set(f.key, e.target.value)}
                          />
                          {f.field_type === "suggest" && (
                            <datalist id={`${id}-list`}>
                              {(suggestions[f.key] ?? []).map((o) => (
                                <option key={o} value={o} />
                              ))}
                            </datalist>
                          )}
                        </>
                      )}
                      {!na && chosenHelp.length > 0 && (
                        <ul className="space-y-0.5 text-xs text-muted-foreground">
                          {chosenHelp.map((h) => (
                            <li key={h.o}>
                              <span className="font-medium text-foreground">{h.o}:</span> {h.help}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </Fragment>
                );
              })}

              {/* Design (owner, Dec 16): one design request per post, or a
              template the team uses themselves. */}
              <div className="space-y-3 rounded-lg border p-4">
                <p className="font-medium">Design</p>
                {copyField && (
                  <div className="space-y-2">
                    <Label>{copyField.label}</Label>
                    {copyField.help_text && <p className="text-xs text-muted-foreground">{copyField.help_text}</p>}
                    <OptionSelect
                      label={copyField.label}
                      options={copyField.options}
                      highlight={copyField.design_options}
                      highlightNote="Design requests can be filed at this stage"
                      value={typeof values[COPY_FIELD] === "string" ? (values[COPY_FIELD] as string) : null}
                      onPick={(v) =>
                        v === null
                          ? setValues((m) => {
                              const copy = { ...m };
                              delete copy[COPY_FIELD];
                              return copy;
                            })
                          : set(COPY_FIELD, v)
                      }
                    />
                  </div>
                )}
                {template ? (
                  <div className="space-y-2">
                    <p className="text-sm">
                      <span className="font-medium">Using a template.</span>{" "}
                      <span className="text-muted-foreground">Add the link to the design you made.</span>
                    </p>
                    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Template design status">
                      {(Object.keys(TEMPLATE_STATUS_LABELS) as TemplateStatus[]).map((st) => (
                        <button
                          key={st}
                          type="button"
                          role="radio"
                          aria-checked={templateStatus === st}
                          onClick={() => setTemplateStatus(st)}
                          className={cn(
                            "rounded-full border px-3 py-1 text-sm",
                            templateStatus === st
                              ? "border-brand bg-brand-soft font-medium text-brand"
                              : "text-muted-foreground hover:bg-muted",
                          )}
                        >
                          {TEMPLATE_STATUS_LABELS[st]}
                        </button>
                      ))}
                    </div>
                    {designLinks.map((l, i) => (
                      <div key={i} className="flex gap-2">
                        <Input
                          value={l}
                          type="url"
                          placeholder="https://"
                          aria-label={`Design link ${i + 1}`}
                          onChange={(e) => setDesignLinks((list) => list.map((x, j) => (j === i ? e.target.value : x)))}
                        />
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label="Remove link"
                          onClick={() =>
                            setDesignLinks((list) => (list.length === 1 ? [""] : list.filter((_, j) => j !== i)))
                          }
                        >
                          <XIcon />
                        </Button>
                      </div>
                    ))}
                    <div className="flex flex-wrap gap-2">
                      {designLinks.length < 5 && (
                        <Button variant="outline" size="sm" onClick={() => setDesignLinks((list) => [...list, ""])}>
                          <PlusIcon />
                          Add link
                        </Button>
                      )}
                      <Button variant="ghost" size="sm" onClick={() => setTemplate(false)}>
                        Don&apos;t use a template
                      </Button>
                    </div>
                  </div>
                ) : designId && design ? (
                  <div className="space-y-2 text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/admin/requests/${design.code}`}
                        className="font-mono font-medium text-brand hover:underline"
                        target="_blank"
                      >
                        {design.code}
                      </Link>
                      <StatusBadge status={design.status} />
                      <span className="text-muted-foreground">{design.title}</span>
                    </div>
                    {/* Who's on it (owner, Dec 17). */}
                    <div>
                      <span className="text-muted-foreground">
                        Assigned designer{design.designers.length > 1 ? "s" : ""}:{" "}
                      </span>
                      {design.designers.length ? design.designers.join(", ") : "Not assigned yet"}
                    </div>
                    <div>
                      <span className="text-muted-foreground">Output link/s: </span>
                      {design.links.length === 0 ? (
                        "Not yet available"
                      ) : (
                        <span className="inline-flex flex-wrap gap-x-3">
                          {design.links.map((l) => (
                            <a
                              key={l.url}
                              href={l.url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-brand hover:underline"
                            >
                              {l.label}
                              <ExternalLinkIcon className="size-3" />
                            </a>
                          ))}
                        </span>
                      )}
                    </div>
                    {designId !== post?.design_request_id && (
                      <p className="text-xs text-muted-foreground">Linked here; click Save to keep it.</p>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setDesignId(null);
                        setDesign(null);
                      }}
                    >
                      <XIcon />
                      Unlink request
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {post?.design_request_id && !designId && (
                      <p className="text-xs text-muted-foreground">
                        The request was unlinked; click Save to keep it that way.
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-2">
                      <Button disabled={!canFile || pending || opening} onClick={fileRequest}>
                        <FilePlus2Icon />
                        {opening ? "Opening…" : "File Design Request"}
                      </Button>
                      {/* Also waits for Artwork Copy Status (owner, Dec 17). */}
                      <Button
                        variant="outline"
                        disabled={!designOk}
                        onClick={() => {
                          setTemplate(true);
                          setTemplateStatus("not_started");
                        }}
                      >
                        Use template
                      </Button>
                      {!canFile && (
                        <span className="text-xs text-muted-foreground">
                          {!designOk ? designHint : isIdea ? "To file a request, give the entry a date first." : ""}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Input
                        value={linkCode}
                        onChange={(e) => setLinkCode(e.target.value)}
                        placeholder="MDR-26-0001"
                        className="w-40 font-mono"
                        aria-label="Request ID to link"
                      />
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={!linkCode.trim() || pending}
                        onClick={() =>
                          startTransition(async () => {
                            const result = await lookupRequest(linkCode, post?.id ?? null);
                            if (!result.ok) {
                              toast.error(result.error);
                              return;
                            }
                            setDesignId(result.id);
                            setDesign(result.design);
                            setLinkCode("");
                          })
                        }
                      >
                        <LinkIcon />
                        Link existing request
                      </Button>
                    </div>
                  </div>
                )}
              </div>

              <ContentBox postId={post?.id ?? null} content={content} onChange={setContent} />

              {/* Links to the live post, one per ticked platform except Google
                  Chat, after publishing (owner, Dec 17). */}
              {!isIdea && status === "published" && (
                <div className="space-y-3 rounded-lg border p-4">
                  <p className="font-medium">Post links (optional)</p>
                  {linkPlatforms(values).length === 0 && (
                    <p className="text-sm text-muted-foreground">
                      Tick a platform under Platforms to add the link to its post.
                    </p>
                  )}
                  {linkPlatforms(values).map((pl) => (
                    <div key={pl} className="flex min-w-0 items-center gap-2">
                      <span className="flex w-36 shrink-0 items-center gap-1.5 text-sm">
                        <PlatformIcon name={pl} size={14} />
                        <span className="truncate">{pl}</span>
                      </span>
                      <Input
                        value={platformLinks[pl] ?? ""}
                        placeholder="Paste the post link"
                        type="url"
                        aria-label={`${pl} post link`}
                        onChange={(e) => setPlatformLinks((m) => ({ ...m, [pl]: e.target.value }))}
                      />
                    </div>
                  ))}
                  {/* Links added before per-platform links (Dec 16). */}
                  {!!post?.published_links.length && (
                    <div className="space-y-2 border-t pt-3">
                      <p className="text-sm text-muted-foreground">Other links</p>
                      {links.map((l, i) => (
                        <div key={i} className="flex gap-2">
                          <Input
                            value={l}
                            placeholder="https://"
                            type="url"
                            aria-label={`Other link ${i + 1}`}
                            onChange={(e) => setLinks((list) => list.map((x, j) => (j === i ? e.target.value : x)))}
                          />
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label="Remove link"
                            onClick={() =>
                              setLinks((list) => (list.length === 1 ? [""] : list.filter((_, j) => j !== i)))
                            }
                          >
                            <XIcon />
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {post && (
            <details className="rounded-lg border p-4" onToggle={(e) => setActivityOpen(e.currentTarget.open)}>
              <summary className="flex cursor-pointer items-center gap-2 font-medium">
                <HistoryIcon className="size-4" />
                Activity
              </summary>
              <ol className="mt-3 space-y-2 text-sm">
                {activity === null && <li className="text-muted-foreground">Loading…</li>}
                {activity?.length === 0 && <li className="text-muted-foreground">No activity recorded yet.</li>}
                {activity?.map((a) => (
                  <li key={a.id}>
                    <span className="font-medium">{a.actor ?? "System"}</span> {activityText(a, fields)}
                    <span className="block text-xs text-muted-foreground">{formatDateTime(a.at)}</span>
                  </li>
                ))}
              </ol>
            </details>
          )}
        </div>

        {!editMode ? (
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={onClose}>
              Close
            </Button>
            {!frozen && (
              <Button onClick={() => setEditMode(true)}>
                <PencilIcon />
                Edit
              </Button>
            )}
          </DialogFooter>
        ) : (
          // Pinned to the bottom of the box (owner, Dec 18), so Save is always in
          // reach without scrolling down.
          <DialogFooter className="sticky -bottom-4 z-10 gap-2 bg-muted sm:justify-between">
            {post ? (
              confirmDelete ? (
                <div className="flex items-center gap-2">
                  <span className="text-sm">Delete this entry?</span>
                  <Button
                    variant="destructive"
                    size="sm"
                    disabled={pending}
                    onClick={() => act(() => deletePost(post.id), "Entry deleted")}
                  >
                    Delete
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => setConfirmDelete(false)}>
                    Keep
                  </Button>
                </div>
              ) : (
                <Button variant="ghost" className="text-destructive" onClick={() => setConfirmDelete(true)}>
                  <Trash2Icon />
                  Delete
                </Button>
              )
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <Button variant="outline" onClick={requestClose}>
                Cancel
              </Button>
              {/* Save lights up only once something changed (owner, Dec 16). */}
              <Button disabled={pending || !title.trim() || !dirty} onClick={() => save()}>
                {pending ? "Saving…" : "Save"}
              </Button>
            </div>
          </DialogFooter>
        )}
      </DialogContent>
      <Dialog open={leaving} onOpenChange={setLeaving}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{dirty ? "Leave without saving?" : "Close this entry?"}</DialogTitle>
            <DialogDescription>
              {dirty ? "Your changes to this entry haven't been saved." : "You haven't changed anything."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setLeaving(false)}>
              Continue editing
            </Button>
            <Button variant="destructive" onClick={onClose}>
              Leave
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Dialog>
  );
}

// "Other: ___" for choices (owner, Dec 16): a chip that opens a text box.
function OtherInput({
  value,
  onChange,
  label,
}: {
  value: string | null;
  onChange: (value: string | null) => void;
  label: string;
}) {
  const on = value !== null;
  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        aria-pressed={on}
        onClick={() => onChange(on ? null : OTHER_PREFIX)}
        className={cn(
          "rounded-full border px-3 py-1 text-sm",
          on ? "border-brand bg-brand-soft font-medium text-brand" : "text-muted-foreground hover:bg-muted",
        )}
      >
        Other
      </button>
      {on && (
        <Input
          autoFocus
          aria-label={`${label}: other`}
          placeholder="Type your answer"
          maxLength={150}
          className="h-8 w-44"
          value={value!.slice(OTHER_PREFIX.length)}
          onChange={(e) => onChange(OTHER_PREFIX + e.target.value)}
        />
      )}
    </span>
  );
}

// The read-only post details (owner, Dec 17): what the form holds, without inputs.
function PostView({
  frozen,
  post,
  fields,
  blocked,
  status,
  pending,
  onStatus,
  platformLinks,
  onLinkSaved,
  current,
  approvalNote,
  approvalsIn,
  onApprovalSaved,
  copyField,
  designOk,
  designHint,
  canFile,
  onFileRequest,
  onUseTemplate,
  onCopySaved,
  content,
  onContentChange,
}: {
  frozen: boolean;
  post: PlannerPost;
  fields: PlannerField[];
  blocked: string[];
  status: Exclude<PostStatus, "idea">;
  pending: boolean;
  onStatus: (status: Exclude<PostStatus, "idea">) => void;
  platformLinks: Record<string, string>;
  onLinkSaved: (platform: string, url: string) => void;
  current: Record<string, FieldValue>;
  approvalNote: Record<ApprovalKind, string>;
  approvalsIn: boolean;
  onApprovalSaved: (kind: ApprovalKind, value: string | null, note: string) => void;
  copyField: PlannerField | undefined;
  designOk: boolean;
  designHint: string;
  canFile: boolean;
  onFileRequest: () => void;
  onUseTemplate: () => void;
  onCopySaved: (value: string | null, key?: string) => void;
  content: PostContent | null;
  onContentChange: (content: PostContent | null) => void;
}) {
  const row = (label: string, body: React.ReactNode) => (
    <div className="grid min-w-0 gap-1 sm:grid-cols-[10rem_1fr] sm:gap-3">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-sm break-words">{body}</dd>
    </div>
  );
  const none = <span className="text-muted-foreground">—</span>;
  // A status field's answer as text with its dot, when the post is read-only.
  const stageText = (v: FieldValue | undefined) =>
    typeof v === "string" && v ? (
      <span className="inline-flex items-center gap-2">
        <span className="size-2 shrink-0 rounded-full bg-emerald-500" />
        {v}
      </span>
    ) : (
      none
    );
  const linkList = (list: string[]) =>
    list.length === 0 ? (
      "Not yet available"
    ) : (
      <span className="flex flex-wrap gap-x-3 gap-y-1">
        {list.map((l, i) => (
          <a
            key={l + i}
            href={l}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-w-0 items-center gap-1 break-all text-brand hover:underline"
          >
            {list.length === 1 ? "Open link" : `Link ${i + 1}`}
            <ExternalLinkIcon className="size-3 shrink-0" />
          </a>
        ))}
      </span>
    );

  const design = post.design;
  return (
    <>
      <dl className="space-y-3">
        {row(
          "Date to publish",
          post.publish_date ? (
            <>
              {format(parseISO(post.publish_date), "EEE, MMM d, yyyy")}
              {post.publish_time ? (
                ` · ${timeText(post.publish_time)}`
              ) : (
                // No release time yet (owner, Dec 17).
                <span className="text-muted-foreground italic"> · (time not set)</span>
              )}
            </>
          ) : (
            "No date yet (in Ideas)"
          ),
        )}
        {post.status !== "idea" &&
          row(
            "Status",
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Status">
              {STATUS_CHOICES.map(([value, text, hint]) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={status === value}
                  title={(value === "scheduled" || value === "published") && !approvalsIn ? GATE_HINT : hint}
                  disabled={
                    pending || ((value === "scheduled" || value === "published") && !approvalsIn && status !== value)
                  }
                  onClick={() => status !== value && onStatus(value)}
                  className={cn(
                    "rounded-full border px-3 py-1 text-sm disabled:cursor-not-allowed disabled:opacity-50",
                    status === value
                      ? "border-brand bg-brand-soft font-medium text-brand"
                      : "text-muted-foreground hover:bg-muted",
                  )}
                >
                  {text}
                </button>
              ))}
              {!approvalsIn && <p className="w-full text-xs text-muted-foreground">{GATE_HINT}</p>}
            </div>,
          )}
        {fields.map((f) => (
          <Fragment key={f.key}>
            {(() => {
              if (isCopyField(f.key)) return null;
              // SocMed Copy Status (owner, Dec 17): one click saves, like Artwork Copy Status.
              if (isSocmedField(f.key))
                return (
                  <div>
                    {row(
                      f.label,
                      frozen ? (
                        stageText(current[f.key])
                      ) : (
                        <CopyStatusRow
                          postId={post.id}
                          field={f}
                          fieldKey={SOCMED_FIELD}
                          value={typeof current[f.key] === "string" ? (current[f.key] as string) : null}
                          onSaved={(v) => onCopySaved(v, SOCMED_FIELD)}
                        />
                      ),
                    )}
                  </div>
                );
              // Approvals (owner, Dec 17): one click saves; current answers, not the saved snapshot.
              if (isApprovalField(f.key)) {
                const a = approvalOf(f.key)!;
                const v = current[f.key];
                return (
                  <div>
                    {row(
                      f.label,
                      frozen ? (
                        <span className="space-y-0.5">
                          <span className="block">
                            {v === NOT_APPLICABLE ? "Not applicable" : typeof v === "string" && v ? v : none}
                          </span>
                          {v === GO_WITHOUT && approvalNote[a.kind] && (
                            <span className="block text-xs text-muted-foreground">Note: {approvalNote[a.kind]}</span>
                          )}
                        </span>
                      ) : (
                        <ApprovalRow
                          postId={post.id}
                          field={f}
                          kind={a.kind}
                          value={typeof v === "string" ? v : null}
                          note={approvalNote[a.kind]}
                          locked={status === "scheduled" || status === "published"}
                          onSaved={(next, n) => onApprovalSaved(a.kind, next, n)}
                        />
                      ),
                    )}
                  </div>
                );
              }
              const value = post.fields[f.key];
              if (isEmptyValue(value)) return <div key={f.key}>{row(f.label, none)}</div>;
              if (isNA(value)) return <div key={f.key}>{row(f.label, "Not applicable")}</div>;
              const list = Array.isArray(value) ? value : [value!];
              return (
                <div key={f.key}>
                  {row(
                    f.label,
                    f.field_type === "url" ? (
                      linkList(list)
                    ) : f.key === "platforms" ? (
                      <span className="flex flex-wrap gap-1.5">
                        {sortPlatforms(list).map((o) => (
                          <span key={o} className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5">
                            <PlatformIcon name={o} size={14} />
                            {o}
                          </span>
                        ))}
                      </span>
                    ) : f.field_type === "long_text" ? (
                      <span className="whitespace-pre-wrap">{valueText(value)}</span>
                    ) : (
                      <span className="inline-flex flex-wrap items-center gap-1.5">
                        {typeof value === "string" && f.option_colors[value] && (
                          <span
                            className="size-3 shrink-0 rounded-full"
                            style={{ backgroundColor: f.option_colors[value] }}
                          />
                        )}
                        {valueText(value)}
                      </span>
                    ),
                  )}
                </div>
              );
            })()}
          </Fragment>
        ))}
      </dl>
      {blocked.length > 0 && (
        <p className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
          This date is greyed out on the calendar ({blocked.join(", ")}).
        </p>
      )}

      <div className="space-y-3 rounded-lg border p-4">
        <p className="font-medium">Design</p>
        <dl className="space-y-3">
          {copyField &&
            row(
              copyField.label,
              frozen ? (
                stageText(current[COPY_FIELD])
              ) : (
                <CopyStatusRow
                  postId={post.id}
                  field={copyField}
                  value={typeof current[COPY_FIELD] === "string" ? (current[COPY_FIELD] as string) : null}
                  onSaved={onCopySaved}
                />
              ),
            )}
          {post.design_template ? (
            <>
              {row("Design", "Using a template")}
              {row("Template status", TEMPLATE_STATUS_LABELS[post.template_status ?? "not_started"])}
              {row("Design link/s", linkList(post.design_links))}
            </>
          ) : design ? (
            <>
              {row(
                "Design request",
                <span className="inline-flex flex-wrap items-center gap-2">
                  <Link
                    href={`/admin/requests/${design.code}`}
                    className="font-mono font-medium text-brand hover:underline"
                    target="_blank"
                  >
                    {design.code}
                  </Link>
                  <StatusBadge status={design.status} />
                  <span className="text-muted-foreground">{design.title}</span>
                </span>,
              )}
              {row(
                `Assigned designer${design.designers.length > 1 ? "s" : ""}`,
                design.designers.length ? design.designers.join(", ") : "Not assigned yet",
              )}
              {row(
                "Output link/s",
                design.links.length === 0 ? (
                  "Not yet available"
                ) : (
                  <span className="flex flex-wrap gap-x-3 gap-y-1">
                    {design.links.map((l) => (
                      <a
                        key={l.url}
                        href={l.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-brand hover:underline"
                      >
                        {l.label}
                        <ExternalLinkIcon className="size-3 shrink-0" />
                      </a>
                    ))}
                  </span>
                ),
              )}
            </>
          ) : (
            row(
              "Design",
              // The two buttons open up at the stages ticked in Settings (owner, Dec 17).
              <div className="space-y-2">
                <span className="text-muted-foreground">No design request or template yet</span>
                {!frozen && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button size="sm" disabled={!canFile} onClick={onFileRequest}>
                      <FilePlus2Icon />
                      File Design Request
                    </Button>
                    <Button size="sm" variant="outline" disabled={!designOk} onClick={onUseTemplate}>
                      Use template
                    </Button>
                  </div>
                )}
                {!frozen && !designOk && <p className="text-xs text-muted-foreground">{designHint}</p>}
                {!frozen && designOk && !canFile && (
                  <p className="text-xs text-muted-foreground">To file a request, give the entry a date first.</p>
                )}
              </div>,
            )
          )}
        </dl>
      </div>

      <ContentBox postId={post.id} content={content} onChange={onContentChange} />

      {/* Post links (owner, Dec 17): once published, a box per ticked
          platform (not Google Chat), saved one at a time with the check. */}
      {status === "published" && (
        <div className="space-y-3 rounded-lg border p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="font-medium">
              Post links <span className="text-sm font-normal text-muted-foreground">(optional)</span>
            </p>
            {/* Copy every saved link at once (owner, Dec 17): "LinkedIn - link", a blank line between. */}
            {(() => {
              const lines = [
                ...linkPlatforms(post.fields)
                  .filter((pl) => platformLinks[pl])
                  .map((pl) => `${pl} - ${platformLinks[pl]}`),
                ...post.published_links.map((l) => `Other - ${l}`),
              ];
              return lines.length > 0 ? (
                <CopyButton text={lines.join("\n\n")} label="Copy all links" what="All post links" withText />
              ) : null;
            })()}
          </div>
          {linkPlatforms(post.fields).length === 0 && (
            <p className="text-sm text-muted-foreground">
              Tick a platform under Platforms (click the pencil) to add the link to its post.
            </p>
          )}
          {linkPlatforms(post.fields).map((pl) => (
            <PlatformLinkRow
              key={pl}
              postId={post.id}
              platform={pl}
              saved={platformLinks[pl] ?? ""}
              onSaved={(url) => onLinkSaved(pl, url)}
            />
          ))}
          {post.published_links.length > 0 && (
            <div className="border-t pt-3 text-sm">
              <span className="text-muted-foreground">Other links: </span>
              {linkList(post.published_links)}
            </div>
          )}
        </div>
      )}
    </>
  );
}

// One platform's post link in the details: paste, then the check saves it.
function PlatformLinkRow({
  postId,
  platform,
  saved,
  onSaved,
}: {
  postId: string;
  platform: string;
  saved: string;
  onSaved: (url: string) => void;
}) {
  const [editing, setEditing] = useState(!saved);
  const [text, setText] = useState(saved);
  const [pending, startTransition] = useTransition();
  const changed = text.trim() !== saved;
  // Shows straight away; switches back if the save fails (owner, Dec 17).
  const save = () => {
    const url = text.trim();
    if (url && !/^https?:\/\/\S+$/i.test(url)) {
      toast.error("The link must start with http:// or https://.");
      return;
    }
    const before = saved;
    onSaved(url);
    setEditing(!url);
    startTransition(async () => {
      const result = await setPlatformLink(postId, platform, url);
      if (!result.ok) {
        onSaved(before);
        setText(url);
        setEditing(true);
        toast.error(result.error);
      }
    });
  };
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 sm:flex-nowrap">
      <span className="flex w-36 shrink-0 items-center gap-1.5 text-sm">
        <PlatformIcon name={platform} size={14} />
        <span className="truncate">{platform}</span>
      </span>
      {editing ? (
        <div className="flex min-w-0 flex-1 items-center gap-1">
          <Input
            value={text}
            type="url"
            placeholder="Paste the post link"
            aria-label={`${platform} post link`}
            disabled={pending}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && changed) {
                e.preventDefault();
                save();
              }
            }}
          />
          <Button
            size="icon"
            variant={changed ? "default" : "ghost"}
            aria-label={`Save the ${platform} link`}
            title="Save"
            disabled={pending || !changed}
            onClick={save}
          >
            <CheckIcon />
          </Button>
          {saved && (
            <Button
              size="icon"
              variant="ghost"
              aria-label="Cancel"
              title="Cancel"
              disabled={pending}
              onClick={() => {
                setText(saved);
                setEditing(false);
              }}
            >
              <XIcon />
            </Button>
          )}
        </div>
      ) : (
        <div className="flex min-w-0 flex-1 items-center gap-1">
          <a
            href={saved}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-w-0 items-center gap-1 text-sm text-brand hover:underline"
          >
            <span className="truncate">{saved}</span>
            <ExternalLinkIcon className="size-3 shrink-0" />
          </a>
          <CopyButton text={saved} label={`Copy the ${platform} link`} what={`${platform} link`} className="ml-auto" />
          <Button
            size="icon"
            variant="ghost"
            className="shrink-0"
            aria-label={`Edit the ${platform} link`}
            title="Edit link"
            onClick={() => setEditing(true)}
          >
            <PencilIcon />
          </Button>
        </div>
      )}
    </div>
  );
}

// Copy to the clipboard (owner, Dec 17): the icon turns into a tick for a moment.
function CopyButton({
  text,
  label,
  what,
  withText = false,
  className,
}: {
  text: string;
  label: string;
  what: string;
  withText?: boolean;
  className?: string;
}) {
  const [done, setDone] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setDone(true);
      toast.success(`${what} copied`);
      setTimeout(() => setDone(false), 1500);
    } catch {
      toast.error("Couldn't copy. Please select the text and copy it instead.");
    }
  }
  return withText ? (
    <Button size="sm" variant="outline" className={cn("shrink-0", className)} onClick={copy}>
      {done ? <CheckIcon /> : <CopyIcon />}
      {done ? "Copied" : "Copy all"}
    </Button>
  ) : (
    <Button
      size="icon"
      variant="ghost"
      className={cn("shrink-0", className)}
      aria-label={label}
      title="Copy link"
      onClick={copy}
    >
      {done ? <CheckIcon /> : <CopyIcon />}
    </Button>
  );
}

// An approval in the form (owner, Dec 17): the field's options as chips
// (click the picked one again to clear it), and a note for Go without approval.
function ApprovalPicker({
  field,
  value,
  note,
  invalid,
  onValue,
  onNote,
}: {
  field: PlannerField;
  value: string | null;
  note: string;
  invalid: boolean;
  onValue: (v: string | null) => void;
  onNote: (n: string) => void;
}) {
  return (
    <div data-field={field.key} className={cn("space-y-2", invalid && errorRing)}>
      <Label>{field.label}</Label>
      {field.help_text && <p className="text-xs text-muted-foreground">{field.help_text}</p>}
      <ApprovalChips options={field.options} allowNa={field.allow_na} value={value} onPick={onValue} />
      {value === GO_WITHOUT && (
        <Input
          value={note}
          maxLength={500}
          autoFocus
          placeholder="Why go without approval? (required)"
          aria-label={`${field.label}: note`}
          onChange={(e) => onNote(e.target.value)}
        />
      )}
    </div>
  );
}

function ApprovalChips({
  options,
  allowNa,
  value,
  onPick,
  disabled,
}: {
  options: string[];
  allowNa?: boolean;
  value: string | null;
  onPick: (v: string | null) => void;
  disabled?: (v: string) => boolean;
}) {
  // An answer whose option was since removed in Settings still shows.
  // Not applicable comes last where the field allows it (owner, Dec 17).
  const all = allowNa ? [...options, NOT_APPLICABLE] : options;
  const list = value && !all.includes(value) ? [...all, value] : all;
  return (
    <div className="flex flex-wrap gap-1.5" role="radiogroup">
      {list.map((v) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={value === v}
          title={value === v ? "Click again to clear" : undefined}
          disabled={disabled?.(v)}
          onClick={() => onPick(value === v ? null : v)}
          className={cn(
            "rounded-full border px-3 py-1 text-sm disabled:cursor-not-allowed disabled:opacity-50",
            value === v
              ? v === APPROVED
                ? "border-emerald-600 bg-emerald-50 font-medium text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200"
                : v === GO_WITHOUT
                  ? "border-amber-600 bg-amber-50 font-medium text-amber-800 dark:bg-amber-900/40 dark:text-amber-200"
                  : v === NOT_APPLICABLE
                    ? "border-slate-500 bg-slate-100 font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    : "border-brand bg-brand-soft font-medium text-brand"
              : "text-muted-foreground hover:bg-muted",
          )}
        >
          {v === NOT_APPLICABLE ? "Not applicable" : v}
        </button>
      ))}
    </div>
  );
}

// An approval in the post details (owner, Dec 17): one click saves it (click
// the picked one again to clear it); Go without approval asks for the note
// first, saved with the check.
function ApprovalRow({
  postId,
  field,
  kind,
  value,
  note,
  locked,
  onSaved,
}: {
  postId: string;
  field: PlannerField;
  kind: ApprovalKind;
  value: string | null;
  note: string;
  locked: boolean;
  onSaved: (value: string | null, note: string) => void;
}) {
  const [drafting, setDrafting] = useState(false);
  const [text, setText] = useState(note);
  const [pending, startTransition] = useTransition();
  // Shows straight away; switches back if the save fails (owner, Dec 17).
  const save = (v: string | null, n: string) => {
    const before = { value, note };
    onSaved(v, v === GO_WITHOUT ? n.trim() : "");
    setDrafting(false);
    startTransition(async () => {
      const result = await setApproval(postId, kind, v, n);
      if (!result.ok) {
        onSaved(before.value, before.note);
        toast.error(result.error);
      }
    });
  };
  return (
    <div className="space-y-2">
      {!value && !drafting && <p className="text-xs text-muted-foreground">Not set yet.</p>}
      <ApprovalChips
        options={field.options}
        allowNa={field.allow_na}
        value={drafting ? GO_WITHOUT : value}
        // On a Scheduled / Published post, only choices that keep it allowed
        // (and the picked one can't be cleared).
        disabled={(v) => pending || (locked && (!approvalOk(v) || v === value))}
        onPick={(v) => {
          if (drafting) {
            setDrafting(false);
            if (v === null || v === value) return;
          }
          if (v === GO_WITHOUT) {
            setText(value === GO_WITHOUT ? note : "");
            setDrafting(true);
          } else if (v !== value) save(v, "");
        }}
      />
      {drafting ? (
        <div className="flex min-w-0 items-center gap-1">
          <Input
            value={text}
            maxLength={500}
            autoFocus
            disabled={pending}
            placeholder="Why go without approval? (required)"
            aria-label={`${field.label}: note`}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && text.trim()) {
                e.preventDefault();
                save(GO_WITHOUT, text);
              }
            }}
          />
          <Button
            size="icon"
            aria-label="Save"
            title="Save"
            disabled={pending || !text.trim()}
            onClick={() => save(GO_WITHOUT, text)}
          >
            <CheckIcon />
          </Button>
          <Button size="icon" variant="ghost" aria-label="Cancel" title="Cancel" onClick={() => setDrafting(false)}>
            <XIcon />
          </Button>
        </div>
      ) : (
        value === GO_WITHOUT &&
        note && (
          <p className="text-sm">
            <span className="text-muted-foreground">Note: </span>
            {note}
            <button
              type="button"
              className="ml-2 text-xs text-brand hover:underline"
              onClick={() => {
                setText(note);
                setDrafting(true);
              }}
            >
              Edit note
            </button>
          </p>
        )
      )}
    </div>
  );
}

// A compact dropdown for a field (owner, Dec 17: chips looked cluttered).
// Options in `highlight` (stages that allow a design request) keep a green dot,
// in the list and on the button; "Clear" empties it.
function OptionSelect({
  options,
  highlight = [],
  highlightNote,
  value,
  onPick,
  disabled,
  label,
}: {
  options: string[];
  highlight?: string[];
  highlightNote?: string;
  value: string | null;
  onPick: (v: string | null) => void;
  disabled?: boolean;
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const list = value && !options.includes(value) ? [...options, value] : options;
  const dot = (v: string) =>
    highlight.includes(v) ? (
      <span className="size-2 shrink-0 rounded-full bg-emerald-500" aria-label="Design requests allowed" />
    ) : (
      <span className="size-2 shrink-0" aria-hidden />
    );
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          aria-label={label}
          className="inline-flex h-9 w-full max-w-xs min-w-0 items-center gap-2 rounded-md border bg-transparent px-3 text-left text-sm disabled:cursor-not-allowed disabled:opacity-50"
        >
          {value ? dot(value) : null}
          <span className={cn("min-w-0 flex-1 truncate", !value && "text-muted-foreground")}>
            {value ?? "Not set yet"}
          </span>
          <ChevronDownIcon className="size-4 shrink-0 text-muted-foreground" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 p-1">
        <div role="listbox" aria-label={label}>
          {list.map((v) => (
            <button
              key={v}
              type="button"
              role="option"
              aria-selected={value === v}
              onClick={() => {
                setOpen(false);
                if (v !== value) onPick(v);
              }}
              className={cn(
                "flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm hover:bg-muted",
                value === v && "bg-brand-soft font-medium text-brand",
              )}
            >
              {dot(v)}
              <span className="flex-1">{v}</span>
              {value === v && <CheckIcon className="size-4" />}
            </button>
          ))}
          {value && (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onPick(null);
              }}
              className="mt-1 flex w-full items-center gap-2 rounded border-t px-2 py-1.5 text-left text-xs text-muted-foreground hover:bg-muted"
            >
              <span className="size-2 shrink-0" aria-hidden />
              Clear
            </button>
          )}
          {highlightNote && (
            <p className="flex items-center gap-2 border-t px-2 pt-2 pb-1 text-xs text-muted-foreground">
              <span className="size-2 shrink-0 rounded-full bg-emerald-500" aria-hidden />
              {highlightNote}
            </p>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

// Artwork Copy Status in the post details (owner, Dec 17): one click saves it;
// it shows straight away and switches back if the save fails.
// Also SocMed Copy Status (owner, Dec 17), highlighting Approved.
function CopyStatusRow({
  postId,
  field,
  fieldKey = COPY_FIELD,
  value,
  onSaved,
}: {
  postId: string;
  field: PlannerField;
  fieldKey?: typeof COPY_FIELD | typeof SOCMED_FIELD;
  value: string | null;
  onSaved: (value: string | null) => void;
}) {
  const [pending, startTransition] = useTransition();
  const socmed = fieldKey === SOCMED_FIELD;
  return (
    <div className="space-y-1.5">
      <OptionSelect
        label={field.label}
        options={field.options}
        highlight={socmed ? [SOCMED_DONE] : field.design_options}
        highlightNote={socmed ? "Needed before Scheduled or Published" : "Design requests can be filed at this stage"}
        value={value}
        disabled={pending}
        onPick={(v) => {
          const before = value;
          onSaved(v);
          startTransition(async () => {
            const result = await setCopyStatus(postId, v, fieldKey);
            if (!result.ok) {
              onSaved(before);
              toast.error(result.error);
            }
          });
        }}
      />
    </div>
  );
}
