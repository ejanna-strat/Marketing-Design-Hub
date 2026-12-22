"use client";

import {
  ArrowDownAZIcon,
  EyeOffIcon,
  GripVerticalIcon,
  LockIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { UnsavedChangesGuard } from "@/components/form/UnsavedChangesGuard";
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
import {
  COLOR_FIELD,
  FIELD_TYPE_LABELS,
  FIXED_APPROVAL_OPTIONS,
  FIXED_SOCMED_OPTIONS,
  isSocmedField,
  isApprovalField,
  isCopyField,
  isTileField,
  type PlannerField,
  type PlannerFieldType,
} from "@/lib/planner";
import { cn } from "@/lib/utils";
import { deleteField, type FieldInput, reorderFields, saveField } from "../actions";
import { ColorPick } from "./DatesEditor";

// The post form's fields (owner, Dec 16). Title, date to publish and release
// time are built in; everything else is listed here. Hidden fields keep their
// old answers.
export function FieldsEditor({ fields }: { fields: PlannerField[] }) {
  const [editing, setEditing] = useState<PlannerField | "new" | null>(null);
  const drag = useDragOrder(
    fields,
    (f) => f.id,
    async (ids) => {
      const result = await reorderFields(ids);
      if (!result.ok) toast.error(result.error);
      return result.ok;
    },
  );

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div className="space-y-1.5">
          <CardTitle>Entry form</CardTitle>
          <CardDescription>
            Title of the entry, date to publish and release time are always there. Drag a row by its grip to change the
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
                className="cursor-grab touch-none p-1 text-muted-foreground hover:text-foreground"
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
  const [pending, startTransition] = useTransition();
  const [label, setLabel] = useState(field?.label ?? "");
  const [help, setHelp] = useState(field?.help_text ?? "");
  const [type, setType] = useState<PlannerFieldType>(field?.field_type ?? "text");
  // Options with ids that stay put while you type and drag (owner, Dec 16).
  const nextId = useRef(0);
  // `parent`: for connected fields, the parent option it sits under ("" = any).
  // `orig`: the saved text, so a rename can be carried over; `help`: the
  // option's description (owner, Dec 16).
  const newOption = (text = "", parent = "", orig = "", help = "") => ({
    id: `o${nextId.current++}`,
    text,
    parent,
    orig,
    help,
  });
  const [options, setOptions] = useState(() =>
    (field?.options.length ? field.options : [""]).map((t) =>
      newOption(t, field?.option_parents[t] ?? "", t, field?.option_help[t] ?? ""),
    ),
  );
  const [helpOpen, setHelpOpen] = useState<Set<string>>(new Set());
  const [allowNa, setAllowNa] = useState(field?.allow_na ?? false);
  const [confirmDelete, setConfirmDelete] = useState(false);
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
  const parentFields = fields.filter((f) => f.field_type === "select" && f.key !== field?.key && f.active);
  const parentField = parentFields.find((f) => f.key === dependsOn);
  const [active, setActive] = useState(field?.active ?? true);
  const hasOptions = type === "select" || type === "multi_select" || type === "suggest";
  // Tile fields (owner, Dec 16): name, response type and visibility are fixed.
  const locked = !!field && isTileField(field.key);
  // The approval fields (owner, Dec 17): scheduling depends on them, so they
  // stay visible dropdowns and keep "Approved" and "Go without approval".
  const approval = !!field && isApprovalField(field.key);
  // SocMed Copy Status (owner, Dec 17): "Not started" (reminder) and
  // "Approved" (scheduling) are fixed.
  const socmed = !!field && isSocmedField(field.key);
  const fixedOption = (o: { orig: string }) =>
    (approval && FIXED_APPROVAL_OPTIONS.includes(o.orig)) || (socmed && FIXED_SOCMED_OPTIONS.includes(o.orig));
  // Artwork Copy Status (owner, Dec 17): each option can allow a design
  // request / template at that stage. Fields the planner depends on stay
  // visible dropdowns and can't be deleted.
  const copy = !!field && isCopyField(field.key);
  const system = approval || copy || socmed;
  const [designOpts, setDesignOpts] = useState<string[]>(field?.design_options ?? []);
  const updateOption = (id: string, change: Partial<{ text: string; parent: string; help: string }>) =>
    setOptions((list) => list.map((x) => (x.id === id ? { ...x, ...change } : x)));
  const removeOption = (id: string) =>
    setOptions((list) => (list.length === 1 ? [newOption()] : list.filter((x) => x.id !== id)));
  const sortAZ = () =>
    setOptions((list) => [...list].sort((a, b) => a.text.localeCompare(b.text, undefined, { sensitivity: "base" })));

  // One option: colour (dropdowns), the text, remove; and its description.
  const choice = type === "select" || type === "multi_select";
  const optionRow = (o: (typeof options)[number], i: number, grip: React.ReactNode) => (
    <div className="min-w-0 flex-1 space-y-1">
      <div className="flex items-center gap-2">
        {grip}
        {type === "select" && (
          <ColorPick value={colors[o.text] ?? "#cbd5e1"} onChange={(c) => setColors((m) => ({ ...m, [o.text]: c }))} />
        )}
        {fixedOption(o) && <LockIcon className="size-3.5 shrink-0 text-muted-foreground" aria-label="Fixed option" />}
        <Input
          value={o.text}
          maxLength={80}
          aria-label={`Option ${i + 1}`}
          disabled={fixedOption(o)}
          title={fixedOption(o) ? "Fixed: the planner depends on this option" : undefined}
          onChange={(e) => {
            const next = e.target.value;
            updateOption(o.id, { text: next });
            if (colors[o.text]) setColors(({ [o.text]: c, ...rest }) => ({ ...rest, [next]: c! }));
            if (designOpts.includes(o.text)) setDesignOpts((list) => list.map((x) => (x === o.text ? next : x)));
          }}
        />
        {copy && (
          <label
            className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground"
            title="Allow design request submission at this stage"
          >
            <Checkbox
              checked={designOpts.includes(o.text)}
              disabled={!o.text.trim()}
              onCheckedChange={(c) =>
                setDesignOpts((list) => (c === true ? [...list, o.text] : list.filter((x) => x !== o.text)))
              }
            />
            Allows design request
          </label>
        )}
        {choice && !o.help && !helpOpen.has(o.id) && (
          <Button
            variant="ghost"
            size="sm"
            className="shrink-0 text-xs"
            onClick={() => setHelpOpen((set) => new Set(set).add(o.id))}
          >
            + Description
          </Button>
        )}
        <Button
          variant="ghost"
          size="icon"
          aria-label="Remove option"
          disabled={fixedOption(o)}
          onClick={() => removeOption(o.id)}
        >
          <XIcon />
        </Button>
      </div>
      {choice && (o.help || helpOpen.has(o.id)) && (
        <Input
          value={o.help}
          maxLength={300}
          placeholder="Description (optional), shown when this option is picked"
          aria-label={`Description for ${o.text || "option"}`}
          className="ml-6 h-8 w-[calc(100%-1.5rem)] text-xs"
          onChange={(e) => updateOption(o.id, { help: e.target.value })}
        />
      )}
    </div>
  );
  const grip = (o: (typeof options)[number], i: number) => (
    <button
      type="button"
      aria-label={`Move ${o.text || "option"}`}
      onPointerDown={(e) => drag.startDrag(e, o.id)}
      onKeyDown={(e) => drag.nudge(e, i)}
      className="cursor-grab touch-none p-1 text-muted-foreground hover:text-foreground"
    >
      <GripVerticalIcon className="size-4" />
    </button>
  );

  // Like posts (owner, Dec 16): a click outside or Escape asks first; Save
  // lights up only after a change.
  const snapshot = () =>
    JSON.stringify([
      label,
      help,
      type,
      options.map((o) => [o.text, o.parent, o.help]),
      colors,
      required,
      allowOther,
      dependsOn,
      allowNa,
      active,
    ]);
  const [initial] = useState(snapshot);
  const dirty = snapshot() !== initial;
  const [leaving, setLeaving] = useState(false);
  const requestClose = () => (dirty ? setLeaving(true) : onClose());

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
      option_parents: Object.fromEntries(
        options.filter((o) => o.parent && parentField?.options.includes(o.parent)).map((o) => [o.text, o.parent]),
      ),
      allow_na: allowNa,
      option_help: Object.fromEntries(options.filter((o) => o.help.trim()).map((o) => [o.text, o.help])),
      design_options: designOpts.filter((x) => options.some((o) => o.text.trim() === x)),
      renames: Object.fromEntries(
        options.filter((o) => o.orig && o.text.trim() && o.orig !== o.text.trim()).map((o) => [o.orig, o.text.trim()]),
      ),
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
    });
  }

  return (
    <Dialog open onOpenChange={(o) => !o && requestClose()}>
      <DialogContent
        className="max-h-[90vh] overflow-y-auto sm:max-w-lg"
        onPointerDownOutside={(e) => {
          e.preventDefault();
          setLeaving(true);
        }}
        onEscapeKeyDown={(e) => {
          e.preventDefault();
          setLeaving(true);
        }}
      >
        <DialogHeader>
          <DialogTitle>{field ? "Edit field" : "Add field"}</DialogTitle>
          <DialogDescription>Required fields apply once an entry has a date; ideas can stay rough.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="field-label">Label</Label>
            <Input
              id="field-label"
              value={label}
              maxLength={120}
              disabled={locked}
              onChange={(e) => setLabel(e.target.value)}
            />
            {locked && (
              <p className="text-xs text-muted-foreground">
                Shown on the calendar tiles, so its name, response type and visibility are fixed. Its options can
                change.
              </p>
            )}
            {copy && (
              <p className="text-xs text-muted-foreground">
                Shown in each entry&apos;s Design box. Tick &ldquo;Allows design request&rdquo; on the options where the
                team can file a design request or use a template; at the other options both buttons are greyed out. The
                field stays visible.
              </p>
            )}
            {socmed && (
              <p className="text-xs text-muted-foreground">
                New entries start at &ldquo;Not started&rdquo;; from 7 working days before the entry (weekends and
                greyed-out holidays not counted), a daily reminder email goes out while it&apos;s still Not started
                (Planner Settings → Notifications). An entry can be Scheduled or Published only when it&apos;s
                &ldquo;Approved&rdquo;. Those two options are fixed and the field stays visible; the name, help text and
                other options can change.
              </p>
            )}
            {approval && (
              <p className="text-xs text-muted-foreground">
                Scheduling depends on this field: an entry can be Scheduled or Published only when it&apos;s
                &ldquo;Approved&rdquo;, &ldquo;Go without approval&rdquo; (which asks for a note) or, if allowed below,
                &ldquo;Not applicable&rdquo;. Those two options are fixed and the field stays visible; the name, help
                text and other options can change.
              </p>
            )}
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
              disabled={locked || system}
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
          {(type === "select" || type === "multi_select") && parentFields.length > 0 && !system && (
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
                  Add each option under the {parentField.label} it belongs to. An entry then shows only the options
                  under the {parentField.label} chosen.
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
              {parentField ? (
                // Connected field (owner, Dec 16): one list, grouped under each
                // option of the field it follows.
                <>
                  <ol className="space-y-3">
                    {/* "Any" options show for every parent option; the group is
                        hidden unless some already exist (owner, Dec 16). */}
                    {[
                      ...parentField.options,
                      ...(options.some((o) => o.text.trim() && !parentField.options.includes(o.parent)) ? [""] : []),
                    ].map((group) => {
                      const items = options.filter(
                        (o) => o.parent === group || (!group && !parentField.options.includes(o.parent)),
                      );
                      return (
                        <li key={group || "any"} className="space-y-2 rounded-lg border p-3">
                          <p className="flex items-center gap-1.5 text-sm font-medium">
                            {group && parentField.option_colors[group] && (
                              <span
                                className="size-2.5 rounded-full"
                                style={{ backgroundColor: parentField.option_colors[group] }}
                              />
                            )}
                            {group ? `Under ${group}` : `Any ${parentField.label}`}
                          </p>
                          {items.length === 0 && <p className="text-xs text-muted-foreground">No options yet.</p>}
                          {/* Each group drags on its own (owner, Dec 16). */}
                          <GroupRows
                            items={items}
                            onReorder={(ids) =>
                              setOptions((list) => [
                                ...list.filter((o) => !ids.includes(o.id)),
                                ...ids.map((id) => list.find((o) => o.id === id)!),
                              ])
                            }
                            render={(o, gripNode) => optionRow(o, options.indexOf(o), gripNode)}
                          />
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              setOptions((list) => [...list.filter((x) => x.text.trim()), newOption("", group)])
                            }
                          >
                            <PlusIcon />
                            Add under {group || `any ${parentField.label}`}
                          </Button>
                        </li>
                      );
                    })}
                  </ol>
                  <Button variant="outline" size="sm" onClick={sortAZ}>
                    <ArrowDownAZIcon />
                    Sort A–Z
                  </Button>
                </>
              ) : (
                <>
                  <ol ref={drag.listRef} className="space-y-2">
                    {drag.ordered.map((o, i) => (
                      <li
                        key={o.id}
                        data-id={o.id}
                        className={cn("flex items-center gap-2 rounded-md", drag.dragging === o.id && "bg-brand-soft")}
                      >
                        {optionRow(o, i, grip(o, i))}
                      </li>
                    ))}
                  </ol>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="outline" size="sm" onClick={sortAZ}>
                      <ArrowDownAZIcon />
                      Sort A–Z
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => setOptions((list) => [...list, newOption()])}>
                      <PlusIcon />
                      Add option
                    </Button>
                  </div>
                </>
              )}
            </div>
          )}
          {(type === "select" || type === "multi_select") && !system && (
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={allowOther} onCheckedChange={(c) => setAllowOther(c === true)} />
              Allow &ldquo;Other: ___&rdquo; (people type their own answer)
            </label>
          )}
          {!copy && !socmed && (
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={allowNa} onCheckedChange={(c) => setAllowNa(c === true)} />
              Allow &ldquo;Not applicable&rdquo; (e.g. for holiday entries or executive greetings)
              {approval && " (counts like Approved for scheduling)"}
            </label>
          )}
          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={required || field?.key === COLOR_FIELD}
              disabled={field?.key === COLOR_FIELD}
              onCheckedChange={(c) => setRequired(c === true)}
            />
            Required
            {field?.key === COLOR_FIELD && (
              <span className="text-xs text-muted-foreground">(always, even for ideas)</span>
            )}
          </label>
          {!locked && !system && (
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={!active} onCheckedChange={(c) => setActive(c !== true)} />
              Hide from the form (answers already given are kept)
            </label>
          )}
        </div>
        <DialogFooter className="gap-2 sm:justify-between">
          {field && !locked && !system ? (
            confirmDelete ? (
              <div className="flex items-center gap-2">
                <span className="text-sm">Delete this field?</span>
                <Button
                  variant="destructive"
                  size="sm"
                  disabled={pending}
                  onClick={() =>
                    startTransition(async () => {
                      const result = await deleteField(field.id);
                      if (!result.ok) {
                        toast.error(result.error);
                        setConfirmDelete(false);
                        return;
                      }
                      toast.success("Field deleted");
                      onClose();
                    })
                  }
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
            <Button disabled={pending || !dirty || !label.trim()} onClick={save}>
              Save
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
      <Dialog open={leaving} onOpenChange={setLeaving}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{dirty ? "Leave without saving?" : "Close this?"}</DialogTitle>
            <DialogDescription>
              {dirty ? "Your changes to this field haven't been saved." : "You haven't changed anything."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setLeaving(false)}>
              Continue editing
            </Button>
            <Button variant="destructive" onClick={onClose}>
              Leave
            </Button>
            {/* Save from here too (owner, Dec 22). */}
            {dirty && (
              <Button
                disabled={pending || !label.trim()}
                onClick={() => {
                  setLeaving(false);
                  save();
                }}
              >
                Save
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {/* Back button / closing the tab ask too (owner, Dec 22). */}
      <UnsavedChangesGuard active={dirty} onSave={save} description="Your changes to this field haven't been saved." />
    </Dialog>
  );
}

// One group of a connected field's options, dragged on its own so a row only
// moves among its group (owner, Dec 16).
function GroupRows<T extends { id: string; text: string }>({
  items,
  onReorder,
  render,
}: {
  items: T[];
  onReorder: (ids: string[]) => void;
  render: (item: T, grip: React.ReactNode) => React.ReactNode;
}) {
  const drag = useDragOrder(
    items,
    (o) => o.id,
    async (ids) => {
      onReorder(ids);
      return true;
    },
  );
  return (
    <ol ref={drag.listRef} className="space-y-2">
      {drag.ordered.map((o, i) => (
        <li key={o.id} data-id={o.id} className={cn("flex rounded-md", drag.dragging === o.id && "bg-brand-soft")}>
          {render(
            o,
            <button
              type="button"
              aria-label={`Move ${o.text || "option"}`}
              onPointerDown={(e) => drag.startDrag(e, o.id)}
              onKeyDown={(e) => drag.nudge(e, i)}
              className="cursor-grab touch-none p-1 text-muted-foreground hover:text-foreground"
            >
              <GripVerticalIcon className="size-4" />
            </button>,
          )}
        </li>
      ))}
    </ol>
  );
}
