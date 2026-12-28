"use client";

import { ArrowDownAZIcon, GripVerticalIcon } from "lucide-react";
import { toast } from "sonner";
import { useDragOrder } from "@/components/form/useDragOrder";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Result = { ok: true } | { ok: false; error: string };

// A settings list you can reorder by dragging the grip (or the arrow keys on
// it) and sort A–Z (owner, Dec 28), like the planner's option lists.
export function DragList<T extends { id: string; name: string }>({
  items,
  save,
  row,
  disabled,
}: {
  items: T[];
  save: (ids: string[]) => Promise<Result>;
  row: (item: T) => React.ReactNode;
  disabled?: boolean;
}) {
  const drag = useDragOrder(
    items,
    (i) => i.id,
    async (ids) => {
      const result = await save(ids);
      if (!result.ok) toast.error(result.error);
      return result.ok;
    },
    disabled,
  );
  return (
    <div className="space-y-2">
      <ol ref={drag.listRef} className="divide-y rounded-lg border">
        {drag.ordered.map((item, i) => (
          <li
            key={item.id}
            data-id={item.id}
            className={cn(
              "flex flex-wrap items-center gap-2 py-2 pr-3 pl-1",
              drag.dragging === item.id && "bg-brand-soft",
            )}
          >
            <button
              type="button"
              aria-label={`Move ${item.name}`}
              title="Drag to reorder"
              onPointerDown={(e) => drag.startDrag(e, item.id)}
              onKeyDown={(e) => drag.nudge(e, i)}
              className="cursor-grab touch-none p-1 text-muted-foreground hover:text-foreground"
            >
              <GripVerticalIcon className="size-4" />
            </button>
            {row(item)}
          </li>
        ))}
      </ol>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={disabled || items.length < 2}
        onClick={async () => {
          const sorted = [...items].sort((a, b) => a.name.localeCompare(b.name)).map((i) => i.id);
          const result = await save(sorted);
          if (!result.ok) toast.error(result.error);
          else toast.success("Sorted A–Z");
        }}
      >
        <ArrowDownAZIcon />
        Sort A–Z
      </Button>
    </div>
  );
}
