"use client";

import { format, parseISO } from "date-fns";
import {
  MinusIcon,
  RotateCcwIcon,
  AlarmClockIcon,
  CalendarCheckIcon,
  CalendarClockIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon,
  LightbulbIcon,
  PlusIcon,
  SearchIcon,
  SparklesIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
import Link from "next/link";
import { Fragment, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { PlatformIcons } from "@/components/planner/PlatformIcon";
import { TimeInput } from "@/components/planner/TimeInput";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { formatDateTime } from "@/lib/dates";
import { addDays, endOfMonth, startOfWeek } from "date-fns";
import {
  COLOR_FIELD,
  isEmptyValue,
  dateColor,
  dateKind,
  EVENT_KINDS,
  eventOptions,
  dateMatches,
  EVENT_COLOR,
  isAwarenessDay,
  isBirthday,
  datesOn,
  plannerWorkingDayEnd,
  approvalsOk,
  socmedOk,
  matchesSearch,
  searchWords,
  AUDIENCE_LABELS,
  AUDIENCE_STYLES,
  EVENT_TYPE_LABELS,
  artworkReady,
  needsScheduling,
  type PlannerField,
  type PlannerPost,
  type PlannerView,
  type PostStatus,
  type DateCategory,
  type FieldValue,
  type SocialDate,
  STATUS_LABELS,
  shiftAnchor,
  TEMPLATE_STATUS_LABELS,
  timeText,
  valueText,
  viewTitle,
} from "@/lib/planner";
import { statusLabel } from "@/lib/statuses";
import { cn } from "@/lib/utils";
import { deleteIdeas, deletePost, moveEvent, movePost, saveTheme, searchPosts, setQuickStatus } from "./actions";
import { PostDialog } from "./PostDialog";
import { DateDialog } from "./settings/DatesEditor";

// The Show filter's choice for entries; the rest are "event" or category ids.
const ENTRIES = "entries";

type Filters = { status: string[]; campaign: string[]; platform: string[]; artwork: string[] };
const EMPTY_FILTERS: Filters = { status: [], campaign: [], platform: [], artwork: [] };

// Saturday and Sunday shading (owner, Dec 17: a little darker).
const WEEKEND = "bg-slate-200/70 dark:bg-slate-800/70";

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const HOURS = Array.from({ length: 24 }, (_, h) => h);
// Rows of 30 minutes (owner, Dec 16), so a post's tile has room for two lines.
const HOUR_PX = 112;
// How much time a post takes up in the By time view (for side by side).
const CHIP_MINUTES = 30;
const minutesOf = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
// The minute under the pointer in a day column, to the nearest 5.
// `zoom`: the calendar's zoom (owner, Dec 16); positions on screen are scaled.
const minuteIn = (e: React.MouseEvent | React.DragEvent, column: HTMLElement, zoom = 1) => {
  const y = (e.clientY - column.getBoundingClientRect().top) / zoom;
  return Math.max(0, Math.min(23 * 60 + 55, Math.round(((y / HOUR_PX) * 60) / 5) * 5));
};
const minuteAt = (e: React.MouseEvent | React.DragEvent, zoom = 1) => minuteIn(e, e.currentTarget as HTMLElement, zoom);
const ZOOMS = [0.5, 0.6, 0.75, 0.9, 1, 1.15, 1.3];
// Posts that overlap in time sit side by side.
function lanes(list: PlannerPost[]) {
  const sorted = [...list].sort((a, b) => minutesOf(a.publish_time!) - minutesOf(b.publish_time!));
  const ends: number[] = [];
  const placed = sorted.map((post) => {
    const start = minutesOf(post.publish_time!);
    let lane = ends.findIndex((end) => end <= start);
    if (lane === -1) lane = ends.length;
    ends[lane] = start + CHIP_MINUTES;
    return { post, lane };
  });
  const of = Math.max(1, ends.length);
  return placed.map((x) => ({ ...x, of }));
}

// Colours by status (owner, Dec 16): placeholder grey dashed (date not final),
// planned blue, scheduled purple, published green, cancelled faded, ideas yellow.
const CHIP: Record<PostStatus, string> = {
  idea: "border-amber-300 bg-amber-50 dark:border-amber-700 dark:bg-amber-950/40",
  placeholder: "border-dashed border-slate-400 bg-slate-50 dark:border-slate-500 dark:bg-slate-900/40",
  planned: "border-brand/40 bg-brand-soft dark:bg-brand/15",
  scheduled: "border-violet-300 bg-violet-50 dark:border-violet-700 dark:bg-violet-950/40",
  published: "border-emerald-300 bg-emerald-50 dark:border-emerald-700 dark:bg-emerald-950/40",
  cancelled: "border-slate-300 bg-slate-50 text-muted-foreground opacity-60 dark:border-slate-700 dark:bg-slate-900/40",
};

type Editing = {
  post: PlannerPost | null;
  date: string | null;
  time?: string | null;
  title?: string;
  // Duplicate (owner, Dec 17): the post a new one copies.
  copyOf?: PlannerPost;
};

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
  theme,
  upcoming,
  categories,
  internalTypes,
  placeholders,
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
  // The month's theme (owner, Dec 16).
  theme: string;
  // This week and next week, for the Reminders panel.
  upcoming: PlannerPost[];
  // Date categories, for Add special day.
  categories: DateCategory[];
  // Types of internal company events (owner, Dec 23).
  internalTypes: string[];
  // Placeholders up to the end of this month, for Reminders.
  placeholders: PlannerPost[];
}) {
  const [posts, setPosts] = useState(serverPosts);
  const [ideas, setIdeas] = useState(serverIdeas);
  useEffect(() => setPosts(serverPosts), [serverPosts]);
  useEffect(() => setIdeas(serverIdeas), [serverIdeas]);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [dropMinute, setDropMinute] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  // Calendar zoom (owner, Dec 16), kept in this browser.
  const [zoomFactor, setZoomFactor] = useState(1);
  useEffect(() => {
    const saved = Number(localStorage.getItem("planner-zoom"));
    if (ZOOMS.includes(saved)) setZoomFactor(saved);
  }, []);
  const changeZoom = (step: -1 | 0 | 1) => {
    const i = ZOOMS.indexOf(zoomFactor);
    const next = step === 0 ? 1 : ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, i + step))]!;
    setZoomFactor(next);
    localStorage.setItem("planner-zoom", String(next));
  };
  const [blankMenu, setBlankMenu] = useState<{ date: string; time: string | null; x: number; y: number } | null>(null);
  const [marking, setMarking] = useState<{ date: string; kind: "holiday" | "event" } | null>(null);
  // What can be added to the planner (owner, Dec 17): one list for the "+ Add"
  // button and the empty-space menu on the calendar, so a new kind of item is
  // added once. `buttonOnly` items need no date (ideas).
  const addItems = (date: string, time: string | null = null) => [
    {
      key: "entry",
      label: "New entry",
      icon: PlusIcon,
      run: () => setEditing({ post: null, date, time }),
    },
    {
      key: "event",
      label: "Add company event",
      icon: CalendarCheckIcon,
      run: () => setMarking({ date, kind: "event" }),
    },
    {
      key: "holiday",
      // Generic (owner, Dec 23): also adds awareness days and birthdays.
      label: "Add special day",
      icon: SparklesIcon,
      run: () => setMarking({ date, kind: "holiday" }),
    },
    {
      key: "idea",
      label: "New idea",
      icon: LightbulbIcon,
      buttonOnly: true,
      run: () => setEditing({ post: null, date: null }),
    },
  ];
  const [editingDate, setEditingDate] = useState<SocialDate | null>(null);
  // Duplicate an event (owner, Dec 17).
  const [copyingDate, setCopyingDate] = useState<SocialDate | null>(null);
  const [eventMove, setEventMove] = useState<{ id: string; title: string; date: string } | null>(null);
  const [scheduledMove, setScheduledMove] = useState<{ id: string; title: string; date: string; time: string } | null>(
    null,
  );
  // Moving a cancelled post (owner, Dec 17): reopen it as Placeholder or
  // Planned on the new date, or keep it cancelled.
  const [cancelledMove, setCancelledMove] = useState<{
    id: string;
    title: string;
    date: string;
    time: string;
    status: "placeholder" | "planned";
  } | null>(null);
  const [themeText, setThemeText] = useState(theme);
  const [themeOpen, setThemeOpen] = useState(false);
  const [themeFocus, setThemeFocus] = useState(false);
  // Lines the theme takes up (long lines wrap at about 90 characters).
  const themeLines = themeText.split("\n").reduce((n, line) => n + Math.max(1, Math.ceil(line.length / 90)), 0);
  useEffect(() => setThemeText(theme), [theme]);
  const [deleting, setDeleting] = useState<PlannerPost | null>(null);
  // Ideas ticked for deleting together (owner, Dec 16), and the ones waiting
  // for the confirm pop-up.
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulk, setBulk] = useState<string[] | null>(null);
  const toggleSelected = (id: string, on: boolean) =>
    setSelected((set) => {
      const next = new Set(set);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  const [, startTransition] = useTransition();
  const gridRef = useRef<HTMLDivElement>(null);

  // The time view opens at 7 AM.
  useEffect(() => {
    if (byTime && gridRef.current) gridRef.current.scrollTop = 7 * HOUR_PX * zoomFactor;
  }, [byTime, zoomFactor]);

  const month = anchor.slice(0, 7);
  // Ideas added more than a month ago show in Reminders (owner, Dec 16).
  const monthAgo = format(addDays(parseISO(today), -30), "yyyy-MM-dd");
  const href = (v: PlannerView, date: string, time = byTime) =>
    `/planner?view=${v}&date=${date}${v === "week" && time ? "&time=1" : ""}`;
  const colorField = fields.find((f) => f.key === COLOR_FIELD);
  const eventOpts = useMemo(() => eventOptions(fields, internalTypes), [fields, internalTypes]);
  // Show filter (owner, Dec 23): entries, internal / external company events or category ids; empty
  // = show all. Greyed-out days stay shaded whatever is ticked.
  const [dateFilter, setDateFilter] = useState<string[]>([]);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("planner-date-filter") ?? "null");
      // A filter saved before the Internal / External split ("event") means both.
      if (Array.isArray(saved))
        setDateFilter([
          ...new Set(
            saved
              .filter((x) => typeof x === "string")
              .flatMap((x: string) => (x === "event" ? EVENT_KINDS.map((k) => k.value) : [x])),
          ),
        ]);
    } catch {
      // Ignore a damaged saved value.
    }
  }, []);
  const changeDateFilter = (next: string[]) => {
    setDateFilter(next);
    localStorage.setItem("planner-date-filter", JSON.stringify(next));
  };
  const allDatesByDay = datesOn(days, dates);
  const blockedOn = (d: string) => (allDatesByDay.get(d) ?? []).filter((x) => x.blocked);
  const datesByDay = new Map<string, SocialDate[]>();
  for (const [d, list] of allDatesByDay) {
    const kept = dateFilter.length ? list.filter((x) => dateFilter.includes(dateKind(x))) : list;
    if (kept.length) datesByDay.set(d, kept);
  }
  // Entries are a choice in the same Show filter (owner, Dec 23): ticking only
  // Events hides the entries too.
  const entriesOn = !dateFilter.length || dateFilter.includes(ENTRIES);
  // Each kind with how often it falls in this view (entries: how many the
  // other filters and search leave).
  const dateFacet = (entryCount: number) => {
    const counts = new Map<string, number>();
    for (const list of allDatesByDay.values())
      for (const x of list) counts.set(dateKind(x), (counts.get(dateKind(x)) ?? 0) + 1);
    counts.set(ENTRIES, entryCount);
    const kinds = [
      { value: ENTRIES, label: "Entries", color: undefined as string | undefined },
      ...EVENT_KINDS,
      ...categories.map((c) => ({ value: c.id, label: c.name, color: c.color })),
    ];
    return kinds
      .filter((k) => (counts.get(k.value) ?? 0) > 0 || dateFilter.includes(k.value))
      .map((k) => ({ ...k, count: counts.get(k.value) ?? 0 }));
  };

  // Filters (owner, Dec 16): status, campaign, platform and artwork type.
  // Kept in this browser so they stay while moving between months.
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("planner-filters") ?? "null");
      if (saved) setFilters({ ...EMPTY_FILTERS, ...saved });
    } catch {
      // Ignore a damaged saved value.
    }
  }, []);
  const changeFilters = (next: Filters) => {
    setFilters(next);
    localStorage.setItem("planner-filters", JSON.stringify(next));
  };
  const listOf = (v: FieldValue | undefined) => (Array.isArray(v) ? v : v ? [v] : []);
  // Each filter's values on a post.
  const valuesFor: Record<keyof Filters, (p: PlannerPost) => string[]> = {
    status: (p) => [p.status],
    campaign: (p) => listOf(p.fields[COLOR_FIELD]),
    platform: (p) => listOf(p.fields.platforms),
    artwork: (p) => listOf(p.fields.asset_type),
  };
  const passes = (p: PlannerPost, except?: keyof Filters) =>
    (Object.keys(filters) as (keyof Filters)[]).every(
      (k) => k === except || !filters[k].length || valuesFor[k](p).some((x) => filters[k].includes(x)),
    );
  // Search (owner, Dec 17): every word must match the post's text.
  const [search, setSearch] = useState("");
  const words = useMemo(() => searchWords(search), [search]);
  const shown = (p: PlannerPost) => entriesOn && passes(p) && matchesSearch(p, words);
  const shownIdeas = words.length ? ideas.filter((p) => matchesSearch(p, words)) : ideas;
  // A filter's options with how many posts each would show (with the other
  // filters on); options with none are left out unless ticked (owner, Dec 16).
  const facet = (k: keyof Filters, order: string[] = []) => {
    const counts = new Map<string, number>();
    for (const p of posts.filter((x) => passes(x, k)))
      for (const v of valuesFor[k](p)) counts.set(v, (counts.get(v) ?? 0) + 1);
    const values = [...new Set([...order, ...counts.keys(), ...filters[k]])];
    return values
      .filter((v) => (counts.get(v) ?? 0) > 0 || filters[k].includes(v))
      .map((v) => ({ value: v, count: counts.get(v) ?? 0 }));
  };
  const fieldOrder = (key: string) => fields.find((f) => f.key === key)?.options ?? [];
  const activeFilters = Object.values(filters).reduce((n, list) => n + list.length, dateFilter.length);

  // Phone list: days in this month (or week) with a post or holiday, plus today.
  const agendaDays = days.filter(
    (d) =>
      (view === "week" || d.startsWith(anchor.slice(0, 7))) &&
      (d === today || (datesByDay.get(d) ?? []).length > 0 || posts.some((p) => p.publish_date === d && shown(p))),
  );
  const byDay = new Map<string, PlannerPost[]>();
  for (const p of posts.filter(shown)) {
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
    });
  }
  const restore = () => {
    setPosts(serverPosts);
    setIdeas(serverIdeas);
  };

  // Drag and drop (owner, Dec 16): ideas onto a day, posts to another day or
  // back to the ideas list. Greyed-out holidays don't stop it (owner, Dec 16).
  // The screen moves first.
  function drop(
    id: string,
    date: string | null,
    time?: string | null,
    confirmed = false,
    reopenAs?: "placeholder" | "planned",
  ) {
    setDropTarget(null);
    // Events move to another day after a confirm (owner, Dec 17).
    if (id.startsWith("event:")) {
      const event = dates.find((x) => x.id === id.slice(6));
      if (event && date && !dateMatches(event, date)) setEventMove({ id: event.id, title: event.title, date });
      return;
    }
    const post = posts.find((p) => p.id === id) ?? ideas.find((p) => p.id === id);
    if (!post) return;
    if (post.status === "published") {
      toast.error("This entry is published, so it can't be moved. Untick Published first.");
      return;
    }
    // A scheduled post is already queued in the scheduling tool (owner, Dec 16):
    // moving it asks first, with the new date and time to check.
    if (post.status === "scheduled" && !confirmed) {
      if (date === null) {
        toast.error("This entry is scheduled, so it can't go back to Ideas. Untick Scheduled first.");
        return;
      }
      setScheduledMove({
        id,
        title: post.title,
        date,
        time: (time !== undefined ? time : post.publish_time)?.slice(0, 5) ?? "",
      });
      return;
    }
    if (post.status === "cancelled" && date !== null && !confirmed) {
      setCancelledMove({
        id,
        title: post.title,
        date,
        time: (time !== undefined ? time : post.publish_time)?.slice(0, 5) ?? "",
        status: "planned",
      });
      return;
    }
    // Every post needs a Campaign (owner, Dec 16): open the form to add it.
    if (date && isEmptyValue(post.fields[COLOR_FIELD])) {
      toast.error(`Please choose a ${colorField?.label ?? "Campaign"} first.`);
      setEditing({ post, date: post.publish_date });
      return;
    }
    if (
      !reopenAs &&
      post.publish_date === date &&
      (time === undefined || post.publish_time?.slice(0, 5) === time?.slice(0, 5))
    )
      return;
    const moved: PlannerPost =
      date === null
        ? { ...post, status: "idea", publish_date: null }
        : {
            ...post,
            status: reopenAs ?? (post.status === "idea" ? "planned" : post.status),
            publish_date: date,
            ...(time !== undefined ? { publish_time: time } : {}),
          };
    setPosts((list) => [...list.filter((p) => p.id !== id), ...(date && days.includes(date) ? [moved] : [])]);
    setIdeas((list) => [...(date === null ? [moved] : []), ...list.filter((p) => p.id !== id)]);
    run(() => movePost(id, date, time, reopenAs), restore);
  }

  // Ticks on the calendar (owner, Dec 16): Scheduled first, then Published.
  function quick(p: PlannerPost, status: "planned" | "scheduled" | "published") {
    // Both approvals first (owner, Dec 17).
    if (status !== "planned" && !approvalsOk(p.fields)) {
      toast.error(
        "Set BU approval and Marketing Lead's GO to Approved, Go without approval or Not applicable first (open the entry).",
      );
      return;
    }
    // SocMed copy approved too (owner, Dec 17).
    if (status !== "planned" && !socmedOk(p.fields)) {
      toast.error("Set SocMed Copy Status to Approved first (open the entry).");
      return;
    }
    setPosts((list) => list.map((x) => (x.id === p.id ? { ...x, status } : x)));
    run(() => setQuickStatus(p.id, status), restore);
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
  // Published posts stay put (owner, Dec 16): untick Published to move one.
  const dragProps = (post: PlannerPost) => ({
    draggable: post.status !== "published",
    onDragStart: (e: React.DragEvent) => {
      e.dataTransfer.setData("text/plain", post.id);
      e.dataTransfer.effectAllowed = "move";
      // Let the drop reach the times under other posts (owner, Dec 16).
      requestAnimationFrame(() => setDragging(true));
    },
    onDragEnd: () => {
      setDragging(false);
      setDropTarget(null);
      setDropMinute(null);
    },
  });

  // A click on a day's empty space offers New post, Add event, Mark as holiday (order: owner, Dec 17)
  // (owner, Dec 16: some special holidays move every year).
  const openBlank = (date: string, time?: string) => (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest("button, a, [data-chip]")) return;
    setBlankMenu({ date, time: time ?? null, x: e.clientX, y: e.clientY });
  };

  function confirmBulkDelete() {
    if (!bulk) return;
    const ids = bulk;
    setBulk(null);
    setSelected((set) => new Set([...set].filter((id) => !ids.includes(id))));
    setIdeas((list) => list.filter((p) => !ids.includes(p.id)));
    run(async () => {
      const result = await deleteIdeas(ids);
      if (result.ok) toast.success(`${ids.length} idea${ids.length === 1 ? "" : "s"} deleted`);
      return result;
    }, restore);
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

  // `compact` (By time view, owner Dec 16): one line, time and title only.
  // Possible duplicates (owner, Dec 17): posts on the same day with the same
  // title (ignoring case and extra spaces), cancelled ones left out.
  const duplicateIds = useMemo(() => {
    const groups = new Map<string, string[]>();
    for (const p of posts) {
      if (!p.publish_date || p.status === "cancelled") continue;
      const key = `${p.publish_date}|${p.title.trim().toLowerCase().replace(/\s+/g, " ")}`;
      groups.set(key, [...(groups.get(key) ?? []), p.id]);
    }
    return new Set([...groups.values()].filter((ids) => ids.length > 1).flat());
  }, [posts]);

  const chip = (p: PlannerPost, detailed: boolean, compact = false) => {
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
        title={
          duplicateIds.has(p.id)
            ? `Possible duplicate: another entry on this day has the same title${compact ? ` (${p.title})` : ""}`
            : compact
              ? `${p.publish_time ? `${timeText(p.publish_time)} · ` : ""}${p.title}`
              : undefined
        }
        className={cn(
          "group/chip relative w-full rounded-md border px-1.5 text-left text-xs leading-snug",
          p.status === "published" ? "cursor-pointer" : "cursor-grab active:cursor-grabbing",
          compact ? "h-full overflow-hidden py-1" : "py-1",
          CHIP[p.status],
          duplicateIds.has(p.id) && "ring-2 ring-red-500 ring-offset-1 ring-offset-background",
        )}
      >
        {p.status !== "idea" && p.status !== "cancelled" && (
          <span className="absolute top-1 right-1 flex gap-0.5">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                quick(p, p.status === "scheduled" || p.status === "published" ? "planned" : "scheduled");
              }}
              disabled={p.status === "published"}
              title={p.status === "scheduled" ? "Scheduled (click to undo)" : "Mark as scheduled"}
              aria-label={p.status === "scheduled" ? `Unschedule ${p.title}` : `Mark ${p.title} as scheduled`}
              className={cn(
                "flex size-4 items-center justify-center rounded border",
                p.status === "scheduled" || p.status === "published"
                  ? "border-violet-600 bg-violet-600 text-white"
                  : "border-slate-400 bg-background opacity-60 group-hover/chip:opacity-100 hover:border-violet-600",
              )}
            >
              <AlarmClockIcon className="size-2.5" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                quick(p, p.status === "published" ? "scheduled" : "published");
              }}
              disabled={p.status !== "scheduled" && p.status !== "published"}
              title={
                p.status === "published"
                  ? "Published (click to undo)"
                  : p.status === "scheduled"
                    ? "Mark as published"
                    : "Mark as scheduled first"
              }
              aria-label={
                p.status === "published" ? `Mark ${p.title} as not published` : `Mark ${p.title} as published`
              }
              className={cn(
                "flex size-4 items-center justify-center rounded border disabled:cursor-not-allowed disabled:opacity-30",
                p.status === "published"
                  ? "border-emerald-600 bg-emerald-600 text-white"
                  : "border-slate-400 bg-background opacity-60 group-hover/chip:opacity-100 hover:border-emerald-600",
              )}
            >
              {p.status === "published" && <CheckIcon className="size-3" />}
            </button>
          </span>
        )}
        <div className={cn("pr-10", compact && "min-w-0")}>
          {compact && campaign && (
            <span
              className="mr-1 inline-block size-2 rounded-full align-middle"
              style={{ backgroundColor: color ?? "#94a3b8" }}
            />
          )}
          {p.publish_time && (
            <span className="font-semibold">
              {timeText(p.publish_time)}
              {compact ? "" : " · "}
            </span>
          )}
          <span
            className={cn(
              compact ? "block truncate" : detailed ? undefined : "line-clamp-2",
              p.status === "cancelled" && "line-through",
            )}
          >
            {p.title}
          </span>
        </div>
        {!compact && campaign && (
          <div className="mt-0.5 flex items-center gap-1 text-[11px] text-muted-foreground">
            <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: color ?? "#94a3b8" }} />
            <span className="truncate">{campaign}</span>
          </div>
        )}
        {!compact && valueText(p.fields.asset_type) && (
          <div className="text-[11px] text-muted-foreground">{valueText(p.fields.asset_type)}</div>
        )}
        {!compact && (platforms.length > 0 || p.design || p.design_template || p.status === "placeholder") && (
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
            {p.design_template && (
              <span
                className="rounded bg-background/80 px-1 text-[10px] font-medium text-muted-foreground ring-1 ring-border"
                title="Design from a template"
              >
                Template: {TEMPLATE_STATUS_LABELS[p.template_status ?? "not_started"]}
              </span>
            )}
          </div>
        )}
      </div>
    );
  };

  const dayEntries = (d: string) =>
    (datesByDay.get(d) ?? []).map((x) => (
      // Clicking it edits the holiday, not a post (owner, Dec 16); one-off
      // holidays are only edited here. data-chip keeps the day menu closed.
      <div
        key={x.id}
        data-chip
        role="button"
        tabIndex={0}
        draggable={!!x.event_type}
        onDragStart={(e) => {
          e.dataTransfer.setData("text/plain", `event:${x.id}`);
          e.dataTransfer.effectAllowed = "move";
        }}
        onClick={() => setEditingDate(x)}
        onKeyDown={(e) => e.key === "Enter" && setEditingDate(x)}
        title={`${x.title}${x.note ? ` (${x.note})` : ""}: click to edit`}
        className={cn(
          "flex w-full items-center gap-1 rounded border-l-4 px-1.5 py-0.5 text-left text-[11px] font-medium",
          x.event_type ? "cursor-grab active:cursor-grabbing" : "cursor-pointer",
          // A placeholder event (owner, Dec 17): dashed.
          x.tentative && "border border-dashed",
        )}
        style={{ borderLeftColor: dateColor(x), backgroundColor: `${dateColor(x)}1f` }}
      >
        {x.event_type ? (
          <CalendarCheckIcon className="size-3 shrink-0" />
        ) : (
          <SparklesIcon className="size-3 shrink-0" />
        )}
        <span className="min-w-0">
          <span className="block truncate">{x.title}</span>
          {x.event_type && (
            <span className="block truncate font-normal text-muted-foreground">
              {[
                EVENT_TYPE_LABELS[x.event_type],
                x.start_time && `${timeText(x.start_time)}${x.end_time ? `–${timeText(x.end_time)}` : ""}`,
                x.location,
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
          )}
          {/* Internal / External tag (owner, Dec 17). */}
          {x.audience && (
            <span
              className={cn(
                "mt-0.5 mr-1 inline-block rounded px-1 text-[10px] font-medium",
                AUDIENCE_STYLES[x.audience],
              )}
            >
              {AUDIENCE_LABELS[x.audience]}
            </span>
          )}
          {x.tentative && (
            <span className="mt-0.5 inline-block rounded bg-slate-200 px-1 text-[10px] font-medium text-slate-700 dark:bg-slate-700 dark:text-slate-200">
              Placeholder
            </span>
          )}
          {x.on_calendar && <span className="block truncate font-normal text-muted-foreground">Prepare an entry</span>}
        </span>
      </div>
    ));

  // ‹ before Monday and › after Sunday (owner, Dec 16).
  const stepLink = (step: -1 | 1) => (
    <Link
      href={href(view, shiftAnchor(view, anchor, step))}
      aria-label={`${step < 0 ? "Previous" : "Next"} ${view}`}
      className="absolute top-1/2 flex size-6 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
      style={step < 0 ? { left: 4 } : { right: 4 }}
    >
      {step < 0 ? <ChevronLeftIcon className="size-4" /> : <ChevronRightIcon className="size-4" />}
    </Link>
  );

  // Greyed-out holidays (owner, Dec 16): shaded only; posts can still go there.
  const blockedClass = "bg-[repeating-linear-gradient(135deg,transparent_0_8px,rgb(100_116_139/0.14)_8px_16px)]";

  return (
    <div className="space-y-4">
      {filed && (
        <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
          Design request <span className="font-mono font-semibold">{filed}</span> was filed and linked to its entry.
        </p>
      )}
      {/* Stays in view under the planner tabs (owner, Dec 16). */}
      <div className="z-20 -mx-4 flex flex-wrap items-center gap-2 border-b bg-background/95 px-4 py-2 backdrop-blur sm:-mx-6 sm:px-6 md:sticky md:top-[calc(113px+var(--strip-h))] 2xl:-mx-10 2xl:px-10">
        <div className="inline-flex rounded-lg border p-0.5">
          {(["year", "month", "week"] as const).map((v) => (
            <Link
              key={v}
              href={href(v, anchor)}
              className={cn(
                "rounded-md px-3 py-1 text-sm",
                v === view ? "bg-brand-soft font-medium text-brand" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {v === "month" ? "Month" : v === "week" ? "Week" : "Year"}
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
        {/* Jump to any month and year (owner, Dec 16). */}
        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              className="ml-1 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xl font-semibold hover:bg-muted"
            >
              {viewTitle(view, anchor)}
              <ChevronDownIcon className="size-4 text-muted-foreground" />
            </button>
          </PopoverTrigger>
          <PopoverContent className="w-72" align="start">
            <MonthPicker anchor={anchor} today={today} href={(month) => href(view, `${month}-01`)} />
          </PopoverContent>
        </Popover>
        <div className="ml-auto flex flex-wrap items-center gap-3">
          <div className="hidden flex-wrap items-center gap-3 text-xs text-muted-foreground sm:flex">
            {(["placeholder", "planned", "scheduled", "published", "cancelled"] as const).map((s) => (
              <span key={s} className="inline-flex items-center gap-1.5">
                <span className={cn("size-3 rounded border", CHIP[s])} />
                {STATUS_LABELS[s]}
              </span>
            ))}
          </div>
          {/* Zoom the calendar only (owner, Dec 16). */}
          <div className="hidden items-center rounded-lg border md:inline-flex" role="group" aria-label="Calendar zoom">
            <Button
              variant="ghost"
              size="icon"
              className="size-8"
              aria-label="Zoom out"
              disabled={zoomFactor === ZOOMS[0]}
              onClick={() => changeZoom(-1)}
            >
              <MinusIcon />
            </Button>
            <button
              type="button"
              onClick={() => changeZoom(0)}
              title="Back to 100%"
              className="w-12 text-center text-xs tabular-nums text-muted-foreground hover:text-foreground"
            >
              {Math.round(zoomFactor * 100)}%
            </button>
            <Button
              variant="ghost"
              size="icon"
              className="size-8"
              aria-label="Zoom in"
              disabled={zoomFactor === ZOOMS[ZOOMS.length - 1]}
              onClick={() => changeZoom(1)}
            >
              <PlusIcon />
            </Button>
            {zoomFactor !== 1 && (
              <Button
                variant="ghost"
                size="sm"
                className="h-8 border-l text-xs"
                onClick={() => changeZoom(0)}
                title="Back to 100%"
              >
                <RotateCcwIcon />
                100%
              </Button>
            )}
          </div>
          {/* "+ Add" (owner, Dec 17): the same choices as clicking an empty
              space on the calendar, plus New idea; dated ones start today. */}
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
              <Button>
                <PlusIcon />
                Add
                <ChevronDownIcon className="size-4 opacity-80" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              {addItems(today).map((item, i) => (
                <Fragment key={item.key}>
                  {item.buttonOnly && i > 0 && <DropdownMenuSeparator />}
                  <DropdownMenuItem onSelect={item.run}>
                    <item.icon className="size-4" />
                    {item.label}
                  </DropdownMenuItem>
                </Fragment>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <SearchBox value={search} onChange={setSearch} onOpen={(p) => setEditing({ post: p, date: p.publish_date })} />
        <FilterMenu
          label="Status"
          options={facet("status", ["placeholder", "planned", "scheduled", "published", "cancelled"]).map((x) => ({
            ...x,
            label: STATUS_LABELS[x.value as PostStatus] ?? x.value,
          }))}
          value={filters.status}
          onChange={(v) => changeFilters({ ...filters, status: v })}
        />
        <FilterMenu
          label={colorField?.label ?? "Campaign"}
          options={facet("campaign", fieldOrder(COLOR_FIELD)).map((x) => ({
            ...x,
            label: x.value,
            color: colorField?.option_colors[x.value],
          }))}
          value={filters.campaign}
          onChange={(v) => changeFilters({ ...filters, campaign: v })}
        />
        <FilterMenu
          label="Platform"
          options={facet("platform", fieldOrder("platforms")).map((x) => ({ ...x, label: x.value }))}
          value={filters.platform}
          onChange={(v) => changeFilters({ ...filters, platform: v })}
        />
        <FilterMenu
          label={fields.find((f) => f.key === "asset_type")?.label ?? "Artwork Type"}
          options={facet("artwork", fieldOrder("asset_type")).map((x) => ({ ...x, label: x.value }))}
          value={filters.artwork}
          onChange={(v) => changeFilters({ ...filters, artwork: v })}
        />
        <FilterMenu
          label="Show"
          options={dateFacet(posts.filter((p) => passes(p) && matchesSearch(p, words)).length)}
          value={dateFilter}
          onChange={changeDateFilter}
        />
        {activeFilters > 0 && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              changeFilters(EMPTY_FILTERS);
              changeDateFilter([]);
            }}
          >
            Clear filters
          </Button>
        )}
        {(activeFilters > 0 || words.length > 0) && (
          <span className="text-xs text-muted-foreground">
            Showing {posts.filter(shown).length} of {posts.length} posts here
          </span>
        )}
      </div>

      {/* The month's theme (owner, Dec 16): optional, saved when you leave the box. */}
      <div className={cn("flex flex-wrap items-start gap-2", view === "year" && "hidden")}>
        <label htmlFor="month-theme" className="pt-2 text-sm font-medium whitespace-nowrap">
          {format(parseISO(`${month}-01`), "MMMM")} theme
        </label>
        <div className="flex max-w-2xl flex-1 items-start gap-1">
          <Textarea
            id="month-theme"
            rows={themeLines > 2 && !themeOpen && !themeFocus ? 2 : Math.max(1, themeLines)}
            value={themeText}
            maxLength={500}
            onChange={(e) => setThemeText(e.target.value)}
            onFocus={() => setThemeFocus(true)}
            onBlur={() => {
              setThemeFocus(false);
              if (themeText.trim() === theme.trim()) return;
              run(
                () => saveTheme(month, themeText),
                () => setThemeText(theme),
              );
            }}
            className="min-h-9 flex-1 resize-none overflow-hidden py-1.5"
            style={themeLines > 2 && !themeOpen && !themeFocus ? { maxHeight: "3.6rem" } : undefined}
          />
          {themeLines > 2 && !themeFocus && (
            <Button
              variant="ghost"
              size="sm"
              aria-expanded={themeOpen}
              onClick={() => setThemeOpen((o) => !o)}
              title={themeOpen ? "Show less" : "Show all"}
            >
              {themeOpen ? "Less" : "…"}
            </Button>
          )}
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_300px]">
        {/* The zoom buttons resize the Year view too (owner, Dec 23). */}
        {view === "year" && (
          <div className="min-w-0" style={{ zoom: zoomFactor }}>
            <YearView
              year={anchor.slice(0, 4)}
              categories={categories}
              today={today}
              posts={byDay}
              dates={datesByDay}
              blockedOn={blockedOn}
              addItems={addItems}
              openPost={(p) => setEditing({ post: p, date: p.publish_date })}
              openDate={setEditingDate}
              href={(d) => href("week", d)}
              monthHref={(m) => href("month", `${m}-01`)}
            />
          </div>
        )}
        {/* Phones (owner, Dec 17): the days with something on them, as a list. */}
        <div className={cn("space-y-3 md:hidden", view === "year" && "hidden")}>
          {agendaDays.length === 0 && (
            <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">
              Nothing planned {view === "week" ? "this week" : "this month"} yet.
            </p>
          )}
          {agendaDays.map((d) => (
            <section key={d} className={cn("space-y-2 rounded-xl border p-3", blockedOn(d).length && blockedClass)}>
              <div className="flex items-center justify-between">
                <h3 className={cn("text-sm font-semibold", d === today && "text-brand")}>
                  {format(parseISO(d), "EEE, MMM d")}
                  {d === today && " · Today"}
                </h3>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-7"
                  aria-label={`Add on ${format(parseISO(d), "MMM d")}`}
                  onClick={() => setEditing({ post: null, date: d })}
                >
                  <PlusIcon />
                </Button>
              </div>
              {dayEntries(d)}
              {(byDay.get(d) ?? []).map((p) => chip(p, true))}
            </section>
          ))}
        </div>

        <div
          className={cn("hidden overflow-x-auto rounded-xl border", view !== "year" && "md:block")}
          style={{ zoom: zoomFactor }}
        >
          {byTime ? (
            <div className="min-w-[860px]">
              <div className="grid grid-cols-[64px_repeat(7,1fr)] border-b">
                <div />
                {days.map((d, i) => (
                  <div
                    key={d}
                    className={cn(
                      "relative border-l px-2 py-2 text-center",
                      i >= 5 && WEEKEND,
                      blockedOn(d).length && blockedClass,
                    )}
                  >
                    {i === 0 && stepLink(-1)}
                    {i === 6 && stepLink(1)}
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
                      i >= 5 && WEEKEND,
                      dropTarget === `${d}-none` && "bg-brand-soft ring-2 ring-brand ring-inset",
                    )}
                  >
                    {dayEntries(d)}
                    {(byDay.get(d) ?? []).filter((p) => !p.publish_time).map((p) => chip(p, false))}
                  </div>
                ))}
              </div>
              {/* Any minute (owner, Dec 16): a post sits at its exact time;
                  dropping one sets the time to the nearest 5 minutes. */}
              <div ref={gridRef} className="max-h-[70vh] overflow-y-auto">
                <div className="grid grid-cols-[64px_repeat(7,1fr)]" style={{ height: 24 * HOUR_PX }}>
                  <div className="relative">
                    {HOURS.flatMap((h) => [0, 30].map((m) => ({ h, m }))).map(({ h, m }) => (
                      <span
                        key={`${h}-${m}`}
                        className={cn(
                          "absolute right-2 text-[11px]",
                          m ? "text-muted-foreground/60" : "text-muted-foreground",
                        )}
                        style={{ top: h * HOUR_PX + (m / 60) * HOUR_PX + 2 }}
                      >
                        {timeText(`${String(h).padStart(2, "0")}:${m ? "30" : "00"}`)}
                      </span>
                    ))}
                  </div>
                  {days.map((d, i) => {
                    const timed = lanes((byDay.get(d) ?? []).filter((p) => p.publish_time));
                    return (
                      <div
                        key={d}
                        onDragOver={(e) => {
                          if (!e.dataTransfer.types.includes("text/plain")) return;
                          e.preventDefault();
                          setDropTarget(`${d}-t`);
                          setDropMinute(minuteAt(e, zoomFactor));
                        }}
                        onDragLeave={() => setDropTarget((t) => (t === `${d}-t` ? null : t))}
                        onDrop={(e) => {
                          e.preventDefault();
                          const id = e.dataTransfer.getData("text/plain");
                          const m = minuteAt(e, zoomFactor);
                          setDropMinute(null);
                          if (id) drop(id, d, hhmm(m));
                        }}
                        onClick={(e) => {
                          if ((e.target as HTMLElement).closest("button, a, [data-chip]")) return;
                          setBlankMenu({ date: d, time: hhmm(minuteAt(e, zoomFactor)), x: e.clientX, y: e.clientY });
                        }}
                        className={cn(
                          "relative cursor-pointer border-l",
                          i >= 5 && WEEKEND,
                          blockedOn(d).length && blockedClass,
                        )}
                        style={{
                          backgroundImage: `repeating-linear-gradient(to bottom, transparent 0 ${HOUR_PX / 2 - 1}px, var(--border) ${HOUR_PX / 2 - 1}px ${HOUR_PX / 2}px)`,
                        }}
                      >
                        {dropTarget === `${d}-t` && dropMinute !== null && (
                          <div
                            className="pointer-events-none absolute inset-x-0 z-10 border-t-2 border-brand"
                            style={{ top: (dropMinute / 60) * HOUR_PX }}
                          >
                            <span className="rounded-b bg-brand px-1 text-[10px] font-semibold text-white">
                              {timeText(hhmm(dropMinute))}
                            </span>
                          </div>
                        )}
                        {timed.map(({ post, lane, of }) => (
                          <div
                            key={post.id}
                            // Drops land on the time under the pointer even over
                            // another post (owner, Dec 16).
                            onDragOver={(e) => {
                              if (!e.dataTransfer.types.includes("text/plain")) return;
                              e.preventDefault();
                              e.stopPropagation();
                              setDropTarget(`${d}-t`);
                              setDropMinute(minuteIn(e, e.currentTarget.parentElement!, zoomFactor));
                            }}
                            onDrop={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              const id = e.dataTransfer.getData("text/plain");
                              const m = minuteIn(e, e.currentTarget.parentElement!, zoomFactor);
                              setDropMinute(null);
                              if (id) drop(id, d, hhmm(m));
                            }}
                            className={cn("absolute px-0.5", dragging && "pointer-events-none opacity-60")}
                            style={{
                              top: (minutesOf(post.publish_time!) / 60) * HOUR_PX,
                              height: CHIP_MINUTES * (HOUR_PX / 60),
                              left: `${(lane / of) * 100}%`,
                              width: `${100 / of}%`,
                            }}
                          >
                            {chip(post, false, true)}
                          </div>
                        ))}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="grid min-w-[760px] grid-cols-7">
              {WEEKDAYS.map((d, i) => (
                <div
                  key={d}
                  className={cn(
                    "relative border-b px-2 py-2 text-center text-xs font-semibold tracking-wide text-muted-foreground uppercase",
                    i >= 5 && WEEKEND,
                  )}
                >
                  {i === 0 && stepLink(-1)}
                  {d}
                  {i === 6 && stepLink(1)}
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
                      weekend && WEEKEND,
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
                    {dayEntries(d)}
                    {(byDay.get(d) ?? []).map((p) => chip(p, view === "week"))}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex flex-col gap-4 self-start xl:sticky xl:top-[calc(176px+var(--strip-h))]">
          <Reminders
            today={today}
            posts={upcoming}
            open={(p) => setEditing({ post: p, date: p.publish_date })}
            oldIdeas={ideas.filter((p) => p.created_at.slice(0, 10) < monthAgo)}
            placeholders={placeholders}
            dates={dates}
            onDelete={(ids) => setBulk(ids)}
          />
          <aside
            {...dropProps("ideas", null)}
            className={cn(
              "flex flex-col gap-3 rounded-xl border bg-amber-50/50 p-3 dark:bg-amber-950/20",
              dropTarget === "ideas" && "ring-2 ring-amber-400",
            )}
          >
            <div className="flex items-center gap-2">
              <LightbulbIcon className="size-4 text-amber-600" />
              <h2 className="font-semibold">Ideas</h2>
              <span className="text-xs text-muted-foreground">{ideas.length}</span>
            </div>
            <p className="text-xs text-muted-foreground">
              Jot ideas here, then drag one onto a day when it&apos;s ready. Drag an entry here to unschedule it.
            </p>
            {/* Ideas use the full post form (owner, Dec 16), with no date yet. */}
            <Button variant="outline" className="bg-background" onClick={() => setEditing({ post: null, date: null })}>
              <PlusIcon />
              Add an idea
            </Button>
            {selected.size > 0 && (
              <div className="flex items-center gap-2 rounded-md bg-background px-2 py-1.5 text-sm shadow-sm">
                <span className="flex-1">{selected.size} selected</span>
                <Button variant="ghost" size="sm" onClick={() => setSelected(new Set())}>
                  Clear
                </Button>
                <Button variant="destructive" size="sm" onClick={() => setBulk([...selected])}>
                  <Trash2Icon />
                  Delete
                </Button>
              </div>
            )}
            <div className="flex max-h-[60vh] flex-col gap-2 overflow-y-auto">
              {shownIdeas.map((p) => (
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
                    "group/idea relative cursor-grab rounded-md border py-1.5 pr-8 pl-8 text-left text-sm active:cursor-grabbing",
                    CHIP.idea,
                    // A border, not an outline: the list would clip an outline's corners.
                    selected.has(p.id) && "border-brand bg-brand-soft/60",
                  )}
                >
                  <span className="absolute top-2 left-2" onClick={(e) => e.stopPropagation()}>
                    <Checkbox
                      checked={selected.has(p.id)}
                      onCheckedChange={(c) => toggleSelected(p.id, c === true)}
                      aria-label={`Select ${p.title}`}
                    />
                  </span>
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
              {ideas.length > 0 && shownIdeas.length === 0 && (
                <p className="py-4 text-center text-xs text-muted-foreground">No ideas match the search.</p>
              )}
            </div>
          </aside>
        </div>
      </div>

      {editing && (
        <PostDialog
          key={
            editing.post?.id ??
            (editing.copyOf ? `copy-${editing.copyOf.id}` : `new-${editing.date}-${editing.time}-${editing.title}`)
          }
          post={editing.post}
          date={editing.date}
          time={editing.time ?? null}
          title={editing.title ?? ""}
          fields={fields}
          suggestions={suggestions}
          blockedOn={(d) => blockedOn(d).map((b) => b.title)}
          onClose={() => setEditing(null)}
          copyOf={editing.copyOf ?? null}
          onDuplicate={(p) => setEditing({ post: null, date: p.publish_date, copyOf: p })}
        />
      )}

      {blankMenu && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setBlankMenu(null)} aria-hidden />
          <div
            role="menu"
            className="fixed z-50 w-48 rounded-lg border bg-popover p-1 text-sm shadow-lg"
            style={{
              left: Math.min(blankMenu.x, (typeof window === "undefined" ? 1200 : window.innerWidth) - 200),
              top: Math.min(blankMenu.y, (typeof window === "undefined" ? 800 : window.innerHeight) - 100),
            }}
          >
            <p className="px-2 py-1 text-xs text-muted-foreground">
              {format(parseISO(blankMenu.date), "EEE, MMM d")}
              {blankMenu.time && ` · ${timeText(blankMenu.time)}`}
            </p>
            {addItems(blankMenu.date, blankMenu.time)
              .filter((item) => !item.buttonOnly)
              .map((item) => (
                <button
                  key={item.key}
                  type="button"
                  role="menuitem"
                  className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-muted"
                  onClick={() => {
                    item.run();
                    setBlankMenu(null);
                  }}
                >
                  <item.icon className="size-4" />
                  {item.label}
                </button>
              ))}
          </div>
        </>
      )}

      {editingDate && (
        <DateDialog
          date={editingDate}
          categories={categories}
          eventOptions={eventOpts}
          viewFirst
          onDuplicate={(d) => {
            setEditingDate(null);
            setCopyingDate(d);
          }}
          onClose={() => setEditingDate(null)}
        />
      )}
      {copyingDate && (
        <DateDialog
          key={`copy-${copyingDate.id}`}
          date={null}
          copyOf={copyingDate}
          categories={categories}
          eventOptions={eventOpts}
          onClose={() => setCopyingDate(null)}
        />
      )}
      {marking && (
        <DateDialog
          date={null}
          categories={categories}
          eventOptions={eventOpts}
          preset={marking.date}
          kind={marking.kind}
          onClose={() => setMarking(null)}
        />
      )}

      <Dialog open={!!eventMove} onOpenChange={(o) => !o && setEventMove(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Move this company event?</DialogTitle>
            <DialogDescription>
              Move &ldquo;{eventMove?.title}&rdquo; to{" "}
              {eventMove ? format(parseISO(eventMove.date), "EEE, MMM d, yyyy") : ""}?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEventMove(null)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                if (!eventMove) return;
                const move = eventMove;
                setEventMove(null);
                run(
                  () => moveEvent(move.id, move.date),
                  () => {},
                );
              }}
            >
              Move
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!scheduledMove} onOpenChange={(o) => !o && setScheduledMove(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Move a scheduled entry?</DialogTitle>
            <DialogDescription>
              &ldquo;{scheduledMove?.title}&rdquo; is already scheduled. Check the new date and time, and remember to
              change it in the scheduling tool too.
            </DialogDescription>
          </DialogHeader>
          {scheduledMove && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="min-w-0 space-y-1.5">
                <label htmlFor="move-date" className="text-sm font-medium">
                  Date to publish
                </label>
                <input
                  id="move-date"
                  type="date"
                  value={scheduledMove.date}
                  onChange={(e) => setScheduledMove({ ...scheduledMove, date: e.target.value })}
                  className="h-9 w-full rounded-md border bg-transparent px-3 text-sm"
                />
              </div>
              <div className="min-w-0 space-y-1.5">
                <label htmlFor="move-time" className="text-sm font-medium">
                  Release time
                </label>
                <TimeInput
                  id="move-time"
                  label="Release time"
                  value={scheduledMove.time}
                  onChange={(time) => setScheduledMove({ ...scheduledMove, time })}
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setScheduledMove(null)}>
              Cancel
            </Button>
            <Button
              disabled={!scheduledMove?.date}
              onClick={() => {
                if (scheduledMove) drop(scheduledMove.id, scheduledMove.date, scheduledMove.time || null, true);
                setScheduledMove(null);
              }}
            >
              Move
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!cancelledMove} onOpenChange={(o) => !o && setCancelledMove(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Reopen this cancelled entry?</DialogTitle>
            <DialogDescription>
              &ldquo;{cancelledMove?.title}&rdquo; is cancelled. Reopen it on the new date, or just move it and keep it
              cancelled.
            </DialogDescription>
          </DialogHeader>
          {cancelledMove && (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <p className="text-sm font-medium">Reopen as</p>
                <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Reopen as">
                  {(
                    [
                      ["placeholder", "Placeholder", "Date or time not final yet"],
                      ["planned", "Planned", "Set to publish on this date"],
                    ] as const
                  ).map(([value, text, hint]) => (
                    <button
                      key={value}
                      type="button"
                      role="radio"
                      aria-checked={cancelledMove.status === value}
                      onClick={() => setCancelledMove({ ...cancelledMove, status: value })}
                      className={cn(
                        "rounded-lg border px-3 py-1.5 text-left text-sm",
                        cancelledMove.status === value ? "border-brand bg-brand-soft text-brand" : "hover:bg-muted",
                      )}
                    >
                      <span className="block font-medium">{text}</span>
                      <span className="block text-xs text-muted-foreground">{hint}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="min-w-0 space-y-1.5">
                  <label htmlFor="reopen-date" className="text-sm font-medium">
                    Date to publish
                  </label>
                  <input
                    id="reopen-date"
                    type="date"
                    value={cancelledMove.date}
                    onChange={(e) => setCancelledMove({ ...cancelledMove, date: e.target.value })}
                    className="h-9 w-full rounded-md border bg-transparent px-3 text-sm"
                  />
                </div>
                <div className="min-w-0 space-y-1.5">
                  <label htmlFor="reopen-time" className="text-sm font-medium">
                    Release time
                  </label>
                  <TimeInput
                    id="reopen-time"
                    label="Release time"
                    value={cancelledMove.time}
                    onChange={(time) => setCancelledMove({ ...cancelledMove, time })}
                  />
                </div>
              </div>
            </div>
          )}
          <DialogFooter className="gap-2 sm:justify-between">
            <Button
              variant="ghost"
              disabled={!cancelledMove?.date}
              onClick={() => {
                if (cancelledMove) drop(cancelledMove.id, cancelledMove.date, cancelledMove.time || null, true);
                setCancelledMove(null);
              }}
            >
              Keep cancelled, just move
            </Button>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setCancelledMove(null)}>
                Cancel
              </Button>
              <Button
                disabled={!cancelledMove?.date}
                onClick={() => {
                  if (cancelledMove)
                    drop(cancelledMove.id, cancelledMove.date, cancelledMove.time || null, true, cancelledMove.status);
                  setCancelledMove(null);
                }}
              >
                Reopen
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!bulk} onOpenChange={(o) => !o && setBulk(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              Delete {bulk?.length} idea{bulk?.length === 1 ? "" : "s"}?
            </DialogTitle>
            <DialogDescription>
              They&apos;ll be removed for the whole team. This can&apos;t be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBulk(null)}>
              Keep them
            </Button>
            <Button variant="destructive" onClick={confirmBulkDelete}>
              Delete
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

// Month and year picker (owner, Dec 16).
function MonthPicker({ anchor, today, href }: { anchor: string; today: string; href: (month: string) => string }) {
  const [year, setYear] = useState(Number(anchor.slice(0, 4)));
  const current = anchor.slice(0, 7);
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <Button variant="ghost" size="icon" aria-label="Previous year" onClick={() => setYear((y) => y - 1)}>
          <ChevronLeftIcon />
        </Button>
        <span className="font-semibold">{year}</span>
        <Button variant="ghost" size="icon" aria-label="Next year" onClick={() => setYear((y) => y + 1)}>
          <ChevronRightIcon />
        </Button>
      </div>
      <div className="grid grid-cols-3 gap-1">
        {["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].map((m, i) => {
          const key = `${year}-${String(i + 1).padStart(2, "0")}`;
          return (
            <Link
              key={m}
              href={href(key)}
              className={cn(
                "rounded-md px-2 py-1.5 text-center text-sm",
                key === current
                  ? "bg-brand font-medium text-white"
                  : key === today.slice(0, 7)
                    ? "font-medium text-brand ring-1 ring-brand hover:bg-muted"
                    : "hover:bg-muted",
              )}
            >
              {m}
            </Link>
          );
        })}
      </div>
    </div>
  );
}

// Reminders (owner, Dec 16): this week's and next week's posts, and posts in
// the next 5 days that aren't scheduled yet or whose artwork isn't ready.
function Reminders({
  today,
  posts,
  open,
  oldIdeas,
  onDelete,
  placeholders,
  dates,
}: {
  today: string;
  dates: SocialDate[];
  posts: PlannerPost[];
  open: (p: PlannerPost) => void;
  oldIdeas: PlannerPost[];
  onDelete: (ids: string[]) => void;
  // Placeholders up to the end of this month (owner, Dec 16).
  placeholders: PlannerPost[];
}) {
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const fmt = (d: Date) => format(d, "yyyy-MM-dd");
  const weekStart = startOfWeek(parseISO(today), { weekStartsOn: 1 });
  const thisWeekEnd = fmt(addDays(weekStart, 6));
  const nextWeekEnd = fmt(addDays(weekStart, 13));
  // The next 5 working days (owner, Dec 17): weekends and greyed-out holidays don't count.
  const soon = plannerWorkingDayEnd(
    today,
    5,
    dates.filter((d) => d.blocked),
  );
  const live = posts
    .filter((p) => p.publish_date && p.publish_date >= today && p.status !== "published" && p.status !== "cancelled")
    .sort((a, b) =>
      `${a.publish_date}${a.publish_time ?? "99"}`.localeCompare(`${b.publish_date}${b.publish_time ?? "99"}`),
    );
  const monthEnd = format(endOfMonth(parseISO(today)), "yyyy-MM-dd");
  const lastWeek = format(addDays(parseISO(monthEnd), -6), "yyyy-MM-dd");
  const firmUp = placeholders
    .filter((p) => p.publish_date! < today || (today >= lastWeek && p.publish_date! <= monthEnd))
    .sort((a, b) => a.publish_date!.localeCompare(b.publish_date!));
  const attention = live.filter((p) => p.publish_date! <= soon && (needsScheduling(p) || !artworkReady(p)));
  const thisWeek = live.filter((p) => p.publish_date! <= thisWeekEnd);
  const nextWeek = live.filter((p) => p.publish_date! > thisWeekEnd && p.publish_date! <= nextWeekEnd);

  const row = (p: PlannerPost, issues?: string[]) => (
    <li key={p.id}>
      <button
        type="button"
        onClick={() => open(p)}
        className="w-full rounded-md px-2 py-1 text-left text-sm hover:bg-muted"
      >
        <span className="block truncate">{p.title}</span>
        <span className="block text-xs text-muted-foreground">
          {format(parseISO(p.publish_date!), "EEE, MMM d")}
          {p.publish_time && ` · ${timeText(p.publish_time)}`}
          {issues && issues.length > 0 && (
            <span className="text-red-700 dark:text-red-300"> · {issues.join(", ")}</span>
          )}
        </span>
      </button>
    </li>
  );

  return (
    <section className="space-y-3 rounded-xl border p-3">
      <div className="flex items-center gap-2">
        <CalendarClockIcon className="size-4 text-brand" />
        <h2 className="font-semibold">Reminders</h2>
      </div>
      {attention.length > 0 && (
        <div className="space-y-1 rounded-lg bg-red-50 p-2 dark:bg-red-500/10">
          <p className="px-2 text-xs font-semibold text-red-800 dark:text-red-200">
            Needs attention (next 5 working days)
          </p>
          <ul>
            {attention.map((p) =>
              row(p, [
                ...(needsScheduling(p) ? ["not scheduled"] : []),
                ...(!artworkReady(p) ? ["no artwork yet"] : []),
              ]),
            )}
          </ul>
        </div>
      )}
      <div className="space-y-1">
        <p className="px-2 text-xs font-semibold tracking-wide text-brand uppercase">This week</p>
        {thisWeek.length ? (
          <ul>{thisWeek.map((p) => row(p))}</ul>
        ) : (
          <p className="px-2 text-xs text-muted-foreground">Nothing left this week.</p>
        )}
      </div>
      <div className="space-y-1">
        <p className="px-2 text-xs font-semibold tracking-wide text-brand uppercase">Next week</p>
        {nextWeek.length ? (
          <ul>{nextWeek.map((p) => row(p))}</ul>
        ) : (
          <p className="px-2 text-xs text-muted-foreground">Nothing yet.</p>
        )}
      </div>
      {/* Placeholders to firm up (owner, Dec 16): any whose day has passed, and in
          the last 7 days of the month all of this month's. */}
      {firmUp.length > 0 && (
        <div className="space-y-1 rounded-lg bg-slate-100 p-2 dark:bg-slate-800/60">
          <p className="px-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
            Placeholders to firm up ({firmUp.length})
          </p>
          <p className="px-2 text-[11px] text-muted-foreground">
            Give each a final date, or clear its date to move it back to Ideas.
          </p>
          <ul>{firmUp.map((p) => row(p, p.publish_date! < today ? ["date has passed"] : []))}</ul>
        </div>
      )}
      {/* Ideas waiting over a month (owner, Dec 16): plot them or clear them out. */}
      {oldIdeas.length > 0 && (
        <details className="group rounded-lg bg-amber-50 p-2 dark:bg-amber-950/30">
          <summary className="flex cursor-pointer list-none items-center gap-1 px-1 text-xs font-semibold text-amber-900 dark:text-amber-200">
            <ChevronRightIcon className="size-3.5 transition group-open:rotate-90" />
            Ideas older than a month ({oldIdeas.length})
          </summary>
          <div className="mt-2 space-y-1">
            {picked.size > 0 && (
              <div className="flex items-center gap-2 px-1 text-xs">
                <span className="flex-1">{picked.size} selected</span>
                <Button
                  variant="destructive"
                  size="sm"
                  className="h-7"
                  onClick={() => {
                    onDelete([...picked]);
                    setPicked(new Set());
                  }}
                >
                  <Trash2Icon />
                  Delete
                </Button>
              </div>
            )}
            <ul className="max-h-64 overflow-y-auto">
              {oldIdeas.map((p) => (
                <li
                  key={p.id}
                  className="flex items-start gap-2 rounded-md px-1 py-1 hover:bg-amber-100/60 dark:hover:bg-amber-900/30"
                >
                  <Checkbox
                    className="mt-0.5"
                    checked={picked.has(p.id)}
                    aria-label={`Select ${p.title}`}
                    onCheckedChange={(c) =>
                      setPicked((set) => {
                        const next = new Set(set);
                        if (c === true) next.add(p.id);
                        else next.delete(p.id);
                        return next;
                      })
                    }
                  />
                  <button type="button" onClick={() => open(p)} className="min-w-0 flex-1 text-left text-sm">
                    <span className="block truncate">{p.title}</span>
                    <span className="block text-xs text-muted-foreground">
                      Added {format(parseISO(p.created_at.slice(0, 10)), "MMM d, yyyy")}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </details>
      )}
    </section>
  );
}

// A filter button with tick boxes (owner, Dec 16).
export function FilterMenu({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: string; label: string; count: number; color?: string }[];
  value: string[];
  onChange: (value: string[]) => void;
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant={value.length ? "default" : "outline"} size="sm">
          {label}
          {value.length > 0 && <span className="rounded-full bg-white/25 px-1.5 text-xs">{value.length}</span>}
          <ChevronDownIcon />
        </Button>
      </PopoverTrigger>
      {/* Wider, and long names wrap instead of being cut (owner, Dec 23). */}
      <PopoverContent className="w-72 max-w-[calc(100vw-2rem)] p-2" align="start">
        {options.length === 0 ? (
          <p className="p-2 text-sm text-muted-foreground">Nothing to filter in this view.</p>
        ) : (
          <ul className="max-h-72 space-y-0.5 overflow-y-auto">
            {options.map((o) => {
              const on = value.includes(o.value);
              return (
                <li key={o.value}>
                  <label className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted">
                    <Checkbox
                      checked={on}
                      onCheckedChange={(c) =>
                        onChange(c === true ? [...value, o.value] : value.filter((x) => x !== o.value))
                      }
                    />
                    {o.color && (
                      <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: o.color }} />
                    )}
                    <span className="min-w-0 flex-1 break-words">{o.label}</span>
                    <span className="text-xs text-muted-foreground tabular-nums">{o.count}</span>
                  </label>
                </li>
              );
            })}
          </ul>
        )}
        {value.length > 0 && (
          <Button variant="ghost" size="sm" className="mt-1 w-full" onClick={() => onChange([])}>
            Clear
          </Button>
        )}
      </PopoverContent>
    </Popover>
  );
}

// Year view (owner, Dec 23): twelve small months; each day shows markers
// (entries, events, awareness days, birthdays) and non-working holidays are
// light grey. A day opens its week; a month name opens the month. Events are
// yellow-orange; awareness days and birthdays use their category's colour.
const dateMarkers = (categories: DateCategory[]) => {
  const colorOf = (re: RegExp, fallback: string) => categories.find((c) => re.test(c.name))?.color ?? fallback;
  return [
    { key: "event", label: "Company event", color: EVENT_COLOR, test: (x: SocialDate) => !!x.event_type },
    { key: "awareness", label: "Awareness day", color: colorOf(/awareness/i, "#14b8a6"), test: isAwarenessDay },
    { key: "birthday", label: "Birthday", color: colorOf(/birthday/i, "#ef4444"), test: isBirthday },
  ];
};

// Year view dots (owner, Dec 23: easier to see on white): 8px with a thin
// darker outline so pale colours (yellow-orange) still stand out.
const DOT = "shrink-0 rounded-full ring-1 ring-black/30 dark:ring-white/50";

type AddItem = { key: string; label: string; icon: typeof PlusIcon; buttonOnly?: boolean; run: () => void };

function YearView({
  year,
  categories,
  today,
  posts,
  dates,
  blockedOn,
  addItems,
  openPost,
  openDate,
  href,
  monthHref,
}: {
  year: string;
  categories: DateCategory[];
  today: string;
  posts: Map<string, PlannerPost[]>;
  dates: Map<string, SocialDate[]>;
  blockedOn: (d: string) => SocialDate[];
  addItems: (date: string) => AddItem[];
  openPost: (p: PlannerPost) => void;
  openDate: (x: SocialDate) => void;
  href: (date: string) => string;
  monthHref: (month: string) => string;
}) {
  const months = Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}`);
  const markers = dateMarkers(categories);
  // The preview beside a clicked date (owner, Dec 23): one pop-up anchored to
  // whichever day was clicked.
  const [open, setOpen] = useState<string | null>(null);
  const anchorRef = useRef<HTMLElement | null>(null);
  const close = () => setOpen(null);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className={cn(DOT, "size-2.5 bg-brand")} />
          Entry plotted
        </span>
        {markers.map((m) => (
          <span key={m.key} className="inline-flex items-center gap-1.5">
            <span className={cn(DOT, "size-2.5")} style={{ backgroundColor: m.color }} />
            {m.label}
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5">
          <span className="size-3 rounded bg-slate-200 dark:bg-slate-700" />
          Non-working holiday
        </span>
        <span className="ml-auto">Click a date to preview it.</span>
      </div>
      {/* One quarter per row (owner, Dec 23): Q1 Jan–Mar, Q2 Apr–Jun, ... */}
      <div className="space-y-5">
        {[0, 1, 2, 3].map((q) => (
          <div key={q} className="space-y-2">
            <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              Q{q + 1} · {format(parseISO(`${months[q * 3]}-01`), "MMM")}–
              {format(parseISO(`${months[q * 3 + 2]}-01`), "MMM")}
            </p>
            <div className="grid gap-4 md:grid-cols-3">
              {months.slice(q * 3, q * 3 + 3).map((m) => {
                const first = parseISO(`${m}-01`);
                const lead = (first.getDay() + 6) % 7; // Monday first
                const count = endOfMonth(first).getDate();
                return (
                  <section key={m} className="rounded-xl border p-3">
                    <Link
                      href={monthHref(m)}
                      className="mb-2 inline-block text-sm font-semibold hover:text-brand 2xl:text-base"
                    >
                      {format(first, "MMMM")}
                    </Link>
                    <div className="grid grid-cols-7 gap-y-0.5 text-center">
                      {["M", "T", "W", "T", "F", "S", "S"].map((w, i) => (
                        <span key={i} className="pb-1 text-[10px] font-medium text-muted-foreground 2xl:text-xs">
                          {w}
                        </span>
                      ))}
                      {Array.from({ length: lead }, (_, i) => (
                        <span key={`x${i}`} />
                      ))}
                      {Array.from({ length: count }, (_, i) => {
                        const d = `${m}-${String(i + 1).padStart(2, "0")}`;
                        const entries = (posts.get(d) ?? []).filter((p) => p.status !== "cancelled").length;
                        const list = dates.get(d) ?? [];
                        const blocked = blockedOn(d);
                        const marked = markers.filter((mk) => list.some(mk.test));
                        // Greyed-out days are listed even when the Show filter hides them.
                        const named = [...list, ...blocked.filter((x) => !list.includes(x))];
                        const tip = [
                          format(parseISO(d), "EEE, MMM d"),
                          entries ? `${entries} ${entries === 1 ? "entry" : "entries"}` : "",
                          ...named.map(
                            (x) => `${x.event_type ? "Company event" : (x.category?.name ?? "Holiday")}: ${x.title}`,
                          ),
                        ].filter(Boolean);
                        return (
                          <button
                            key={d}
                            type="button"
                            title={tip.join("\n")}
                            aria-label={tip.join(", ")}
                            aria-expanded={open === d}
                            onClick={(e) => {
                              anchorRef.current = e.currentTarget;
                              setOpen(open === d ? null : d);
                            }}
                            className={cn(
                              "mx-auto flex h-10 w-full max-w-12 flex-col items-center justify-start rounded-md pt-1 text-xs tabular-nums hover:bg-muted 2xl:h-12 2xl:max-w-14 2xl:text-sm",
                              blocked.length &&
                                "bg-slate-200 text-muted-foreground hover:bg-slate-300 dark:bg-slate-700/70",
                              d === today && "font-bold text-brand ring-1 ring-brand",
                              open === d && "bg-brand-soft ring-2 ring-brand",
                            )}
                          >
                            {i + 1}
                            <span className="mt-1 flex h-2 gap-0.5">
                              {entries > 0 && <span className={cn(DOT, "size-2 bg-brand 2xl:size-2.5")} />}
                              {marked.map((mk) => (
                                <span
                                  key={mk.key}
                                  className={cn(DOT, "size-2 2xl:size-2.5")}
                                  style={{ backgroundColor: mk.color }}
                                />
                              ))}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <Popover open={!!open} onOpenChange={(o) => !o && close()}>
        <PopoverAnchor virtualRef={anchorRef as React.RefObject<HTMLElement>} />
        <PopoverContent
          side="right"
          align="start"
          collisionPadding={12}
          className="w-80 p-0"
          // A click on the open date is left to its own button (which closes it);
          // a click on another date closes this one and that date opens its own.
          onInteractOutside={(e) => {
            const t = e.target as HTMLElement | null;
            if (t?.closest("[aria-expanded]") && anchorRef.current?.contains(t)) e.preventDefault();
          }}
        >
          {open && (
            <DayPreview
              day={open}
              posts={posts.get(open) ?? []}
              dates={dates.get(open) ?? []}
              blocked={blockedOn(open)}
              addItems={addItems(open).filter((x) => !x.buttonOnly)}
              weekHref={href(open)}
              openPost={(p) => {
                close();
                openPost(p);
              }}
              openDate={(x) => {
                close();
                openDate(x);
              }}
              onAdd={(run) => {
                close();
                run();
              }}
            />
          )}
        </PopoverContent>
      </Popover>
    </div>
  );
}

// What's on one date in the Year view (owner, Dec 23): non-working tag,
// special days, company events and entries; each opens its own window.
const PREVIEW_MAX = 5;
function DayPreview({
  day,
  posts,
  dates,
  blocked,
  addItems,
  weekHref,
  openPost,
  openDate,
  onAdd,
}: {
  day: string;
  posts: PlannerPost[];
  dates: SocialDate[];
  blocked: SocialDate[];
  addItems: AddItem[];
  weekHref: string;
  openPost: (p: PlannerPost) => void;
  openDate: (x: SocialDate) => void;
  onAdd: (run: () => void) => void;
}) {
  const special = dates.filter((x) => !x.event_type);
  const events = dates.filter((x) => x.event_type);
  const row = "flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted";
  const heading = "px-2 pt-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase";
  const empty = !special.length && !events.length && !posts.length;
  return (
    <div className="flex max-h-[70vh] flex-col">
      <div className="space-y-1 border-b px-3 py-2.5">
        <p className="font-semibold">{format(parseISO(day), "EEE, MMM d, yyyy")}</p>
        {blocked.length > 0 && (
          <p className="inline-flex items-center gap-1 rounded bg-slate-200 px-1.5 py-0.5 text-xs font-medium text-slate-700 dark:bg-slate-700 dark:text-slate-200">
            Non-working holiday: {blocked.map((b) => b.title).join(", ")}
          </p>
        )}
      </div>
      <div className="min-h-0 flex-1 space-y-1 overflow-y-auto p-1.5">
        {empty && <p className="px-2 py-3 text-sm text-muted-foreground">Nothing on this day.</p>}
        {special.length > 0 && (
          <div>
            <p className={heading}>Special days</p>
            {special.map((x) => (
              <button key={x.id} type="button" className={row} onClick={() => openDate(x)}>
                <span className="mt-1.5 size-2 shrink-0 rounded-full" style={{ backgroundColor: dateColor(x) }} />
                <span className="min-w-0">
                  <span className="block truncate font-medium">{x.title}</span>
                  <span className="block text-xs text-muted-foreground">
                    {[x.category?.name, x.blocked && "Non-working", x.on_calendar && "Prepare an entry"]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
              </button>
            ))}
          </div>
        )}
        {events.length > 0 && (
          <div>
            <p className={heading}>Company events</p>
            {events.map((x) => (
              <button key={x.id} type="button" className={row} onClick={() => openDate(x)}>
                <CalendarCheckIcon className="mt-0.5 size-4 shrink-0" style={{ color: EVENT_COLOR }} />
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-1">
                    <span className="truncate font-medium">{x.title}</span>
                    {x.audience && (
                      <span className={cn("rounded px-1 text-[10px] font-medium", AUDIENCE_STYLES[x.audience])}>
                        {AUDIENCE_LABELS[x.audience]}
                      </span>
                    )}
                    {x.tentative && (
                      <span className="rounded bg-slate-200 px-1 text-[10px] font-medium text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                        Placeholder
                      </span>
                    )}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {[
                      x.event_type && EVENT_TYPE_LABELS[x.event_type],
                      x.start_time && `${timeText(x.start_time)}${x.end_time ? `–${timeText(x.end_time)}` : ""}`,
                      x.location,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
              </button>
            ))}
          </div>
        )}
        {posts.length > 0 && (
          <div>
            <p className={heading}>Entries</p>
            {posts.slice(0, PREVIEW_MAX).map((p) => (
              <button key={p.id} type="button" className={row} onClick={() => openPost(p)}>
                <span className={cn("mt-1 size-3 shrink-0 rounded border", CHIP[p.status])} />
                <span className="min-w-0 flex-1">
                  <span className={cn("block truncate font-medium", p.status === "cancelled" && "line-through")}>
                    {p.title}
                  </span>
                  <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    {p.publish_time ? timeText(p.publish_time) : "No time yet"} · {STATUS_LABELS[p.status]}
                    <PlatformIcons names={listValue(p.fields.platforms)} size={12} />
                  </span>
                </span>
              </button>
            ))}
            {posts.length > PREVIEW_MAX && (
              <Link href={weekHref} className={cn(row, "text-brand")}>
                +{posts.length - PREVIEW_MAX} more in this week
              </Link>
            )}
          </div>
        )}
      </div>
      <div className="flex items-center gap-2 border-t px-3 py-2">
        <Button asChild variant="outline" size="sm">
          <Link href={weekHref}>Open week</Link>
        </Button>
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <Button size="sm" className="ml-auto">
              <PlusIcon />
              Add
              <ChevronDownIcon className="size-4 opacity-80" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            {addItems.map((item) => (
              <DropdownMenuItem key={item.key} onSelect={() => onAdd(item.run)}>
                <item.icon className="size-4" />
                {item.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}

const listValue = (v: FieldValue | undefined) => (Array.isArray(v) ? v : v ? [v] : []);

// Search box (owner, Dec 17): typing filters the calendar and Ideas straight
// away; the list underneath also finds matches in other months and in Ideas.
function SearchBox({
  value,
  onChange,
  onOpen,
}: {
  value: string;
  onChange: (v: string) => void;
  onOpen: (p: PlannerPost) => void;
}) {
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState<PlannerPost[] | null>(null);
  const [loading, setLoading] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const q = value.trim();
    if (q.length < 2) {
      setResults(null);
      return;
    }
    setLoading(true);
    let live = true;
    const timer = setTimeout(() => {
      searchPosts(q).then((r) => {
        if (!live) return;
        setResults(r);
        setLoading(false);
      });
    }, 300);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [value]);
  // Close the list on a click elsewhere.
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [open]);
  const when = (p: PlannerPost) =>
    p.publish_date
      ? `${format(parseISO(p.publish_date), "EEE, MMM d, yyyy")}${p.publish_time ? ` · ${timeText(p.publish_time)}` : ""}`
      : "Idea (no date)";
  return (
    <div ref={boxRef} className="relative w-full sm:w-72">
      <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={value}
        placeholder="Search entries, campaigns, MDR-…"
        aria-label="Search entries"
        className="h-8 pr-8 pl-8"
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            if (value) onChange("");
            else setOpen(false);
          }
        }}
      />
      {value && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => {
            onChange("");
            setOpen(false);
          }}
          className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:bg-muted"
        >
          <XIcon className="size-3.5" />
        </button>
      )}
      {open && value.trim().length >= 2 && (
        <div className="absolute top-full left-0 z-40 mt-1 max-h-80 w-full min-w-72 overflow-y-auto rounded-md border bg-popover p-1 text-sm shadow-md">
          <p className="px-2 py-1 text-xs text-muted-foreground">
            {loading ? "Searching all entries…" : `All dates and Ideas · ${results?.length ?? 0} found`}
          </p>
          {!loading && results?.length === 0 && <p className="px-2 py-2 text-muted-foreground">No entries match.</p>}
          {results?.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setOpen(false);
                onOpen(p);
              }}
              className="flex w-full flex-col items-start rounded px-2 py-1.5 text-left hover:bg-muted"
            >
              <span className="w-full truncate font-medium">{p.title}</span>
              <span className="text-xs text-muted-foreground">
                {when(p)} · {STATUS_LABELS[p.status]}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
