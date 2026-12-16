"use client";

import { ArrowDownAZIcon, EyeOffIcon, GripVerticalIcon, PencilIcon, PlusIcon, XIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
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
import { COLOR_FIELD, FIELD_TYPE_LABELS, type PlannerField, type PlannerFieldType } from "@/lib/planner";
import { cn } from "@/lib/utils";
import { type FieldInput, reorderFields, saveField } from "../actions";
import { ColorPick } from "./DatesEditor";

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
                  {f.allow_other && " · allows Other"}
                  {f.depends_on && ` · follows ${fields.find((x) => x.key === f.depends_on)?.label ?? f.depends_on}`}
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
          fields={fields}
          onClose={() => setEditing(null)}
        />
      )}
    </Card>
  );
}

const TYPES = Object.entries(FIELD_TYPE_LABELS) as [PlannerFieldType, string][];

function FieldDialog({
  field,
  fields,
  onClose,
}: {
  field: PlannerField | null;
  fields: PlannerField[];
  onClose: () => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [label, setLabel] = useState(field?.label ?? "");
  const [help, setHelp] = useState(field?.help_text ?? "");
  const [type, setType] = useState<PlannerFieldType>(field?.field_type ?? "text");
  // Options with ids that stay put while you type and drag (owner, Dec 16).
  const nextId = useRef(0);
  const newOption = (text = "") => ({ id: `o${nextId.current++}`, text });
  const [options, setOptions] = useState(() => (field?.options.length ? field.options : [""]).map((t) => newOption(t)));
  const drag = useDragOrder(
    options,
    (o) => o.id,
    async (ids) => {
      setOptions((list) => ids.map((id) => list.find((o) => o.id === id)!));
      return true;
    },
  );
  const [colors, setColors] = useState<Record<string, string>>(field?.option_colors ?? {});
  const [required, setRequired] = useState(field?.required ?? false);
  const [allowOther, setAllowOther] = useState(field?.allow_other ?? false);
  // Connected fields (owner, Dec 16): options follow another dropdown.
  const [dependsOn, setDependsOn] = useState(field?.depends_on ?? "");
  const [parents, setParents] = useState<Record<string, string>>(field?.option_parents ?? {});
  const parentFields = fields.filter((f) => f.field_type === "select" && f.key !== field?.key && f.active);
  const parentField = parentFields.find((f) => f.key === dependsOn);
  const [active, setActive] = useState(field?.active ?? true);
  const hasOptions = type === "select" || type === "multi_select" || type === "suggest";

  function save() {
    const input: FieldInput = {
      id: field?.id,
      label,
      help_text: help,
      field_type: type,
      options: options.map((o) => o.text),
      option_colors: colors,
      allow_other: allowOther,
      depends_on: dependsOn || null,
      option_parents: parents,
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
          {(type === "select" || type === "multi_select") && parentFields.length > 0 && (
            <div className="space-y-2">
              <Label htmlFor="field-depends">Show options based on (optional)</Label>
              <select
                id="field-depends"
                value={dependsOn}
                onChange={(e) => setDependsOn(e.target.value)}
                className="h-9 w-full rounded-md border bg-transparent px-3 text-sm"
              >
                <option value="">— Not connected</option>
                {parentFields.map((f) => (
                  <option key={f.key} value={f.key}>
                    {f.label}
                  </option>
                ))}
              </select>
              {parentField && (
                <p className="text-xs text-muted-foreground">
                  Pick which {parentField.label} each option belongs to. A post then shows only the options under the{" "}
                  {parentField.label} chosen (&ldquo;Any&rdquo; shows it for every {parentField.label}).
                </p>
              )}
            </div>
          )}
          {hasOptions && (
            <div className="space-y-2">
              <Label>{type === "suggest" ? "Suggestions (optional)" : "Options"}</Label>
              {type === "select" && (
                <p className="text-xs text-muted-foreground">
                  Click the dot to pick a colour. For Campaign, it shows beside the campaign on the calendar. Drag a row
                  by its grip to change the order.
                </p>
              )}
              <ol ref={drag.listRef} className="space-y-2">
                {drag.ordered.map((o, i) => (
                  <li
                    key={o.id}
                    data-id={o.id}
                    className={cn("flex items-center gap-2 rounded-md", drag.dragging === o.id && "bg-brand-soft")}
                  >
                    <button
                      type="button"
                      aria-label={`Move ${o.text || "option"}`}
                      onPointerDown={(e) => drag.startDrag(e, o.id)}
                      onKeyDown={(e) => drag.nudge(e, i)}
                      className="cursor-grab touch-none text-muted-foreground"
                    >
                      <GripVerticalIcon className="size-4" />
                    </button>
                    {type === "select" && (
                      <ColorPick
                        value={colors[o.text] ?? "#cbd5e1"}
                        onChange={(c) => setColors((m) => ({ ...m, [o.text]: c }))}
                      />
                    )}
                    <Input
                      value={o.text}
                      maxLength={80}
                      aria-label={`Option ${i + 1}`}
                      onChange={(e) => {
                        const next = e.target.value;
                        setOptions((list) => list.map((x) => (x.id === o.id ? { ...x, text: next } : x)));
                        if (colors[o.text]) setColors(({ [o.text]: c, ...rest }) => ({ ...rest, [next]: c! }));
                        if (parents[o.text]) setParents(({ [o.text]: pv, ...rest }) => ({ ...rest, [next]: pv! }));
                      }}
                    />
                    {parentField && (
                      <select
                        aria-label={`${parentField.label} for ${o.text || "this option"}`}
                        value={parents[o.text] ?? ""}
                        onChange={(e) =>
                          setParents((m) => {
                            const next = { ...m };
                            if (e.target.value) next[o.text] = e.target.value;
                            else delete next[o.text];
                            return next;
                          })
                        }
                        className="h-9 w-40 shrink-0 rounded-md border bg-transparent px-2 text-sm"
                      >
                        <option value="">Any {parentField.label}</option>
                        {parentField.options.map((po) => (
                          <option key={po} value={po}>
                            {po}
                          </option>
                        ))}
                      </select>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Remove option"
                      onClick={() =>
                        setOptions((list) => (list.length === 1 ? [newOption()] : list.filter((x) => x.id !== o.id)))
                      }
                    >
                      <XIcon />
                    </Button>
                  </li>
                ))}
              </ol>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setOptions((list) =>
                      [...list].sort((a, b) => a.text.localeCompare(b.text, undefined, { sensitivity: "base" })),
                    )
                  }
                >
                  <ArrowDownAZIcon />
                  Sort A–Z
                </Button>
                <Button variant="outline" size="sm" onClick={() => setOptions((list) => [...list, newOption()])}>
                  <PlusIcon />
                  Add option
                </Button>
              </div>
            </div>
          )}
          {(type === "select" || type === "multi_select") && (
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={allowOther} onCheckedChange={(c) => setAllowOther(c === true)} />
              Allow &ldquo;Other: ___&rdquo; (people type their own answer)
            </label>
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
