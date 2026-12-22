"use client";

import { CheckIcon, EyeIcon, EyeOffIcon, PencilIcon, PlusIcon, XIcon, GripVerticalIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useLeaveGuard } from "@/components/form/UnsavedChangesGuard";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useDragOrder } from "@/components/form/useDragOrder";
import { cn } from "@/lib/utils";
import { reorderRequestTypes, saveRequestType, setRequestTypeActive } from "./actions";
import type { EditorType } from "./FormEditor";

type Result = { ok: true } | { ok: false; error: string };

// Add, rename, hide or reorder the types of request (owner, Dec 15). Types
// are hidden, never deleted, so old requests keep theirs.
export function TypesDialog({ types, onClose }: { types: EditorType[]; onClose: () => void }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [newName, setNewName] = useState("");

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
    types,
    (x) => x.id,
    async (ids) => {
      const result = await reorderRequestTypes(ids);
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

  // A typed name that isn't saved yet asks before closing (owner, Dec 22).
  const dirty =
    !!newName.trim() || (!!renaming && types.find((t) => t.id === renaming.id)?.name !== renaming.name.trim());
  const { tryClose, guard } = useLeaveGuard({
    dirty,
    onClose,
    description: "You typed a name that isn't saved yet.",
  });

  return (
    <Dialog open onOpenChange={(open) => !open && tryClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Types of request</DialogTitle>
          <DialogDescription>
            The choices in the form&apos;s Type of Design Request list. Hidden types leave the form, but old requests
            keep theirs. A new type starts at Tier 3 until someone sets it in Hub settings → Tiers. Drag a row to change
            the order.
          </DialogDescription>
        </DialogHeader>

        <ol ref={drag.listRef} className={cn("divide-y rounded-lg border", pending && !drag.dragging && "opacity-60")}>
          {drag.ordered.map((t, i) => (
            <li
              key={t.id}
              data-id={t.id}
              className={cn(
                "flex items-center gap-1.5 p-2 pl-1 transition-colors",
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
                <form
                  className="flex flex-1 items-center gap-1.5"
                  onSubmit={(e) => {
                    e.preventDefault();
                    run(
                      () => saveRequestType({ id: t.id, name: renaming.name }),
                      "The type was renamed",
                      () => setRenaming(null),
                    );
                  }}
                >
                  <Input
                    aria-label="New name"
                    maxLength={100}
                    value={renaming.name}
                    onChange={(e) => setRenaming({ id: t.id, name: e.target.value })}
                    autoFocus
                  />
                  <Button type="submit" size="icon-sm" aria-label="Save name" disabled={pending}>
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
                </form>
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
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Rename "${t.name}"`}
                    onClick={() => setRenaming({ id: t.id, name: t.name })}
                  >
                    <PencilIcon />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={t.active ? `Hide "${t.name}"` : `Show "${t.name}"`}
                    title={t.active ? "Hide from the form" : "Show on the form"}
                    disabled={pending}
                    onClick={() =>
                      run(
                        () => setRequestTypeActive(t.id, !t.active),
                        t.active ? `${t.name} is hidden from the form` : `${t.name} is back on the form`,
                      )
                    }
                  >
                    {t.active ? <EyeOffIcon /> : <EyeIcon />}
                  </Button>
                </>
              )}
            </li>
          ))}
        </ol>

        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            run(
              () => saveRequestType({ name: newName }),
              "The type was added",
              () => setNewName(""),
            );
          }}
        >
          <Input
            aria-label="New type of request"
            placeholder="New type of request"
            maxLength={100}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
          <Button type="submit" disabled={pending || !newName.trim()}>
            <PlusIcon />
            Add type
          </Button>
        </form>
        <p className="text-xs text-muted-foreground">
          After adding a type, pick it on the left to add its questions, including one marked Output Needed.
        </p>
        {guard}
      </DialogContent>
    </Dialog>
  );
}
