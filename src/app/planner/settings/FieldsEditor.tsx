"use client";

import { EyeOffIcon, GripVerticalIcon, PencilIcon, PlusIcon, XIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { useDragOrder } from "@/components/form/useDragOrder";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { COLOR_FIELD, FIELD_TYPE_LABELS, OPTION_COLORS, type PlannerField, type PlannerFieldType } from "@/lib/planner";
import { cn } from "@/lib/utils";
import { type FieldInput, reorderFields, saveField } from "../actions";

// The post form's fields (owner, Dec 16). Title, date to publish and release
// time are built in; everything else is listed here. Hidden fields keep their
// old answers.
export function FieldsEditor({ fields }: { fields: PlannerField[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<PlannerField | "new" | null>(null);
  const drag = useDragOrder(
    fields,
    (f) => f.id,
    async (ids) => {
      const result = await reorderFields(ids);
      if (!result.ok) toast.error(result.error);
      else router.refresh();
      return result.ok;
    },
  );

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div className="space-y-1.5">
          <CardTitle>Post form</CardTitle>
          <CardDescription>
            Title of the post, date to publish and release time are always there. Drag a row by its grip to change the
            order. Changes apply right away.
          </CardDescription>
        </div>
        <Button onClick={() => setEditing("new")}>
          <PlusIcon />
          Add field
        </Button>
      </CardHeader>
      <CardContent>
        <ol ref={drag.listRef} className="divide-y rounded-lg border">
          {drag.ordered.map((f, i) => (
            <li
              key={f.id}
              data-id={f.id}
              className={cn("flex items-center gap-3 px-3 py-2.5", drag.dragging === f.id && "bg-brand-soft")}
            >
              <button
                type="button"
                aria-label={`Move ${f.label}`}
                onPointerDown={(e) => drag.startDrag(e, f.id)}
                onKeyDown={(e) => drag.nudge(e, i)}
                className="cursor-grab touch-none text-muted-foreground"
              >
                <GripVerticalIcon className="size-4" />
              </button>
              <div className="min-w-0 flex-1">
                <p className={cn("font-medium", !f.active && "text-muted-foreground line-through")}>
                  {f.label}
                  {f.required && <span className="text-destructive"> *</span>}
                </p>
                <p className="text-xs text-muted-foreground">
                  {FIELD_TYPE_LABELS[f.field_type]}
                  {f.options.length > 0 && ` · ${f.options.length} option${f.options.length === 1 ? "" : "s"}`}
                  {f.key === COLOR_FIELD && " · colours show on the calendar"}
                </p>
                {f.field_type === "select" && Object.keys(f.option_colors).length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-2">
                    {f.options.map((o) => (
                      <span key={o} className="inline-flex items-center gap-1 text-xs">
                        <span
                          className="size-2.5 rounded-full"
                          style={{ backgroundColor: f.option_colors[o] ?? "#94a3b8" }}
                        />
                        {o}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              {!f.active && (
                <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                  <EyeOffIcon className="size-3.5" /> Hidden
                </span>
              )}
              <Button variant="ghost" size="sm" onClick={() => setEditing(f)}>
                <PencilIcon />
                Edit
              </Button>
            </li>
          ))}
        </ol>
      </CardContent>
      {editing && (
        <FieldDialog
          key={editing === "new" ? "new" : editing.id}
          field={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
        />
      )}
    </Card>
  );
}

const TYPES = Object.entries(FIELD_TYPE_LABELS) as [PlannerFieldType, string][];

function FieldDialog({ field, onClose }: { field: PlannerField | null; onClose: () => void }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [label, setLabel] = useState(field?.label ?? "");
  const [help, setHelp] = useState(field?.help_text ?? "");
  const [type, setType] = useState<PlannerFieldType>(field?.field_type ?? "text");
  const [options, setOptions] = useState<string[]>(field?.options.length ? field.options : [""]);
  const [colors, setColors] = useState<Record<string, string>>(field?.option_colors ?? {});
  const [required, setRequired] = useState(field?.required ?? false);
  const [active, setActive] = useState(field?.active ?? true);
  const hasOptions = type === "select" || type === "multi_select" || type === "suggest";

  function save() {
    const input: FieldInput = {
      id: field?.id,
      label,
      help_text: help,
      field_type: type,
      options,
      option_colors: colors,
      required,
      active,
    };
    startTransition(async () => {
      const result = await saveField(input);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Field saved");
      onClose();
      router.refresh();
    });
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{field ? "Edit field" : "Add field"}</DialogTitle>
          <DialogDescription>Required fields apply once a post has a date; ideas can stay rough.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="field-label">Label</Label>
            <Input id="field-label" value={label} maxLength={120} onChange={(e) => setLabel(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="field-help">Help text (optional)</Label>
            <Input id="field-help" value={help} maxLength={500} onChange={(e) => setHelp(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="field-type">Response type</Label>
            <select
              id="field-type"
              value={type}
              onChange={(e) => setType(e.target.value as PlannerFieldType)}
              className="h-9 w-full rounded-md border bg-transparent px-3 text-sm"
            >
              {TYPES.map(([value, text]) => (
                <option key={value} value={value}>
                  {text}
                </option>
              ))}
            </select>
          </div>
          {hasOptions && (
            <div className="space-y-2">
              <Label>{type === "suggest" ? "Suggestions (optional)" : "Options"}</Label>
              {type === "select" && (
                <p className="text-xs text-muted-foreground">
                  Pick a colour for each option. For Campaign, it shows as a dot beside the campaign on the calendar.
                </p>
              )}
              {options.map((o, i) => (
                <div key={i} className="space-y-1.5">
                  <div className="flex gap-2">
                    <Input
                      value={o}
                      maxLength={80}
                      aria-label={`Option ${i + 1}`}
                      onChange={(e) => {
                        const next = e.target.value;
                        setOptions((list) => list.map((x, j) => (j === i ? next : x)));
                        if (colors[o]) setColors(({ [o]: c, ...rest }) => ({ ...rest, [next]: c! }));
                      }}
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Remove option"
                      onClick={() => setOptions((list) => (list.length === 1 ? [""] : list.filter((_, j) => j !== i)))}
                    >
                      <XIcon />
                    </Button>
                  </div>
                  {type === "select" && (
                    <div
                      className="flex flex-wrap gap-1.5"
                      role="radiogroup"
                      aria-label={`Colour for ${o || "option"}`}
                    >
                      {OPTION_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          role="radio"
                          aria-checked={colors[o] === c}
                          aria-label={c}
                          onClick={() => setColors((m) => ({ ...m, [o]: c }))}
                          className={cn(
                            "size-5 rounded-full ring-offset-2 ring-offset-background",
                            colors[o] === c && "ring-2 ring-foreground",
                          )}
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>
                  )}
                </div>
              ))}
              <Button variant="outline" size="sm" onClick={() => setOptions((list) => [...list, ""])}>
                <PlusIcon />
                Add option
              </Button>
            </div>
          )}
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={required} onCheckedChange={(c) => setRequired(c === true)} />
            Required
          </label>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={!active} onCheckedChange={(c) => setActive(c !== true)} />
            Hide from the form (answers already given are kept)
          </label>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={pending || !label.trim()} onClick={save}>
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
