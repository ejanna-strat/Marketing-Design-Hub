"use client";

import { GripVerticalIcon, PlusIcon, XIcon } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { useLeaveGuard } from "@/components/form/UnsavedChangesGuard";
import { toast } from "sonner";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { QuestionSection } from "@/lib/requests/schema";
import type { Enums } from "@/lib/supabase/database.types";
import { useDragOrder } from "@/components/form/useDragOrder";
import { cn } from "@/lib/utils";
import { saveQuestion } from "./actions";
import { FIELD_TYPE_HELP, FIELD_TYPE_LABELS, FIELD_TYPES, isChoice } from "./field-types";
import type { EditorQuestion } from "./FormEditor";

type FieldType = Enums<"field_type">;

export function QuestionDialog({
  question,
  requestTypeId,
  section,
  groupTitle,
  otherStar,
  onClose,
  onSaved,
}: {
  question: EditorQuestion | null;
  requestTypeId: string | null;
  section: QuestionSection | null;
  groupTitle: string;
  // The type's current Output Needed question, if it's another one.
  otherStar?: EditorQuestion;
  onClose: () => void;
  onSaved: () => void;
}) {
  const isNew = !question;
  const answered = (question?.answers ?? 0) > 0;
  const [label, setLabel] = useState(question?.label ?? "");
  const [helpText, setHelpText] = useState(question?.helpText ?? "");
  const [fieldType, setFieldType] = useState<FieldType>(question?.fieldType ?? "short_text");
  // Each option row has a local id so it can be dragged (owner, Dec 15).
  const nextId = useRef(0);
  const newOption = (text: string) => ({ id: `o${nextId.current++}`, text });
  const [options, setOptions] = useState(() =>
    (question?.options.length ? question.options : [""]).map((text) => newOption(text)),
  );
  const [allowOther, setAllowOther] = useState(question?.allowOther ?? false);
  const [required, setRequired] = useState(question?.required ?? true);
  const [allowNa, setAllowNa] = useState(question?.allowNa ?? false);
  const [star, setStar] = useState(question?.isOutputNeeded ?? false);
  const [minValue, setMinValue] = useState(question?.minValue?.toString() ?? "");
  const [maxValue, setMaxValue] = useState(question?.maxValue?.toString() ?? "");
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  const choice = isChoice(fieldType);
  // The Output Needed star: a type's own single choice or short text question.
  const canStar = requestTypeId !== null && (fieldType === "single_select" || fieldType === "short_text");
  const starred = canStar && star;

  function setOption(id: string, value: string) {
    setOptions((list) => list.map((o) => (o.id === id ? { ...o, text: value } : o)));
  }
  // Drag a row's grip (or arrow keys on it) to change the order.
  const drag = useDragOrder(
    options,
    (o) => o.id,
    async (ids) => {
      setOptions((list) => ids.map((id) => list.find((o) => o.id === id)!).filter(Boolean));
      return true;
    },
  );

  function toNumber(v: string) {
    const t = v.trim();
    return t === "" ? null : Number(t);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(undefined);
    const min = toNumber(minValue);
    const max = toNumber(maxValue);
    if ((min !== null && !Number.isFinite(min)) || (max !== null && !Number.isFinite(max))) {
      setError("Please enter numbers for the lowest and highest values.");
      return;
    }
    startTransition(async () => {
      const result = await saveQuestion({
        id: question?.id,
        requestTypeId,
        section,
        label,
        helpText,
        fieldType,
        options: options.map((o) => o.text.trim()).filter(Boolean),
        allowOther,
        required: starred || required,
        allowNa: !starred && allowNa,
        isOutputNeeded: starred,
        minValue: fieldType === "number" ? min : null,
        maxValue: fieldType === "number" ? max : null,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success(isNew ? "The question was added to the form" : "The question was updated on the form");
      onSaved();
    });
  }

  // Unsaved changes ask before the pop-up closes or the page is left (owner, Dec 22).
  const formRef = useRef<HTMLFormElement>(null);
  const snapshot = () =>
    JSON.stringify([
      label,
      helpText,
      fieldType,
      options.map((o) => o.text),
      allowOther,
      required,
      allowNa,
      star,
      minValue,
      maxValue,
    ]);
  const [initial] = useState(snapshot);
  const dirty = snapshot() !== initial;
  const { tryClose, guard } = useLeaveGuard({ dirty, onClose, onSave: () => formRef.current?.requestSubmit() });

  return (
    <Dialog open onOpenChange={(open) => !open && tryClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <form ref={formRef} onSubmit={submit} className="space-y-5">
          <DialogHeader>
            <DialogTitle>{isNew ? "Add question" : "Edit question"}</DialogTitle>
            <DialogDescription>
              {groupTitle}.{" "}
              {isNew
                ? "New questions go at the bottom. Drag them to change the order."
                : "Saving changes the form right away."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2">
            <Label htmlFor="q-label">Question</Label>
            <Input id="q-label" maxLength={300} value={label} onChange={(e) => setLabel(e.target.value)} required />
            {answered && (
              <p className="text-xs text-muted-foreground">
                Renaming keeps the {question!.answers} answer{question!.answers === 1 ? "" : "s"} already given.
              </p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="q-help">Help text (optional)</Label>
            <Textarea
              id="q-help"
              rows={2}
              maxLength={1000}
              value={helpText}
              onChange={(e) => setHelpText(e.target.value)}
              placeholder="Shown in grey under the question"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="q-type">Response type</Label>
            <Select value={fieldType} onValueChange={(v) => setFieldType(v as FieldType)} disabled={answered}>
              <SelectTrigger id="q-type" className="w-full sm:w-72">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {FIELD_TYPES.map((t) => (
                  <SelectItem key={t} value={t}>
                    {FIELD_TYPE_LABELS[t]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              {answered
                ? "This question already has answers, so its response type can't change. Hide it and add a new question instead."
                : FIELD_TYPE_HELP[fieldType]}
            </p>
          </div>

          {choice && (
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Options</legend>
              <p className="text-xs text-muted-foreground">Drag a row by its grip to change the order.</p>
              {starred && (
                <p className="text-xs text-muted-foreground">
                  Each option has a tier in Hub settings → Tiers. Renaming an option keeps its tier; new options use the
                  type&apos;s default tier until someone sets one.
                </p>
              )}
              <ol ref={drag.listRef} className="space-y-2">
                {drag.ordered.map((o, i) => (
                  <li
                    key={o.id}
                    data-id={o.id}
                    className={cn(
                      "flex items-center gap-1.5 rounded-lg transition-colors",
                      drag.dragging === o.id && "relative z-10 bg-brand-soft/60 shadow-md",
                    )}
                  >
                    <button
                      type="button"
                      aria-label={`Reorder option ${i + 1} (drag, or use the up and down arrow keys)`}
                      title="Drag to reorder"
                      onPointerDown={(e) => drag.startDrag(e, o.id)}
                      onKeyDown={(e) => drag.nudge(e, i)}
                      className={cn(
                        "shrink-0 touch-none rounded-md p-1 text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50",
                        drag.dragging === o.id ? "cursor-grabbing" : "cursor-grab",
                      )}
                    >
                      <GripVerticalIcon className="size-4" />
                    </button>
                    <Input
                      aria-label={`Option ${i + 1}`}
                      maxLength={300}
                      value={o.text}
                      onChange={(e) => setOption(o.id, e.target.value)}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Remove option ${i + 1}`}
                      disabled={options.length === 1}
                      onClick={() => setOptions((list) => list.filter((x) => x.id !== o.id))}
                    >
                      <XIcon />
                    </Button>
                  </li>
                ))}
              </ol>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={options.length >= 50}
                onClick={() => setOptions((list) => [...list, newOption("")])}
              >
                <PlusIcon />
                Add option
              </Button>
              <Tick
                id="q-other"
                checked={allowOther}
                onChange={setAllowOther}
                title='Add "Other: ___"'
                help="Requesters can type their own answer if none of the options fit."
              />
            </fieldset>
          )}

          {fieldType === "number" && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="q-min">Lowest number (optional)</Label>
                <Input
                  id="q-min"
                  type="number"
                  inputMode="decimal"
                  value={minValue}
                  onChange={(e) => setMinValue(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="q-max">Highest number (optional)</Label>
                <Input
                  id="q-max"
                  type="number"
                  inputMode="decimal"
                  value={maxValue}
                  onChange={(e) => setMaxValue(e.target.value)}
                />
              </div>
            </div>
          )}

          <div className="space-y-3 rounded-lg border p-4">
            {canStar && (
              <Tick
                id="q-star"
                checked={star}
                onChange={setStar}
                title="Output Needed ★"
                help={
                  otherStar && star
                    ? `The answer fills the pipeline's Output Needed column and sets the tier. The star moves here from "${otherStar.label}".`
                    : "The answer fills the pipeline's Output Needed column and sets the request's tier. One question per type."
                }
              />
            )}
            <Tick
              id="q-required"
              checked={starred || required}
              onChange={setRequired}
              disabled={starred}
              title="Required"
              help={
                starred
                  ? "The Output Needed question is always required."
                  : "Requesters must answer before they submit."
              }
            />
            <Tick
              id="q-na"
              checked={!starred && allowNa}
              onChange={setAllowNa}
              disabled={starred}
              title="Allow Not applicable"
              help={
                starred
                  ? "Not available for the Output Needed question."
                  : "Shows a “Not applicable” box so requesters can skip this question when it doesn't apply to their request. Leave it off for questions every request must answer."
              }
            />
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={tryClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : isNew ? "Add question" : "Save changes"}
            </Button>
          </DialogFooter>
        </form>
        {guard}
      </DialogContent>
    </Dialog>
  );
}

function Tick({
  id,
  checked,
  onChange,
  title,
  help,
  disabled,
}: {
  id: string;
  checked: boolean;
  onChange: (on: boolean) => void;
  title: string;
  help: string;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-start gap-2.5">
      <Checkbox
        id={id}
        checked={checked}
        disabled={disabled}
        onCheckedChange={(on) => onChange(on === true)}
        className="mt-0.5"
      />
      <Label htmlFor={id} className="block font-normal leading-snug">
        <span className="font-medium">{title}</span>
        <span className="block text-xs text-muted-foreground">{help}</span>
      </Label>
    </div>
  );
}
