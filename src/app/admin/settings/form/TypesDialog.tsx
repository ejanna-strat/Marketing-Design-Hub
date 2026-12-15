"use client";

import { ArrowDownIcon, ArrowUpIcon, CheckIcon, EyeIcon, EyeOffIcon, PencilIcon, PlusIcon, XIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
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

  function move(i: number, by: number) {
    const ids = types.map((t) => t.id);
    const [id] = ids.splice(i, 1);
    ids.splice(i + by, 0, id!);
    run(() => reorderRequestTypes(ids), "The order was saved");
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Types of request</DialogTitle>
          <DialogDescription>
            The choices in the form&apos;s Type of Design Request list. Hidden types leave the form, but old requests
            keep theirs. A new type starts at Tier 3 until someone sets it in Hub settings → Tiers.
          </DialogDescription>
        </DialogHeader>

        <ol className={cn("divide-y rounded-lg border", pending && "opacity-60")}>
          {types.map((t, i) => (
            <li key={t.id} className="flex items-center gap-1.5 p-2 pl-3">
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
                    aria-label={`Move "${t.name}" up`}
                    disabled={i === 0 || pending}
                    onClick={() => move(i, -1)}
                  >
                    <ArrowUpIcon />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Move "${t.name}" down`}
                    disabled={i === types.length - 1 || pending}
                    onClick={() => move(i, 1)}
                  >
                    <ArrowDownIcon />
                  </Button>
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
      </DialogContent>
    </Dialog>
  );
}
