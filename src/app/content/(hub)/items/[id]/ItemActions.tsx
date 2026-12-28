"use client";

import { ArchiveIcon, ArchiveRestoreIcon, PencilIcon } from "lucide-react";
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
import { archiveItem } from "@/app/content/actions";
import { ItemDialog } from "@/app/content/ItemDialog";

export function ItemActions({ item, lists }: { item: ContentItem; lists: ContentLists }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();
  const archived = !!item.archived_at;
  const change = (archive: boolean) =>
    startTransition(async () => {
      const result = await archiveItem(item.id, archive);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setConfirming(false);
      toast.success(archive ? "Archived" : "Restored");
      if (archive) router.push(item.stage === "completed" ? "/content/library" : "/content/in-progress/library");
    });
  return (
    <div className="flex shrink-0 gap-2">
      <Button variant="outline" onClick={() => setEditing(true)}>
        <PencilIcon />
        Edit
      </Button>
      {/* Archive, not delete (owner, Dec 29). */}
      {archived ? (
        <Button variant="outline" disabled={pending} onClick={() => change(false)}>
          <ArchiveRestoreIcon />
          Restore
        </Button>
      ) : (
        <Button variant="ghost" onClick={() => setConfirming(true)}>
          <ArchiveIcon />
          Archive
        </Button>
      )}
      {editing && <ItemDialog item={item} stage={item.stage} lists={lists} onClose={() => setEditing(false)} />}
      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Archive this content?</DialogTitle>
            <DialogDescription>
              It leaves the {item.stage === "completed" ? "Library" : "In progress list"} and only Marketing can still
              see it, under Content Pipeline → Archive. Nothing is deleted, and you can restore it any time.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirming(false)}>
              Keep
            </Button>
            <Button disabled={pending} onClick={() => change(true)}>
              Archive
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
