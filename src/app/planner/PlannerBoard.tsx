"use client";

import { format, parseISO } from "date-fns";
import { ChevronLeftIcon, ChevronRightIcon, LightbulbIcon, PlusIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  type PlannerField,
  type PlannerPost,
  type PlannerView,
  shiftAnchor,
  timeText,
  valueText,
  viewTitle,
} from "@/lib/planner";
import { cn } from "@/lib/utils";
import { movePost, savePost } from "./actions";
import { PostDialog } from "./PostDialog";

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

// Colours by status: planned blue, published green.
const CHIP: Record<PlannerPost["status"], string> = {
  idea: "border-amber-300 bg-amber-50 dark:border-amber-700 dark:bg-amber-950/40",
  planned: "border-brand/40 bg-brand-soft dark:bg-brand/15",
  published: "border-emerald-300 bg-emerald-50 dark:border-emerald-700 dark:bg-emerald-950/40",
};

type Editing = { post: PlannerPost | null; date: string | null };

export function PlannerBoard({
  view,
  anchor,
  today,
  days,
  posts: serverPosts,
  ideas: serverIdeas,
  fields,
  suggestions,
}: {
  view: PlannerView;
  anchor: string;
  today: string;
  days: string[];
  posts: PlannerPost[];
  ideas: PlannerPost[];
  fields: PlannerField[];
  suggestions: Record<string, string[]>;
}) {
  const router = useRouter();
  const [posts, setPosts] = useState(serverPosts);
  const [ideas, setIdeas] = useState(serverIdeas);
  useEffect(() => setPosts(serverPosts), [serverPosts]);
  useEffect(() => setIdeas(serverIdeas), [serverIdeas]);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [newIdea, setNewIdea] = useState("");
  const [, startTransition] = useTransition();

  const month = anchor.slice(0, 7);
  const href = (v: PlannerView, date: string) => `/planner?view=${v}&date=${date}`;
  const byDay = new Map<string, PlannerPost[]>();
  for (const p of posts) {
    const list = byDay.get(p.publish_date!) ?? [];
    list.push(p);
    byDay.set(p.publish_date!, list);
  }
  for (const list of byDay.values())
    list.sort(
      (a, b) => (a.publish_time ?? "99").localeCompare(b.publish_time ?? "99") || a.title.localeCompare(b.title),
    );

  // Drag and drop (owner, Dec 16): ideas onto a day, posts to another day or
  // back to the ideas list. The screen moves first; the save follows.
  function drop(id: string, date: string | null) {
    setDropTarget(null);
    const post = posts.find((p) => p.id === id) ?? ideas.find((p) => p.id === id);
    if (!post || post.publish_date === date) return;
    const moved: PlannerPost =
      date === null
        ? { ...post, status: "idea", publish_date: null }
        : { ...post, status: post.status === "idea" ? "planned" : post.status, publish_date: date };
    setPosts((list) => [...list.filter((p) => p.id !== id), ...(date && days.includes(date) ? [moved] : [])]);
    setIdeas((list) => [...(date === null ? [moved] : []), ...list.filter((p) => p.id !== id)]);
    startTransition(async () => {
      const result = await movePost(id, date);
      if (!result.ok) {
        toast.error(result.error);
        setPosts(serverPosts);
        setIdeas(serverIdeas);
        return;
      }
      router.refresh();
    });
  }

  const dropProps = (target: string | null) => ({
    onDragOver: (e: React.DragEvent) => {
      if (!e.dataTransfer.types.includes("text/plain")) return;
      e.preventDefault();
      setDropTarget(target ?? "ideas");
    },
    onDragLeave: () => setDropTarget((t) => (t === (target ?? "ideas") ? null : t)),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      const id = e.dataTransfer.getData("text/plain");
      if (id) drop(id, target);
    },
  });
  const dragProps = (post: PlannerPost) => ({
    draggable: true,
    onDragStart: (e: React.DragEvent) => {
      e.dataTransfer.setData("text/plain", post.id);
      e.dataTransfer.effectAllowed = "move";
    },
  });

  function addIdea() {
    const title = newIdea.trim();
    if (!title) return;
    setNewIdea("");
    startTransition(async () => {
      const result = await savePost({
        title,
        status: "idea",
        publish_date: null,
        publish_time: null,
        fields: {},
      });
      if (!result.ok) {
        toast.error(result.error);
        setNewIdea(title);
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold">Social Media Planner</h1>
          <p className="text-sm text-muted-foreground">
            Plan the team&apos;s posts. Drag an idea onto a day to plot it, or a post to another day.
          </p>
        </div>
        <Button onClick={() => setEditing({ post: null, date: today })}>
          <PlusIcon />
          New post
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-lg border p-0.5">
          {(["month", "week"] as const).map((v) => (
            <Link
              key={v}
              href={href(v, anchor)}
              className={cn(
                "rounded-md px-3 py-1 text-sm",
                v === view ? "bg-brand-soft font-medium text-brand" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {v === "month" ? "Month" : "Week"}
            </Link>
          ))}
        </div>
        <Button asChild variant="outline" size="icon" aria-label="Previous">
          <Link href={href(view, shiftAnchor(view, anchor, -1))}>
            <ChevronLeftIcon />
          </Link>
        </Button>
        <Button asChild variant="outline" size="icon" aria-label="Next">
          <Link href={href(view, shiftAnchor(view, anchor, 1))}>
            <ChevronRightIcon />
          </Link>
        </Button>
        <Button asChild variant="outline" size="sm">
          <Link href={href(view, today)}>Today</Link>
        </Button>
        <h2 className="ml-1 text-lg font-semibold">{viewTitle(view, anchor)}</h2>
        <div className="ml-auto flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className={cn("size-3 rounded border", CHIP.planned)} /> Planned
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className={cn("size-3 rounded border", CHIP.published)} /> Published
          </span>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_300px]">
        <div className="overflow-x-auto rounded-xl border">
          <div className="grid min-w-[760px] grid-cols-7">
            {WEEKDAYS.map((d, i) => (
              <div
                key={d}
                className={cn(
                  "border-b px-2 py-2 text-center text-xs font-semibold tracking-wide text-muted-foreground uppercase",
                  i >= 5 && "bg-muted/60",
                )}
              >
                {d}
              </div>
            ))}
            {days.map((d, i) => {
              const weekend = i % 7 >= 5;
              const outside = view === "month" && !d.startsWith(month);
              const list = byDay.get(d) ?? [];
              return (
                <div
                  key={d}
                  {...dropProps(d)}
                  className={cn(
                    "group relative flex flex-col gap-1 border-r border-b p-1.5 [&:nth-child(7n)]:border-r-0",
                    view === "month" ? "min-h-32" : "min-h-[26rem]",
                    weekend && "bg-muted/60",
                    outside && "bg-muted/30",
                    dropTarget === d && "bg-brand-soft ring-2 ring-brand ring-inset",
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={cn(
                        "flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-xs font-medium",
                        d === today && "bg-brand text-white",
                        outside && d !== today && "text-muted-foreground/60",
                      )}
                    >
                      {view === "week" || d.endsWith("-01") ? format(parseISO(d), "MMM d") : Number(d.slice(8))}
                    </span>
                    <button
                      type="button"
                      onClick={() => setEditing({ post: null, date: d })}
                      aria-label={`Add a post on ${format(parseISO(d), "MMM d")}`}
                      className="rounded p-0.5 text-muted-foreground opacity-0 group-hover:opacity-100 hover:bg-muted hover:text-foreground focus-visible:opacity-100"
                    >
                      <PlusIcon className="size-4" />
                    </button>
                  </div>
                  {list.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      {...dragProps(p)}
                      onClick={() => setEditing({ post: p, date: p.publish_date })}
                      className={cn(
                        "w-full cursor-grab rounded-md border px-1.5 py-1 text-left text-xs leading-snug active:cursor-grabbing",
                        CHIP[p.status],
                      )}
                    >
                      {p.publish_time && <span className="font-semibold">{timeText(p.publish_time)} · </span>}
                      <span className={view === "month" ? "line-clamp-2" : undefined}>{p.title}</span>
                      {view === "week" && (
                        <span className="mt-1 block space-y-0.5 text-[11px] text-muted-foreground">
                          {["campaign", "asset_type", "platforms"].map((k) =>
                            valueText(p.fields[k]) ? (
                              <span key={k} className="block">
                                {valueText(p.fields[k])}
                              </span>
                            ) : null,
                          )}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              );
            })}
          </div>
        </div>

        <aside
          {...dropProps(null)}
          className={cn(
            "flex flex-col gap-3 self-start rounded-xl border bg-amber-50/50 p-3 dark:bg-amber-950/20 xl:sticky xl:top-20",
            dropTarget === "ideas" && "ring-2 ring-amber-400",
          )}
        >
          <div className="flex items-center gap-2">
            <LightbulbIcon className="size-4 text-amber-600" />
            <h2 className="font-semibold">Ideas</h2>
            <span className="text-xs text-muted-foreground">{ideas.length}</span>
          </div>
          <p className="text-xs text-muted-foreground">
            Jot ideas here, then drag one onto a day when it&apos;s ready. Drag a post here to unschedule it.
          </p>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              addIdea();
            }}
          >
            <Input
              value={newIdea}
              onChange={(e) => setNewIdea(e.target.value)}
              placeholder="Add an idea…"
              maxLength={200}
              className="bg-background"
              aria-label="New idea"
            />
            <Button type="submit" size="icon" variant="outline" disabled={!newIdea.trim()} aria-label="Add idea">
              <PlusIcon />
            </Button>
          </form>
          <div className="flex max-h-[60vh] flex-col gap-2 overflow-y-auto">
            {ideas.map((p) => (
              <button
                key={p.id}
                type="button"
                {...dragProps(p)}
                onClick={() => setEditing({ post: p, date: null })}
                className={cn(
                  "cursor-grab rounded-md border px-2 py-1.5 text-left text-sm active:cursor-grabbing",
                  CHIP.idea,
                )}
              >
                {p.title}
                {valueText(p.fields.campaign) && (
                  <span className="block text-xs text-muted-foreground">{valueText(p.fields.campaign)}</span>
                )}
              </button>
            ))}
            {ideas.length === 0 && <p className="py-4 text-center text-xs text-muted-foreground">No ideas yet.</p>}
          </div>
        </aside>
      </div>

      {editing && (
        <PostDialog
          key={editing.post?.id ?? `new-${editing.date}`}
          post={editing.post}
          date={editing.date}
          fields={fields}
          suggestions={suggestions}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
