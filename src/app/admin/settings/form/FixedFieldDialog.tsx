"use client";

import { CheckIcon, EyeIcon, EyeOffIcon, LockIcon, PencilIcon, PlusIcon, XIcon, GripVerticalIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { useLeaveGuard } from "@/components/form/UnsavedChangesGuard";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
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
import { type FixedField, FIXED_REASONS } from "@/lib/requests/fixed-fields";
import { useDragOrder } from "@/components/form/useDragOrder";
import { cn } from "@/lib/utils";
import { reorderTeams, saveFixedField, saveTeam, setTeamActive } from "./actions";

export type EditorTeam = { id: string; name: string; isMarketing: boolean; active: boolean };

type Result = { ok: true } | { ok: false; error: string };

// Edits a fixed field's wording (label, help text, option wording). It can't
// be hidden, deleted or change type. Business Unit also manages its list.
export function FixedFieldDialog({
  field,
  teams,
  onManageTypes,
  onClose,
}: {
  field: FixedField;
  teams: EditorTeam[];
  onManageTypes: () => void;
  onClose: () => void;
}) {
  const router = useRouter();
  const [label, setLabel] = useState(field.label);
  const [help, setHelp] = useState(field.help ?? "");
  const [options, setOptions] = useState(field.options);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const isAck = field.key === "acknowledgement";

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(undefined);
    startTransition(async () => {
      const result = await saveFixedField({ key: field.key, label, help, options });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success("The wording was updated on the form");
      onClose();
      router.refresh();
    });
  }

  // Unsaved changes ask before the pop-up closes or the page is left (owner, Dec 22).
  const formRef = useRef<HTMLFormElement>(null);
  const [initial] = useState(() => JSON.stringify([field.label, field.help ?? "", field.options]));
  const [teamsDirty, setTeamsDirty] = useState(false);
  const dirty = JSON.stringify([label, help, options]) !== initial || teamsDirty;
  const { tryClose, guard } = useLeaveGuard({ dirty, onClose, onSave: () => formRef.current?.requestSubmit() });

  return (
    <Dialog open onOpenChange={(open) => !open && tryClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <form ref={formRef} onSubmit={submit} className="space-y-5">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <LockIcon className="size-4 text-muted-foreground" />
              Edit fixed field
            </DialogTitle>
            <DialogDescription>
              {FIXED_REASONS[field.key]} It can&apos;t be hidden or deleted, and its response type stays the same.
              Saving changes the form right away.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2">
            <Label htmlFor="fixed-label">{isAck ? "Tick box text" : "Label"}</Label>
            <Input id="fixed-label" maxLength={300} value={label} onChange={(e) => setLabel(e.target.value)} required />
          </div>

          <div className="space-y-2">
            <Label htmlFor="fixed-help">{isAck ? "What the requester agrees to" : "Help text (optional)"}</Label>
            <Textarea
              id="fixed-help"
              rows={isAck ? 10 : 3}
              maxLength={3000}
              value={help}
              onChange={(e) => setHelp(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Formatting: **bold**, *italic*, [link text](https://…)
              {isAck ? ". Start a line with “- ” for a numbered point; leave a blank line between paragraphs." : "."}
            </p>
          </div>

          {Object.keys(options).length > 0 && (
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Option wording</legend>
              <p className="text-xs text-muted-foreground">
                These choices are part of how the app works, so there are always exactly these{" "}
                {Object.keys(options).length}. You can change how they read.
              </p>
              {Object.entries(options).map(([value, text], i) => (
                <Input
                  key={value}
                  aria-label={`Option ${i + 1}`}
                  maxLength={200}
                  value={text}
                  onChange={(e) => setOptions((o) => ({ ...o, [value]: e.target.value }))}
                />
              ))}
            </fieldset>
          )}

          {field.key === "request_type_id" && (
            <div className="space-y-2 rounded-lg border p-4 text-sm">
              <p className="font-medium">Choices</p>
              <p className="text-muted-foreground">The choices are the types of request.</p>
              <Button type="button" variant="outline" size="sm" onClick={onManageTypes}>
                Manage types of request
              </Button>
            </div>
          )}

          {field.key === "team_id" && <TeamsManager teams={teams} onDirtyChange={setTeamsDirty} />}

          {error && <p className="text-sm text-destructive">{error}</p>}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={tryClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : "Save wording"}
            </Button>
          </DialogFooter>
        </form>
        {guard}
      </DialogContent>
    </Dialog>
  );
}

// The Business Unit choices: add, rename, mark as Marketing, hide or reorder.
// Each change saves on its own.
function TeamsManager({
  teams,
  onDirtyChange,
}: {
  teams: EditorTeam[];
  // A typed business unit name that isn't saved yet (owner, Dec 22).
  onDirtyChange: (dirty: boolean) => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [newName, setNewName] = useState("");
  const typed =
    !!newName.trim() || (!!renaming && teams.find((t) => t.id === renaming.id)?.name !== renaming.name.trim());
  useEffect(() => onDirtyChange(typed), [typed, onDirtyChange]);

  function run(action: () => Promise<Result>, success: string, after?: () => void) {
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

  // Drag a row's grip to reorder; saves when dropped.
  const drag = useDragOrder(
    teams,
    (x) => x.id,
    async (ids) => {
      const result = await reorderTeams(ids);
      if (!result.ok) {
        toast.error(result.error);
        return false;
      }
      toast.success("The order was saved");
      router.refresh();
      return true;
    },
    pending,
  );

  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-medium">Business units</legend>
      <p className="text-xs text-muted-foreground">
        Changes here save right away. Drag a row to change the order. Hidden units leave the form, but old requests keep
        theirs. Tick &ldquo;Marketing&rdquo; for Marketing&apos;s own units: their rush requests need no BU Head, and
        their feedback is left out of the averages.
      </p>
      <ol ref={drag.listRef} className={cn("divide-y rounded-lg border", pending && !drag.dragging && "opacity-60")}>
        {drag.ordered.map((t, i) => (
          <li
            key={t.id}
            data-id={t.id}
            className={cn(
              "flex flex-wrap items-center gap-1.5 p-2 pl-1 transition-colors",
              drag.dragging === t.id && "relative z-10 rounded-lg bg-brand-soft/60 shadow-md",
            )}
          >
            <button
              type="button"
              aria-label={`Reorder "${t.name}" (drag, or use the up and down arrow keys)`}
              title="Drag to reorder"
              onPointerDown={(e) => drag.startDrag(e, t.id)}
              onKeyDown={(e) => drag.nudge(e, i)}
              className={cn(
                "shrink-0 touch-none rounded-md p-1 text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50",
                drag.dragging === t.id ? "cursor-grabbing" : "cursor-grab",
              )}
            >
              <GripVerticalIcon className="size-4" />
            </button>
            {renaming?.id === t.id ? (
              <div className="flex flex-1 items-center gap-1.5">
                <Input
                  aria-label="New name"
                  maxLength={100}
                  value={renaming.name}
                  onChange={(e) => setRenaming({ id: t.id, name: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      run(
                        () => saveTeam({ id: t.id, name: renaming.name, isMarketing: t.isMarketing }),
                        "The business unit was renamed",
                        () => setRenaming(null),
                      );
                    }
                  }}
                  autoFocus
                />
                <Button
                  type="button"
                  size="icon-sm"
                  aria-label="Save name"
                  disabled={pending}
                  onClick={() =>
                    run(
                      () => saveTeam({ id: t.id, name: renaming.name, isMarketing: t.isMarketing }),
                      "The business unit was renamed",
                      () => setRenaming(null),
                    )
                  }
                >
                  <CheckIcon />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Cancel"
                  onClick={() => setRenaming(null)}
                >
                  <XIcon />
                </Button>
              </div>
            ) : (
              <>
                <span className={cn("min-w-0 flex-1 text-sm", !t.active && "text-muted-foreground")}>
                  {t.name}
                  {!t.active && (
                    <Badge variant="secondary" className="ml-2 align-middle">
                      Hidden
                    </Badge>
                  )}
                </span>
                <label className="flex items-center gap-1.5 pr-1 text-xs text-muted-foreground">
                  <Checkbox
                    checked={t.isMarketing}
                    disabled={pending}
                    onCheckedChange={(on) =>
                      run(
                        () => saveTeam({ id: t.id, name: t.name, isMarketing: on === true }),
                        on === true ? `${t.name} counts as Marketing` : `${t.name} no longer counts as Marketing`,
                      )
                    }
                  />
                  Marketing
                </label>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Rename "${t.name}"`}
                  onClick={() => setRenaming({ id: t.id, name: t.name })}
                >
                  <PencilIcon />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={pending}
                  onClick={() =>
                    run(
                      () => setTeamActive(t.id, !t.active),
                      t.active ? `${t.name} is hidden from the form` : `${t.name} is back on the form`,
                    )
                  }
                >
                  {t.active ? <EyeOffIcon /> : <EyeIcon />}
                  {t.active ? "Hide" : "Show"}
                </Button>
              </>
            )}
          </li>
        ))}
      </ol>
      <div className="flex items-center gap-2">
        <Input
          aria-label="New business unit"
          placeholder="New business unit"
          maxLength={100}
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              if (newName.trim())
                run(
                  () => saveTeam({ name: newName, isMarketing: false }),
                  "The business unit was added",
                  () => setNewName(""),
                );
            }
          }}
        />
        <Button
          type="button"
          disabled={pending || !newName.trim()}
          onClick={() =>
            run(
              () => saveTeam({ name: newName, isMarketing: false }),
              "The business unit was added",
              () => setNewName(""),
            )
          }
        >
          <PlusIcon />
          Add
        </Button>
      </div>
    </fieldset>
  );
}
