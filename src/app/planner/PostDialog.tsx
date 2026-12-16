"use client";

import { Trash2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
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
import { Textarea } from "@/components/ui/textarea";
import type { FieldValue, PlannerField, PlannerPost } from "@/lib/planner";
import { cn } from "@/lib/utils";
import { deletePost, savePost } from "./actions";

// Add or edit a post (owner, Dec 16). Title, date to publish and release time
// are built in; the rest come from the planner's fields. No date = an idea.
export function PostDialog({
  post,
  date,
  fields,
  suggestions,
  onClose,
}: {
  post: PlannerPost | null;
  date: string | null;
  fields: PlannerField[];
  suggestions: Record<string, string[]>;
  onClose: () => void;
}) {
  const router = useRouter();
  const uid = useId();
  const [pending, startTransition] = useTransition();
  const [title, setTitle] = useState(post?.title ?? "");
  const [publishDate, setPublishDate] = useState(post?.publish_date ?? date ?? "");
  const [publishTime, setPublishTime] = useState(post?.publish_time?.slice(0, 5) ?? "");
  const [published, setPublished] = useState(post?.status === "published");
  const [values, setValues] = useState<Record<string, FieldValue>>(post?.fields ?? {});
  const [confirmDelete, setConfirmDelete] = useState(false);

  const isIdea = !publishDate;
  const set = (key: string, value: FieldValue) => setValues((v) => ({ ...v, [key]: value }));

  function save() {
    startTransition(async () => {
      const result = await savePost({
        id: post?.id,
        title,
        status: isIdea ? "idea" : published ? "published" : "planned",
        publish_date: publishDate || null,
        publish_time: publishTime || null,
        fields: values,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(post ? "Post saved" : isIdea ? "Idea added" : "Post added");
      onClose();
      router.refresh();
    });
  }

  function remove() {
    if (!post) return;
    startTransition(async () => {
      const result = await deletePost(post.id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Post deleted");
      onClose();
      router.refresh();
    });
  }

  const label = (text: string, htmlFor: string, required?: boolean) => (
    <Label htmlFor={htmlFor}>
      {text}
      {required && <span className="text-destructive"> *</span>}
    </Label>
  );

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{post ? (post.status === "idea" ? "Idea" : "Post") : "New post"}</DialogTitle>
          <DialogDescription>
            Leave the date empty to keep it as an idea. Required fields apply once it has a date.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            {label("Title of the post", `${uid}-title`, true)}
            <Input
              id={`${uid}-title`}
              value={title}
              maxLength={200}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Happy New Year post"
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-2">
              {label("Date to publish", `${uid}-date`)}
              <Input
                id={`${uid}-date`}
                type="date"
                value={publishDate}
                onChange={(e) => setPublishDate(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              {label("Release time", `${uid}-time`)}
              <Input
                id={`${uid}-time`}
                type="time"
                value={publishTime}
                onChange={(e) => setPublishTime(e.target.value)}
              />
            </div>
            <div className="flex items-end pb-2">
              <label className={cn("flex items-center gap-2 text-sm", isIdea && "text-muted-foreground")}>
                <Checkbox
                  checked={published && !isIdea}
                  disabled={isIdea}
                  onCheckedChange={(c) => setPublished(c === true)}
                />
                Published
              </label>
            </div>
          </div>

          {fields.map((f) => {
            const id = `${uid}-${f.key}`;
            const value = values[f.key];
            const required = f.required && !isIdea;
            return (
              <div key={f.key} className="space-y-2">
                {label(f.label, id, required)}
                {f.help_text && <p className="text-xs text-muted-foreground">{f.help_text}</p>}
                {f.field_type === "long_text" ? (
                  <Textarea
                    id={id}
                    rows={3}
                    maxLength={5000}
                    value={typeof value === "string" ? value : ""}
                    onChange={(e) => set(f.key, e.target.value)}
                  />
                ) : f.field_type === "multi_select" ? (
                  <div className="flex flex-wrap gap-2" role="group" aria-label={f.label}>
                    {f.options.map((o) => {
                      const list = Array.isArray(value) ? value : [];
                      const on = list.includes(o);
                      return (
                        <button
                          key={o}
                          type="button"
                          aria-pressed={on}
                          onClick={() => set(f.key, on ? list.filter((x) => x !== o) : [...list, o])}
                          className={cn(
                            "rounded-full border px-3 py-1 text-sm",
                            on
                              ? "border-brand bg-brand-soft font-medium text-brand"
                              : "text-muted-foreground hover:bg-muted",
                          )}
                        >
                          {o}
                        </button>
                      );
                    })}
                  </div>
                ) : f.field_type === "select" ? (
                  <select
                    id={id}
                    value={typeof value === "string" ? value : ""}
                    onChange={(e) => set(f.key, e.target.value)}
                    className="h-9 w-full rounded-md border bg-transparent px-3 text-sm"
                  >
                    <option value="">—</option>
                    {f.options.map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </select>
                ) : (
                  <>
                    <Input
                      id={id}
                      type={f.field_type === "url" ? "url" : "text"}
                      maxLength={500}
                      list={f.field_type === "suggest" ? `${id}-list` : undefined}
                      placeholder={f.field_type === "url" ? "https://" : undefined}
                      value={typeof value === "string" ? value : ""}
                      onChange={(e) => set(f.key, e.target.value)}
                    />
                    {f.field_type === "suggest" && (
                      <datalist id={`${id}-list`}>
                        {(suggestions[f.key] ?? []).map((o) => (
                          <option key={o} value={o} />
                        ))}
                      </datalist>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>

        <DialogFooter className="gap-2 sm:justify-between">
          {post ? (
            confirmDelete ? (
              <div className="flex items-center gap-2">
                <span className="text-sm">Delete this post?</span>
                <Button variant="destructive" size="sm" disabled={pending} onClick={remove}>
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
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button disabled={pending || !title.trim()} onClick={save}>
              Save
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
