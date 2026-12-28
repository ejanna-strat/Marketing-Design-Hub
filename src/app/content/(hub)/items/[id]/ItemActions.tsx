"use client";

import { PencilIcon, Trash2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { ContentItem } from "@/lib/content";
import type { ContentLists } from "@/lib/content-data";
import { deleteItem } from "@/app/content/actions";
import { ItemDialog } from "@/app/content/ItemDialog";

export function ItemActions({ item, lists }: { item: ContentItem; lists: ContentLists }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();
  return (
    <div className="flex gap-2">
      <Button variant="outline" onClick={() => setEditing(true)}>
        <PencilIcon />
        Edit
      </Button>
      <Button variant="ghost" className="text-destructive" onClick={() => setConfirming(true)}>
        <Trash2Icon />
        Delete
      </Button>
      {editing && <ItemDialog item={item} stage={item.stage} lists={lists} onClose={() => setEditing(false)} />}
      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete this content?</DialogTitle>
            <DialogDescription>
              It and its Account-Based Marketing records are removed from the hub. This can&apos;t be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirming(false)}>
              Keep
            </Button>
            <Button
              variant="destructive"
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  const result = await deleteItem(item.id);
                  if (!result.ok) {
                    toast.error(result.error);
                    return;
                  }
                  toast.success("Deleted");
                  router.push(item.stage === "completed" ? "/content/library" : "/content/in-progress");
                })
              }
            >
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
