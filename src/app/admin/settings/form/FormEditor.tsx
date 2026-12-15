"use client";

import {
  ChevronDownIcon,
  EyeIcon,
  EyeOffIcon,
  GripVerticalIcon,
  InfoIcon,
  ListIcon,
  LockIcon,
  PencilIcon,
  PlusIcon,
  StarIcon,
  Trash2Icon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { faqPlainText } from "@/lib/faq-format";
import { type FixedField, type FixedFields, type FixedSection, FIXED_KEYS } from "@/lib/requests/fixed-fields";
import { type FormQuestion, type QuestionSection, SECTION_TITLES } from "@/lib/requests/schema";
import { cn } from "@/lib/utils";
import { deleteQuestion, reorderQuestions, setQuestionActive } from "./actions";
import { FIELD_TYPE_LABELS } from "./field-types";
import { FixedFieldDialog, type EditorTeam } from "./FixedFieldDialog";
import { PreviewDialog } from "./PreviewDialog";
import { QuestionDialog } from "./QuestionDialog";
import { TypesDialog } from "./TypesDialog";

export type EditorQuestion = FormQuestion & { active: boolean; answers: number };
export type EditorType = { id: string; name: string; active: boolean };

// The form's cards in order. Some hold only fixed fields; a type's own
// questions come after "Type of Design Request".
type Card = QuestionSection | "requester" | "type" | "acknowledgement";
const CARDS: Card[] = ["requester", "overview", "type", "audience", "common", "timeline", "acknowledgement"];
const CARD_TITLES: Record<Card, string> = {
  requester: "Requester and Approval",
  type: "Type of Design Request",
  acknowledgement: "Requester Acknowledgement",
  ...SECTION_TITLES,
};
const isQuestionSection = (c: string): c is QuestionSection =>
  c === "overview" || c === "audience" || c === "common" || c === "timeline";

// "card:overview" or "type:<id>".
type GroupKey = string;

const REMINDERS = [
  "Questions that already have answers can't be deleted, only hidden. Old requests keep their answers.",
  "Renaming a question keeps the answers already given; old requests show the name they were filed with.",
  "A question's response type can't change once it has answers. Hide it and add a new question instead.",
  "Renaming an Output Needed option keeps its tier in Hub settings → Tiers.",
  "Changes go live on the form as soon as you save. Use Preview to check first.",
];

export function FormEditor({
  types,
  questions,
  fixed,
  teams,
}: {
  types: EditorType[];
  questions: EditorQuestion[];
  fixed: FixedFields;
  teams: EditorTeam[];
}) {
  const router = useRouter();
  const [group, setGroup] = useState<GroupKey>("card:requester");
  const [editing, setEditing] = useState<EditorQuestion | "new" | null>(null);
  const [editingFixed, setEditingFixed] = useState<FixedField | null>(null);
  const [deleting, setDeleting] = useState<EditorQuestion | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [managingTypes, setManagingTypes] = useState(false);
  const [showHidden, setShowHidden] = useState(false);
  const [pending, startTransition] = useTransition();

  const [kind, groupId] = group.split(":") as ["card" | "type", string];
  const currentType = kind === "type" ? types.find((t) => t.id === groupId) : undefined;
  const section = kind === "card" && isQuestionSection(groupId) ? groupId : null;
  // Fixed-only cards have no questions of their own.
  const canAdd = kind === "type" || section !== null;
  const inGroup = questions.filter((q) =>
    kind === "type" ? q.requestTypeId === groupId : section !== null && q.requestTypeId === "" && q.section === section,
  );
  const visible = inGroup.filter((q) => q.active);
  const hidden = inGroup.filter((q) => !q.active);
  const fixedHere = kind === "card" ? FIXED_KEYS.map((k) => fixed[k]).filter((f) => f.section === groupId) : [];
  const groupTitle = kind === "type" ? (currentType?.name ?? "") : CARD_TITLES[groupId as Card];

  // While dragging (and until the saved order comes back), the list follows
  // this order instead of the server's. Only questions on the form move.
  const [order, setOrder] = useState<string[] | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const byId = new Map(visible.map((q) => [q.id, q]));
  const items = order ? order.map((id) => byId.get(id)).filter((q): q is EditorQuestion => !!q) : visible;

  function pick(key: GroupKey) {
    setGroup(key);
    setShowHidden(false);
  }

  function run(
    action: () => Promise<{ ok: true } | { ok: false; error: string }>,
    success: string,
    after?: () => void,
  ) {
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(success);
      after?.();
      router.refresh();
    });
  }

  function saveOrder(ids: string[]) {
    if (ids.join() === visible.map((q) => q.id).join()) {
      setOrder(null);
      return;
    }
    setOrder(ids);
    startTransition(async () => {
      const result = await reorderQuestions(ids);
      if (!result.ok) toast.error(result.error);
      startTransition(() => {
        router.refresh();
        setOrder(null);
      });
    });
  }

  function moveTo(ids: string[], id: string, index: number) {
    const rest = ids.filter((x) => x !== id);
    rest.splice(Math.max(0, Math.min(index, rest.length)), 0, id);
    return rest;
  }

  // Drag by the grip: mouse, pen or touch (pointer events, no library).
  function startDrag(e: React.PointerEvent, id: string) {
    if (pending || e.button !== 0) return;
    e.preventDefault();
    let ids = items.map((q) => q.id);
    setDragging(id);
    setOrder(ids);

    function onMove(ev: PointerEvent) {
      if (!listRef.current) return;
      const rows = [...listRef.current.querySelectorAll<HTMLElement>("li[data-id]")].filter(
        (row) => row.dataset.id !== id,
      );
      const index = rows.filter((row) => {
        const r = row.getBoundingClientRect();
        return ev.clientY > r.top + r.height / 2;
      }).length;
      const next = moveTo(ids, id, index);
      if (next.join() !== ids.join()) {
        ids = next;
        setOrder(next);
      }
    }
    function onEnd() {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onEnd);
      window.removeEventListener("pointercancel", onEnd);
      setDragging(null);
      saveOrder(ids);
    }
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onEnd);
    window.addEventListener("pointercancel", onEnd);
  }

  // Keyboard: focus the grip and press the up or down arrow.
  function nudge(e: React.KeyboardEvent, index: number) {
    const by = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
    if (!by || pending) return;
    e.preventDefault();
    const ids = items.map((q) => q.id);
    if (index + by < 0 || index + by >= ids.length) return;
    saveOrder(moveTo(ids, ids[index]!, index + by));
  }

  function questionRow(q: EditorQuestion, i: number | null) {
    return (
      <li
        key={q.id}
        data-id={q.active ? q.id : undefined}
        className={cn(
          "flex items-start gap-2 p-4 pl-2 transition-colors",
          dragging === q.id && "relative z-10 rounded-lg bg-brand-soft/60 shadow-md",
        )}
      >
        {i !== null ? (
          <>
            <button
              type="button"
              aria-label={`Reorder "${q.label}" (drag, or use the up and down arrow keys)`}
              title="Drag to reorder"
              onPointerDown={(e) => startDrag(e, q.id)}
              onKeyDown={(e) => nudge(e, i)}
              className={cn(
                "-my-1 shrink-0 touch-none rounded-md p-1 text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50",
                dragging === q.id ? "cursor-grabbing" : "cursor-grab",
              )}
            >
              <GripVerticalIcon className="size-5" />
            </button>
            <span className="mt-0.5 w-5 shrink-0 text-right text-sm text-muted-foreground">{i + 1}.</span>
          </>
        ) : (
          <span className="w-12 shrink-0" />
        )}
        <div className="min-w-0 flex-1 space-y-1.5 select-none">
          <p className={cn("font-medium", !q.active && "text-muted-foreground")}>
            {q.isOutputNeeded && (
              <StarIcon
                className="mr-1 inline size-4 fill-amber-400 align-text-bottom text-amber-500"
                aria-label="Output Needed"
              />
            )}
            {q.label}
            {!q.required && <span className="font-normal text-muted-foreground"> (optional)</span>}
          </p>
          {q.helpText && <p className="line-clamp-1 text-sm text-muted-foreground">{q.helpText}</p>}
          <div className="flex flex-wrap gap-1.5">
            <Badge variant="outline">{FIELD_TYPE_LABELS[q.fieldType]}</Badge>
            {q.options.length > 0 && (
              <Badge variant="outline">
                {q.options.length} option{q.options.length === 1 ? "" : "s"}
                {q.allowOther && " + Other"}
              </Badge>
            )}
            {q.allowNa && <Badge variant="outline">Not applicable allowed</Badge>}
            {q.isOutputNeeded && <Badge variant="outline">Output Needed</Badge>}
            {q.answers > 0 && (
              <Badge variant="secondary">
                {q.answers} answer{q.answers === 1 ? "" : "s"}
              </Badge>
            )}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Button variant="ghost" size="icon-sm" aria-label={`Edit "${q.label}"`} onClick={() => setEditing(q)}>
            <PencilIcon />
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={pending}
            onClick={() =>
              run(
                () => setQuestionActive(q.id, !q.active),
                q.active ? "The question is hidden from the form" : "The question is back on the form",
              )
            }
          >
            {q.active ? <EyeOffIcon /> : <EyeIcon />}
            {q.active ? "Hide" : "Show"}
          </Button>
          {q.answers === 0 ? (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Delete "${q.label}"`}
              title="Delete (no answers yet)"
              onClick={() => setDeleting(q)}
              className="text-destructive hover:text-destructive"
            >
              <Trash2Icon />
            </Button>
          ) : (
            // Not a button: it only explains why there's no delete.
            <span
              className="inline-flex size-8 cursor-help items-center justify-center text-muted-foreground/40"
              title="Has answers, so it can only be hidden"
              aria-label="Has answers, so it can only be hidden"
              role="img"
            >
              <Trash2Icon className="size-4" />
            </span>
          )}
        </div>
      </li>
    );
  }

  return (
    <div className="space-y-6">
      <section className="space-y-2 rounded-xl border border-brand/30 bg-brand-soft/40 p-4 text-sm">
        <h2 className="flex items-center gap-2 font-semibold">
          <InfoIcon className="size-4 text-brand" />
          Before you edit
        </h2>
        <ul className="space-y-1.5">
          {REMINDERS.map((r) => (
            <li key={r} className="flex gap-2">
              <span className="mt-2 size-1.5 shrink-0 rounded-full bg-brand" aria-hidden />
              <span>{r}</span>
            </li>
          ))}
        </ul>
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-muted-foreground">
          <span>
            <StarIcon className="mr-1 inline size-4 fill-amber-400 align-text-bottom text-amber-500" />
            Output Needed: fills the pipeline column and sets the tier.
          </span>
          <span>
            <LockIcon className="mr-1 inline size-3.5 align-text-bottom" />
            Fixed: the app uses it, so only its wording can change.
          </span>
        </p>
      </section>

      <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
        <nav aria-label="Form sections" className="space-y-4">
          <div className="space-y-1">
            <p className="px-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">Every request</p>
            {CARDS.map((c) => (
              <GroupButton
                key={c}
                active={group === `card:${c}`}
                onClick={() => pick(`card:${c}`)}
                label={CARD_TITLES[c]}
                count={
                  FIXED_KEYS.filter((k) => fixed[k].section === (c as FixedSection)).length +
                  (isQuestionSection(c)
                    ? questions.filter((q) => q.requestTypeId === "" && q.section === c && q.active).length
                    : 0)
                }
              />
            ))}
          </div>
          <div className="space-y-1">
            <div className="flex items-center justify-between px-2">
              <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Types of request</p>
              <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => setManagingTypes(true)}>
                <ListIcon />
                Manage
              </Button>
            </div>
            {types.map((t) => (
              <GroupButton
                key={t.id}
                active={group === `type:${t.id}`}
                onClick={() => pick(`type:${t.id}`)}
                label={t.name}
                hidden={!t.active}
                count={questions.filter((q) => q.requestTypeId === t.id && q.active).length}
              />
            ))}
          </div>
        </nav>

        <div className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">
                {groupTitle}
                {currentType && !currentType.active && (
                  <Badge variant="secondary" className="ml-2 align-middle">
                    <EyeOffIcon />
                    Hidden from the form
                  </Badge>
                )}
              </h2>
              <p className="text-sm text-muted-foreground">
                {kind === "type"
                  ? "Asked only when the requester picks this type, under Request Specifications. Mark one question ★ Output Needed."
                  : canAdd
                    ? "Asked on every request, whatever the type."
                    : "Fixed fields only: you can change their wording."}
                {visible.length > 1 && (
                  <>
                    {" "}
                    Drag <GripVerticalIcon className="inline size-4 align-text-bottom" /> to change the order.
                  </>
                )}
              </p>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setPreviewing(true)}>
                <EyeIcon />
                Preview
              </Button>
              {canAdd && (
                <Button onClick={() => setEditing("new")}>
                  <PlusIcon />
                  Add question
                </Button>
              )}
            </div>
          </div>

          {fixedHere.length > 0 && (
            <ul className="divide-y rounded-xl border bg-muted/30">
              {fixedHere.map((f) => (
                <li key={f.key} className="flex items-start gap-2 p-4">
                  <LockIcon className="mt-1 size-4 shrink-0 text-muted-foreground" aria-hidden />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <p className="font-medium">{f.label}</p>
                    {f.help && <p className="line-clamp-2 text-sm text-muted-foreground">{faqPlainText(f.help)}</p>}
                    <div className="flex flex-wrap gap-1.5">
                      <Badge variant="outline">
                        <LockIcon />
                        Fixed
                      </Badge>
                      {Object.values(f.options).length > 0 && (
                        <Badge variant="outline">{Object.values(f.options).join(" / ")}</Badge>
                      )}
                      {f.key === "team_id" && (
                        <Badge variant="outline">{teams.filter((t) => t.active).length} business units</Badge>
                      )}
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Edit "${f.label}"`}
                    onClick={() => setEditingFixed(f)}
                  >
                    <PencilIcon />
                  </Button>
                </li>
              ))}
            </ul>
          )}

          {canAdd && (
            <ol
              ref={listRef}
              className={cn("divide-y rounded-xl border bg-background", pending && !dragging && "opacity-60")}
            >
              {items.length === 0 ? (
                <li className="p-8 text-center text-muted-foreground">No questions on the form here.</li>
              ) : (
                items.map((q, i) => questionRow(q, i))
              )}
            </ol>
          )}

          {hidden.length > 0 && (
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => setShowHidden((v) => !v)}
                aria-expanded={showHidden}
                className="flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground"
              >
                <ChevronDownIcon className={cn("size-4 transition-transform", showHidden && "rotate-180")} />
                {showHidden ? "Hide" : "Show"} hidden questions ({hidden.length})
              </button>
              {showHidden && (
                <>
                  <p className="text-sm text-muted-foreground">
                    Not on the form. Kept because old requests have answers to them; Show puts one back.
                  </p>
                  <ol className="divide-y rounded-xl border border-dashed bg-background">
                    {hidden.map((q) => questionRow(q, null))}
                  </ol>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {editing && (
        <QuestionDialog
          key={editing === "new" ? `new-${group}` : editing.id}
          question={editing === "new" ? null : editing}
          requestTypeId={kind === "type" ? groupId : null}
          section={section}
          groupTitle={groupTitle}
          otherStar={
            kind === "type"
              ? inGroup.find((q) => q.isOutputNeeded && q.active && q.id !== (editing === "new" ? "" : editing.id))
              : undefined
          }
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            router.refresh();
          }}
        />
      )}

      {editingFixed && (
        <FixedFieldDialog
          key={editingFixed.key}
          field={editingFixed}
          teams={teams}
          onManageTypes={() => {
            setEditingFixed(null);
            setManagingTypes(true);
          }}
          onClose={() => setEditingFixed(null)}
        />
      )}

      {previewing && (
        <PreviewDialog
          questions={questions.filter((q) => q.active)}
          type={currentType ?? null}
          onClose={() => setPreviewing(false)}
        />
      )}

      {managingTypes && <TypesDialog types={types} onClose={() => setManagingTypes(false)} />}

      <Dialog open={!!deleting} onOpenChange={(open) => !open && setDeleting(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete this question?</DialogTitle>
            <DialogDescription>
              &ldquo;{deleting?.label}&rdquo; has no answers yet, so it can be deleted. It can&apos;t be brought back.
              To take it off the form for now, hide it instead.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={pending}
              onClick={() =>
                deleting &&
                run(
                  () => deleteQuestion(deleting.id),
                  "The question was deleted",
                  () => setDeleting(null),
                )
              }
            >
              {pending ? "Deleting…" : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function GroupButton({
  active,
  onClick,
  label,
  count,
  hidden,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  count: number;
  hidden?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active || undefined}
      className={cn(
        "flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors hover:bg-muted",
        active && "bg-brand-soft font-medium text-brand hover:bg-brand-soft",
        hidden && "text-muted-foreground",
      )}
    >
      <span className="min-w-0">
        {label}
        {hidden && <EyeOffIcon className="ml-1 inline size-3.5 align-text-bottom" aria-label="Hidden" />}
      </span>
      <span className="shrink-0 text-xs text-muted-foreground">{count}</span>
    </button>
  );
}
