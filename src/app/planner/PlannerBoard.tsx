"use client";

import { format, parseISO } from "date-fns";
import {
  BanIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon,
  LightbulbIcon,
  PlusIcon,
  SparklesIcon,
  Trash2Icon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { PlatformIcons } from "@/components/planner/PlatformIcon";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { formatDateTime } from "@/lib/dates";
import {
  COLOR_FIELD,
  datesOn,
  type PlannerField,
  type PlannerPost,
  type PlannerView,
  type PostStatus,
  type SocialDate,
  shiftAnchor,
  timeText,
  valueText,
  viewTitle,
} from "@/lib/planner";
import { statusLabel } from "@/lib/statuses";
import { cn } from "@/lib/utils";
import { deletePost, movePost, savePost, setPublished } from "./actions";
import { PostDialog } from "./PostDialog";

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const HOURS = Array.from({ length: 24 }, (_, h) => h);
const HOUR_PX = 56;

// Colours by status (owner, Dec 16): placeholder grey dashed (date not final),
// planned blue, published green, ideas yellow.
const CHIP: Record<PostStatus, string> = {
  idea: "border-amber-300 bg-amber-50 dark:border-amber-700 dark:bg-amber-950/40",
  placeholder: "border-dashed border-slate-400 bg-slate-50 dark:border-slate-500 dark:bg-slate-900/40",
  planned: "border-brand/40 bg-brand-soft dark:bg-brand/15",
  published: "border-emerald-300 bg-emerald-50 dark:border-emerald-700 dark:bg-emerald-950/40",
};

type Editing = { post: PlannerPost | null; date: string | null; time?: string | null; title?: string };
type PendingDrop = { id: string; date: string; time?: string | null; reason: string };

export function PlannerBoard({
  view,
  byTime,
  anchor,
  today,
  days,
  posts: serverPosts,
  ideas: serverIdeas,
  fields,
  dates,
  suggestions,
  filed,
}: {
  view: PlannerView;
  byTime: boolean;
  anchor: string;
  today: string;
  days: string[];
  posts: PlannerPost[];
  ideas: PlannerPost[];
  fields: PlannerField[];
  dates: SocialDate[];
  suggestions: Record<string, string[]>;
  // A design request just filed from a post (File Design Request).
  filed: string | null;
}) {
  const router = useRouter();
  const [posts, setPosts] = useState(serverPosts);
  const [ideas, setIdeas] = useState(serverIdeas);
  useEffect(() => setPosts(serverPosts), [serverPosts]);
  useEffect(() => setIdeas(serverIdeas), [serverIdeas]);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [pendingDrop, setPendingDrop] = useState<PendingDrop | null>(null);
  const [deleting, setDeleting] = useState<PlannerPost | null>(null);
  const [newIdea, setNewIdea] = useState("");
  const [, startTransition] = useTransition();
  const gridRef = useRef<HTMLDivElement>(null);

  // The time view opens at 7 AM.
  useEffect(() => {
    if (byTime && gridRef.current) gridRef.current.scrollTop = 7 * HOUR_PX;
  }, [byTime]);

  const month = anchor.slice(0, 7);
  const href = (v: PlannerView, date: string, time = byTime) =>
    `/planner?view=${v}&date=${date}${v === "week" && time ? "&time=1" : ""}`;
  const colorField = fields.find((f) => f.key === COLOR_FIELD);
  const datesByDay = datesOn(days, dates);
  const blockedOn = (d: string) => (datesByDay.get(d) ?? []).filter((x) => x.blocked);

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

  function run(action: () => Promise<{ ok: true } | { ok: false; error: string }>, undo: () => void) {
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        toast.error(result.error);
        undo();
        return;
      }
      router.refresh();
    });
  }
  const restore = () => {
    setPosts(serverPosts);
    setIdeas(serverIdeas);
  };

  // Drag and drop (owner, Dec 16): ideas onto a day, posts to another day or
  // back to the ideas list. Blocked dates ask first. The screen moves first.
  function drop(id: string, date: string | null, time?: string | null, confirmed = false) {
    setDropTarget(null);
    const post = posts.find((p) => p.id === id) ?? ideas.find((p) => p.id === id);
    if (!post) return;
    if (post.publish_date === date && (time === undefined || post.publish_time?.slice(0, 5) === time?.slice(0, 5)))
      return;
    if (date && !confirmed && blockedOn(date).length) {
      setPendingDrop({
        id,
        date,
        time,
        reason: blockedOn(date)
          .map((b) => b.title)
          .join(", "),
      });
      return;
    }
    const moved: PlannerPost =
      date === null
        ? { ...post, status: "idea", publish_date: null }
        : {
            ...post,
            status: post.status === "idea" ? "planned" : post.status,
            publish_date: date,
            ...(time !== undefined ? { publish_time: time } : {}),
          };
    setPosts((list) => [...list.filter((p) => p.id !== id), ...(date && days.includes(date) ? [moved] : [])]);
    setIdeas((list) => [...(date === null ? [moved] : []), ...list.filter((p) => p.id !== id)]);
    run(() => movePost(id, date, time), restore);
  }

  function togglePublished(p: PlannerPost) {
    const next = p.status !== "published";
    setPosts((list) => list.map((x) => (x.id === p.id ? { ...x, status: next ? "published" : "planned" } : x)));
    run(() => setPublished(p.id, next), restore);
  }

  const dropProps = (key: string, date: string | null, time?: string | null) => ({
    onDragOver: (e: React.DragEvent) => {
      if (!e.dataTransfer.types.includes("text/plain")) return;
      e.preventDefault();
      setDropTarget(key);
    },
    onDragLeave: () => setDropTarget((t) => (t === key ? null : t)),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      const id = e.dataTransfer.getData("text/plain");
      if (id) drop(id, date, time);
    },
  });
  const dragProps = (post: PlannerPost) => ({
    draggable: true,
    onDragStart: (e: React.DragEvent) => {
      e.dataTransfer.setData("text/plain", post.id);
      e.dataTransfer.effectAllowed = "move";
    },
  });

  // A click on a day's empty space adds a post there (owner, Dec 16).
  const openBlank = (date: string, time?: string) => (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest("button, a, [data-chip]")) return;
    setEditing({ post: null, date, time: time ?? null });
  };

  function addIdea() {
    const title = newIdea.trim();
    if (!title) return;
    setNewIdea("");
    run(
      () =>
        savePost({
          title,
          status: "idea",
          publish_date: null,
          publish_time: null,
          content_finalized: false,
          published_links: [],
          fields: {},
        }),
      () => setNewIdea(title),
    );
  }

  function confirmDeleteIdea() {
    if (!deleting) return;
    const id = deleting.id;
    setDeleting(null);
    setIdeas((list) => list.filter((p) => p.id !== id));
    run(async () => {
      const result = await deletePost(id);
      if (result.ok) toast.success("Idea deleted");
      return result;
    }, restore);
  }

  const chip = (p: PlannerPost, detailed: boolean) => {
    const campaign = valueText(p.fields[COLOR_FIELD]);
    const color = campaign ? colorField?.option_colors[campaign] : undefined;
    const platforms = Array.isArray(p.fields.platforms) ? p.fields.platforms : [];
    return (
      <div
        key={p.id}
        data-chip
        {...dragProps(p)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" && e.target === e.currentTarget) setEditing({ post: p, date: p.publish_date });
        }}
        onClick={() => setEditing({ post: p, date: p.publish_date })}
        className={cn(
          "group/chip relative w-full cursor-grab rounded-md border px-1.5 py-1 text-left text-xs leading-snug active:cursor-grabbing",
          CHIP[p.status],
        )}
      >
        {p.status !== "idea" && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              togglePublished(p);
            }}
            title={p.status === "published" ? "Published (click to undo)" : "Mark as published"}
            aria-label={p.status === "published" ? `Mark ${p.title} as not published` : `Mark ${p.title} as published`}
            className={cn(
              "absolute top-1 right-1 flex size-4 items-center justify-center rounded border",
              p.status === "published"
                ? "border-emerald-600 bg-emerald-600 text-white"
                : "border-slate-400 bg-background opacity-60 group-hover/chip:opacity-100 hover:border-emerald-600",
            )}
          >
            {p.status === "published" && <CheckIcon className="size-3" />}
          </button>
        )}
        <div className="pr-5">
          {p.publish_time && <span className="font-semibold">{timeText(p.publish_time)} · </span>}
          <span className={detailed ? undefined : "line-clamp-2"}>{p.title}</span>
        </div>
        {campaign && (
          <div className="mt-0.5 flex items-center gap-1 text-[11px] text-muted-foreground">
            <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: color ?? "#94a3b8" }} />
            <span className="truncate">{campaign}</span>
          </div>
        )}
        {detailed && valueText(p.fields.asset_type) && (
          <div className="text-[11px] text-muted-foreground">{valueText(p.fields.asset_type)}</div>
        )}
        {(platforms.length > 0 || p.design || p.status === "placeholder") && (
          <div className="mt-1 flex flex-wrap items-center gap-1">
            <PlatformIcons names={platforms} size={14} />
            {p.status === "placeholder" && (
              <span className="rounded bg-slate-200 px-1 text-[10px] font-medium text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                Placeholder
              </span>
            )}
            {p.design && (
              <span
                className="rounded bg-background/80 px-1 text-[10px] font-medium text-muted-foreground ring-1 ring-border"
                title={`${p.design.code}: ${statusLabel(p.design.status)}`}
              >
                {statusLabel(p.design.status)}
              </span>
            )}
          </div>
        )}
      </div>
    );
  };

  const dayEntries = (d: string) =>
    (datesByDay.get(d) ?? [])
      .filter((x) => x.on_calendar)
      .map((x) => (
        <button
          key={x.id}
          type="button"
          onClick={() => setEditing({ post: null, date: d, time: x.release_time, title: x.title })}
          title="Add a post for this day"
          className={cn(
            "flex w-full items-center gap-1 rounded px-1.5 py-0.5 text-left text-[11px] font-medium",
            x.kind === "holiday"
              ? "bg-rose-100 text-rose-900 dark:bg-rose-500/20 dark:text-rose-100"
              : "bg-violet-100 text-violet-900 dark:bg-violet-500/20 dark:text-violet-100",
          )}
        >
          <SparklesIcon className="size-3 shrink-0" />
          <span className="truncate">
            {x.release_time && `${timeText(x.release_time)} · `}
            {x.title}
          </span>
        </button>
      ));

  const blockedClass = "bg-[repeating-linear-gradient(135deg,transparent_0_8px,rgb(239_68_68/0.08)_8px_16px)]";

  return (
    <div className="space-y-4">
      {filed && (
        <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
          Design request <span className="font-mono font-semibold">{filed}</span> was filed and linked to its post.
        </p>
      )}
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
        {view === "week" && (
          <Button asChild variant={byTime ? "default" : "outline"} size="sm">
            <Link href={href("week", anchor, !byTime)}>
              <ClockIcon />
              By time
            </Link>
          </Button>
        )}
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
        <h2 className="ml-1 text-xl font-semibold">{viewTitle(view, anchor)}</h2>
        <div className="ml-auto flex flex-wrap items-center gap-3">
          <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
            {(["placeholder", "planned", "published"] as const).map((s) => (
              <span key={s} className="inline-flex items-center gap-1.5">
                <span className={cn("size-3 rounded border", CHIP[s])} />
                {s === "placeholder" ? "Placeholder" : s === "planned" ? "Planned" : "Published"}
              </span>
            ))}
            <span className="inline-flex items-center gap-1.5">
              <span className={cn("size-3 rounded border border-red-300", blockedClass)} /> Blocked
            </span>
          </div>
          <Button onClick={() => setEditing({ post: null, date: today })}>
            <PlusIcon />
            New post
          </Button>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_300px]">
        <div className="overflow-x-auto rounded-xl border">
          {byTime ? (
            <div className="min-w-[860px]">
              <div className="grid grid-cols-[64px_repeat(7,1fr)] border-b">
                <div />
                {days.map((d, i) => (
                  <div
                    key={d}
                    className={cn(
                      "border-l px-2 py-2 text-center",
                      i >= 5 && "bg-muted/60",
                      blockedOn(d).length && blockedClass,
                    )}
                  >
                    <div className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                      {WEEKDAYS[i]!.slice(0, 3)}
                    </div>
                    <div
                      className={cn(
                        "mx-auto mt-0.5 flex size-8 items-center justify-center rounded-full text-base font-semibold",
                        d === today && "bg-brand text-white",
                      )}
                    >
                      {Number(d.slice(8))}
                    </div>
                  </div>
                ))}
                {/* Posts with no release time yet, and the day's holidays. */}
                <div className="border-t px-1 py-1 text-right text-[10px] text-muted-foreground">No time</div>
                {days.map((d, i) => (
                  <div
                    key={d}
                    {...dropProps(`${d}-none`, d, null)}
                    onClick={openBlank(d)}
                    className={cn(
                      "min-h-10 space-y-1 border-t border-l p-1",
                      i >= 5 && "bg-muted/60",
                      dropTarget === `${d}-none` && "bg-brand-soft ring-2 ring-brand ring-inset",
                    )}
                  >
                    {dayEntries(d)}
                    {(byDay.get(d) ?? []).filter((p) => !p.publish_time).map((p) => chip(p, false))}
                  </div>
                ))}
              </div>
              <div ref={gridRef} className="max-h-[70vh] overflow-y-auto">
                <div className="grid grid-cols-[64px_repeat(7,1fr)]">
                  {HOURS.map((h) => (
                    <div key={h} className="contents">
                      <div
                        className="border-b px-2 pt-1 text-right text-[11px] text-muted-foreground"
                        style={{ minHeight: HOUR_PX }}
                      >
                        {timeText(`${String(h).padStart(2, "0")}:00`)}
                      </div>
                      {days.map((d, i) => {
                        const key = `${d}-${h}`;
                        const time = `${String(h).padStart(2, "0")}:00`;
                        return (
                          <div
                            key={key}
                            {...dropProps(key, d, time)}
                            onClick={openBlank(d, time)}
                            style={{ minHeight: HOUR_PX }}
                            className={cn(
                              "space-y-1 border-b border-l p-1",
                              i >= 5 && "bg-muted/60",
                              blockedOn(d).length && blockedClass,
                              dropTarget === key && "bg-brand-soft ring-2 ring-brand ring-inset",
                            )}
                          >
                            {(byDay.get(d) ?? [])
                              .filter((p) => p.publish_time && Number(p.publish_time.slice(0, 2)) === h)
                              .map((p) => chip(p, false))}
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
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
                const blocked = blockedOn(d);
                return (
                  <div
                    key={d}
                    {...dropProps(d, d)}
                    onClick={openBlank(d)}
                    className={cn(
                      "group relative flex cursor-pointer flex-col gap-1 border-r border-b p-1.5 [&:nth-child(7n)]:border-r-0",
                      view === "month" ? "min-h-36" : "min-h-[28rem]",
                      weekend && "bg-muted/60",
                      outside && "bg-muted/30",
                      blocked.length > 0 && blockedClass,
                      dropTarget === d && "bg-brand-soft ring-2 ring-brand ring-inset",
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={cn(
                          "flex h-8 min-w-8 items-center justify-center rounded-full px-2 text-base font-semibold",
                          d === today && "bg-brand text-white",
                          outside && d !== today && "text-muted-foreground/50",
                        )}
                      >
                        {view === "week" || d.endsWith("-01") ? format(parseISO(d), "MMM d") : Number(d.slice(8))}
                      </span>
                      <PlusIcon
                        className="size-4 text-muted-foreground opacity-0 group-hover:opacity-100"
                        aria-hidden
                      />
                    </div>
                    {blocked.length > 0 && (
                      <div className="flex items-center gap-1 text-[11px] font-medium text-red-700 dark:text-red-300">
                        <BanIcon className="size-3 shrink-0" />
                        <span className="truncate">Blocked: {blocked.map((b) => b.title).join(", ")}</span>
                      </div>
                    )}
                    {dayEntries(d)}
                    {(byDay.get(d) ?? []).map((p) => chip(p, view === "week"))}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <aside
          {...dropProps("ideas", null)}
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
              <div
                key={p.id}
                {...dragProps(p)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && e.target === e.currentTarget) setEditing({ post: p, date: null });
                }}
                onClick={() => setEditing({ post: p, date: null })}
                className={cn(
                  "group/idea relative cursor-grab rounded-md border px-2 py-1.5 pr-8 text-left text-sm active:cursor-grabbing",
                  CHIP.idea,
                )}
              >
                {p.title}
                {valueText(p.fields[COLOR_FIELD]) && (
                  <span className="block text-xs text-muted-foreground">{valueText(p.fields[COLOR_FIELD])}</span>
                )}
                <span className="block text-[11px] text-muted-foreground">Added {formatDateTime(p.created_at)}</span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setDeleting(p);
                  }}
                  aria-label={`Delete idea ${p.title}`}
                  title="Delete idea"
                  className="absolute top-1.5 right-1.5 rounded p-1 text-muted-foreground opacity-60 group-hover/idea:opacity-100 hover:bg-red-100 hover:text-red-700"
                >
                  <Trash2Icon className="size-3.5" />
                </button>
              </div>
            ))}
            {ideas.length === 0 && <p className="py-4 text-center text-xs text-muted-foreground">No ideas yet.</p>}
          </div>
        </aside>
      </div>

      {editing && (
        <PostDialog
          key={editing.post?.id ?? `new-${editing.date}-${editing.time}-${editing.title}`}
          post={editing.post}
          date={editing.date}
          time={editing.time ?? null}
          title={editing.title ?? ""}
          fields={fields}
          suggestions={suggestions}
          blockedOn={(d) => blockedOn(d).map((b) => b.title)}
          onClose={() => setEditing(null)}
        />
      )}

      <Dialog open={!!pendingDrop} onOpenChange={(o) => !o && setPendingDrop(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>This date is blocked</DialogTitle>
            <DialogDescription>
              {pendingDrop && `${format(parseISO(pendingDrop.date), "MMM d")} is blocked (${pendingDrop.reason}).`} Plot
              the post there anyway?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPendingDrop(null)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                if (pendingDrop) drop(pendingDrop.id, pendingDrop.date, pendingDrop.time, true);
                setPendingDrop(null);
              }}
            >
              Plot anyway
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete this idea?</DialogTitle>
            <DialogDescription>
              &ldquo;{deleting?.title}&rdquo; will be removed for the whole team. This can&apos;t be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(null)}>
              Keep it
            </Button>
            <Button variant="destructive" onClick={confirmDeleteIdea}>
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
