"use client";

import { format } from "date-fns";
import { BanIcon, CalendarPlusIcon, CopyIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useState, useTransition } from "react";
import { UnsavedChangesGuard } from "@/components/form/UnsavedChangesGuard";
import { TimeInput } from "@/components/planner/TimeInput";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  dateColor,
  type DateCategory,
  dateRuleText,
  AUDIENCE_LABELS,
  AUDIENCE_STYLES,
  type EventAudience,
  EVENT_TYPE_LABELS,
  type EventType,
  MONTH_NAMES,
  OPTION_COLORS,
  type SocialDate,
  timeText,
  WEEKDAY_NAMES,
} from "@/lib/planner";
import { cn } from "@/lib/utils";
import { type DateInput, deleteCategory, deleteDate, saveCategory, saveDate } from "../actions";

// Holidays and awareness days (owner, Dec 16): every year on the same day,
// shown on the calendar (with an optional release time) and / or blocked
// (shaded only; posts can still be added, owner Dec 16).
export function DatesEditor({ dates: all, categories }: { dates: SocialDate[]; categories: DateCategory[] }) {
  // Only the yearly ones (owner, Dec 16); one-off holidays marked on the
  // calendar are edited there.
  const dates = all.filter((d) => d.year === null && !d.event_type);
  const [editing, setEditing] = useState<SocialDate | "new" | null>(null);
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
          <div className="space-y-1.5">
            <CardTitle>Holidays and awareness days</CardTitle>
            <CardDescription>
              Holidays and special days that repeat every year. Greyed-out dates are shaded on the calendar; entries can
              still be added there. One-off holidays are marked (and edited) on the calendar itself.
            </CardDescription>
          </div>
          <Button onClick={() => setEditing("new")}>
            <PlusIcon />
            Add date
          </Button>
        </CardHeader>
        <CardContent>
          {dates.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">No dates yet.</p>
          ) : (
            <ul className="divide-y rounded-lg border">
              {dates.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                  <span className="w-44 shrink-0 text-sm font-medium">{dateRuleText(d)}</span>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{d.title}</p>
                    <p className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <span className="size-2 rounded-full" style={{ backgroundColor: dateColor(d) }} />
                        {d.category?.name ?? (d.event_type ? EVENT_TYPE_LABELS[d.event_type] : "")}
                      </span>
                      {d.on_calendar && (
                        <span className="inline-flex items-center gap-1">
                          <CalendarPlusIcon className="size-3" /> Reminder: prepare an entry
                        </span>
                      )}
                      {d.blocked && (
                        <span className="inline-flex items-center gap-1">
                          <BanIcon className="size-3" /> Non-working holiday
                        </span>
                      )}
                    </p>
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => setEditing(d)}>
                    <PencilIcon />
                    Edit
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
        {editing && (
          <DateDialog
            key={editing === "new" ? "new" : editing.id}
            date={editing === "new" ? null : editing}
            categories={categories}
            onClose={() => setEditing(null)}
          />
        )}
      </Card>
      <CategoriesCard categories={categories} />
    </div>
  );
}

// Categories for the dates (owner, Dec 16): Holiday, Awareness day, Birthday
// and any the team adds, each with a colour on the calendar.
function CategoriesCard({ categories }: { categories: DateCategory[] }) {
  const [pending, startTransition] = useTransition();
  const [name, setName] = useState("");
  const [color, setColor] = useState(OPTION_COLORS[5]!);
  function run(action: () => Promise<{ ok: true } | { ok: false; error: string }>, done?: () => void) {
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      done?.();
    });
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>Categories</CardTitle>
        <CardDescription>Each date has a category. Its colour shows on the calendar.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <ul className="divide-y rounded-lg border">
          {categories.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-3 px-3 py-2">
              <ColorPick
                value={c.color}
                onChange={(next) => run(() => saveCategory({ id: c.id, name: c.name, color: next }))}
              />
              <Input
                defaultValue={c.name}
                maxLength={60}
                className="h-8 max-w-60"
                aria-label="Category name"
                onBlur={(e) => {
                  if (e.target.value.trim() && e.target.value.trim() !== c.name)
                    run(() => saveCategory({ id: c.id, name: e.target.value, color: c.color }));
                }}
              />
              <Button
                variant="ghost"
                size="sm"
                className="ml-auto text-destructive"
                disabled={pending}
                onClick={() => run(() => deleteCategory(c.id))}
              >
                <Trash2Icon />
                Delete
              </Button>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center gap-2">
          <ColorPick value={color} onChange={setColor} />
          <Input
            value={name}
            maxLength={60}
            onChange={(e) => setName(e.target.value)}
            placeholder="New category, e.g. Birthday"
            className="h-9 max-w-60"
          />
          <Button
            variant="outline"
            disabled={!name.trim() || pending}
            onClick={() =>
              run(
                () => saveCategory({ name, color }),
                () => setName(""),
              )
            }
          >
            <PlusIcon />
            Add category
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

// A colour dot that opens the colour choices (owner, Dec 16: not all shown).
export function ColorPick({ value, onChange }: { value: string; onChange: (color: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="Choose colour"
          className="size-6 shrink-0 rounded-full ring-1 ring-border"
          style={{ backgroundColor: value }}
        />
      </PopoverTrigger>
      <PopoverContent className="w-auto p-2" align="start">
        <div className="grid grid-cols-5 gap-1.5">
          {OPTION_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={c}
              onClick={() => {
                onChange(c);
                setOpen(false);
              }}
              className={cn(
                "size-6 rounded-full ring-offset-2 ring-offset-background",
                value === c && "ring-2 ring-foreground",
              )}
              style={{ backgroundColor: c }}
            />
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

// Add or edit a holiday / awareness day (owner, Dec 16): on a date or on the
// Nth weekday of a month, every year or one year only. Also opened from the
// calendar ("Mark as holiday") with that day filled in, for one year.
export function DateDialog({
  date,
  categories,
  preset,
  kind = "holiday",
  viewFirst = false,
  copyOf = null,
  onDuplicate,
  onClose,
}: {
  date: SocialDate | null;
  categories: DateCategory[];
  // A day picked on the calendar ("yyyy-MM-dd").
  preset?: string;
  // An event (owner, Dec 16): Live / Online / Hybrid, a post reminder, no
  // category and no greying out.
  kind?: "holiday" | "event";
  // From the calendar a saved holiday or event opens read-only first; the
  // pencil switches to editing (owner, Dec 17).
  viewFirst?: boolean;
  // Duplicate an event (owner, Dec 17): a new event filled in from this one.
  copyOf?: SocialDate | null;
  onDuplicate?: (date: SocialDate) => void;
  onClose: () => void;
}) {
  const [editMode, setEditMode] = useState(!date || !viewFirst);
  // Where the form's values come from: the saved row, or the event being copied.
  const src = date ?? copyOf;
  const isEvent = src ? !!src.event_type : kind === "event";
  const [eventType, setEventType] = useState<EventType>(src?.event_type ?? "live");
  const [pending, startTransition] = useTransition();
  const [title, setTitle] = useState(src?.title ?? "");
  const [categoryId, setCategoryId] = useState(src?.category?.id ?? categories[0]?.id ?? "");
  const [rule, setRule] = useState<SocialDate["rule"]>(src?.rule ?? "date");
  const [month, setMonth] = useState(src?.month ?? (preset ? Number(preset.slice(5, 7)) : 1));
  const [day, setDay] = useState(src?.day ?? (preset ? Number(preset.slice(8, 10)) : 1));
  const [nth, setNth] = useState(src?.nth ?? 1);
  const [weekday, setWeekday] = useState(src?.weekday ?? 0);
  const [yearly, setYearly] = useState(src ? src.year === null : !preset);
  const [year, setYear] = useState(src?.year ?? (preset ? Number(preset.slice(0, 4)) : new Date().getFullYear()));
  // From the calendar, "Prepare a post" starts unticked (owner, Dec 16).
  const [onCalendar, setOnCalendar] = useState(src?.on_calendar ?? (isEvent || !preset));
  const [blocked, setBlocked] = useState(src?.blocked ?? true);
  const [note, setNote] = useState(src?.note ?? "");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const daysIn = new Date(Date.UTC(yearly ? 2024 : year, month, 0)).getUTCDate();

  function run(action: () => Promise<{ ok: true } | { ok: false; error: string }>, success: string) {
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(success);
      onClose();
    });
  }
  // Events (owner, Dec 16): one date, a time from – to and a location.
  const [eventDate, setEventDate] = useState(() => {
    if (src?.event_type && src.year && src.day)
      return `${src.year}-${String(src.month).padStart(2, "0")}-${String(src.day).padStart(2, "0")}`;
    return preset ?? "";
  });
  const [startTime, setStartTime] = useState(src?.start_time?.slice(0, 5) ?? "");
  const [endTime, setEndTime] = useState(src?.end_time?.slice(0, 5) ?? "");
  const [location, setLocation] = useState(src?.location ?? "");
  const [tentative, setTentative] = useState(src?.tentative ?? false);
  // Internal or External (owner, Dec 17); new events start on External.
  const [audience, setAudience] = useState<EventAudience | null>(src ? src.audience : "external");
  const input = (): DateInput => ({
    id: date?.id,
    title,
    category_id: isEvent ? null : categoryId,
    event_type: isEvent ? eventType : null,
    start_time: isEvent ? startTime || null : null,
    end_time: isEvent ? endTime || null : null,
    location: isEvent ? location : "",
    tentative: isEvent ? tentative : false,
    audience: isEvent ? audience : null,
    month: isEvent ? Number(eventDate.slice(5, 7)) || 1 : month,
    rule: isEvent ? "date" : rule,
    day: isEvent ? Number(eventDate.slice(8, 10)) || 1 : rule === "date" ? Math.min(day, daysIn) : null,
    nth: !isEvent && rule === "nth_weekday" ? nth : null,
    weekday: !isEvent && rule === "nth_weekday" ? weekday : null,
    year: isEvent ? Number(eventDate.slice(0, 4)) || null : yearly ? null : year,
    on_calendar: onCalendar,
    release_time: null,
    blocked,
    note,
  });
  const select = "h-9 w-full min-w-0 rounded-md border bg-transparent px-3 text-sm";
  // Like posts (owner, Dec 16): a click outside or Escape asks first; Save
  // lights up only after a change.
  const [initial] = useState(() => JSON.stringify(input()));
  // A copy is always new, so Save is on from the start.
  const dirty = !!copyOf || JSON.stringify(input()) !== initial;
  const norm = (t: string) => t.trim().toLowerCase().replace(/\s+/g, " ");
  const copyDate = copyOf?.year
    ? `${copyOf.year}-${String(copyOf.month).padStart(2, "0")}-${String(copyOf.day).padStart(2, "0")}`
    : "";
  const sameAsCopy = !!copyOf && norm(title) === norm(copyOf.title) && eventDate === copyDate;
  const [leaving, setLeaving] = useState(false);
  const requestClose = () => (dirty ? setLeaving(true) : onClose());
  const canSave = !pending && dirty && !!title.trim() && (isEvent ? !!eventDate : !!categoryId);
  const saveNow = () => run(() => saveDate(input()), "Saved");

  return (
    <Dialog open onOpenChange={(o) => !o && requestClose()}>
      <DialogContent
        // Events are wider so the form fits one screen (owner, Dec 17).
        className={cn("max-h-[90vh] overflow-x-hidden overflow-y-auto", isEvent ? "sm:max-w-lg" : "sm:max-w-md")}
        onPointerDownOutside={(e) => {
          e.preventDefault();
          if (editMode) setLeaving(true);
          else onClose();
        }}
        onEscapeKeyDown={(e) => {
          e.preventDefault();
          if (editMode) setLeaving(true);
          else onClose();
        }}
      >
        {!editMode && (
          <Button
            variant="ghost"
            size="icon"
            className="absolute top-2 right-10"
            aria-label="Edit"
            title="Edit"
            onClick={() => setEditMode(true)}
          >
            <PencilIcon />
          </Button>
        )}
        {!editMode && date?.event_type && onDuplicate && (
          <Button
            variant="ghost"
            size="icon"
            className="absolute top-2 right-[4.5rem]"
            aria-label="Duplicate event"
            title="Duplicate"
            onClick={() => onDuplicate(date)}
          >
            <CopyIcon />
          </Button>
        )}
        <DialogHeader>
          <DialogTitle className="pr-24">
            {!editMode && date
              ? date.title
              : isEvent
                ? date
                  ? "Edit event"
                  : copyOf
                    ? "Duplicate event"
                    : "Add event"
                : date
                  ? "Edit holiday or day"
                  : preset
                    ? "Mark as holiday"
                    : "Add holiday or day"}
          </DialogTitle>
          <DialogDescription>
            {!editMode
              ? isEvent
                ? `${date?.tentative ? "Event placeholder" : "Event"} · click the pencil to edit.`
                : "Holiday or day · click the pencil to edit."
              : isEvent
                ? "Shows on the calendar with a reminder to prepare an entry for it."
                : "Non-working holidays are greyed out on the calendar; entries can still be added there."}
          </DialogDescription>
        </DialogHeader>
        {!editMode && date ? (
          <DateView date={date} />
        ) : (
          <div className={cn("min-w-0", isEvent ? "space-y-3" : "space-y-4")}>
            {sameAsCopy && (
              <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200">
                <span className="font-medium">This is a copy of &ldquo;{copyOf!.title}&rdquo;.</span> Change the name or
                the date (e.g. the next day) so it isn&apos;t the same event twice, then click Save.
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="date-title">Name</Label>
              <Input
                id="date-title"
                value={title}
                maxLength={120}
                autoFocus
                onChange={(e) => setTitle(e.target.value)}
                placeholder={isEvent ? "e.g. AWS Summit Manila" : "e.g. Independence Day"}
              />
            </div>
            {isEvent ? (
              <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
                <div className="min-w-0 space-y-2">
                  <Label>Type of event</Label>
                  <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Type of event">
                    {(Object.keys(EVENT_TYPE_LABELS) as EventType[]).map((t) => (
                      <button
                        key={t}
                        type="button"
                        role="radio"
                        aria-checked={eventType === t}
                        onClick={() => setEventType(t)}
                        className={cn(
                          "rounded-lg border px-2.5 py-1 text-sm",
                          eventType === t ? "border-brand bg-brand-soft font-medium text-brand" : "hover:bg-muted",
                        )}
                      >
                        {EVENT_TYPE_LABELS[t].replace(/ event$/, "")}
                      </button>
                    ))}
                  </div>
                </div>
                {/* Internal or External (owner, Dec 17). */}
                <div className="min-w-0 space-y-2">
                  <Label>Internal or external</Label>
                  <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Internal or external">
                    {(Object.keys(AUDIENCE_LABELS) as EventAudience[]).map((a) => (
                      <button
                        key={a}
                        type="button"
                        role="radio"
                        aria-checked={audience === a}
                        onClick={() => setAudience(a)}
                        className={cn(
                          "rounded-lg border px-2.5 py-1 text-sm",
                          audience === a ? "border-brand bg-brand-soft font-medium text-brand" : "hover:bg-muted",
                        )}
                      >
                        {AUDIENCE_LABELS[a]}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <Label htmlFor="date-category">Category</Label>
                <select
                  id="date-category"
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className={select}
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {isEvent ? (
              <>
                {/* Date and time on one row from tablets up (owner, Dec 17). */}
                <div className="grid gap-3 sm:grid-cols-[10rem_minmax(0,1fr)]">
                  <div className="min-w-0 space-y-2">
                    <Label htmlFor="event-date">Date</Label>
                    <Input
                      id="event-date"
                      type="date"
                      value={eventDate}
                      onChange={(e) => setEventDate(e.target.value)}
                    />
                  </div>
                  <div className="min-w-0 space-y-2">
                    <Label>Time (optional)</Label>
                    <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
                      <TimeInput label="From" value={startTime} onChange={setStartTime} />
                      <span className="text-sm text-muted-foreground">to</span>
                      <TimeInput label="To" value={endTime} onChange={setEndTime} />
                    </div>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="event-location">Location or platform (optional)</Label>
                  <Input
                    id="event-location"
                    value={location}
                    maxLength={200}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="e.g. SMX Convention Center, Zoom"
                  />
                </div>
                <div className="flex flex-wrap gap-x-6 gap-y-2">
                  <label className="flex items-center gap-2 text-sm">
                    <Checkbox checked={tentative} onCheckedChange={(c) => setTentative(c === true)} />
                    Placeholder (date not final yet)
                  </label>
                  <label className="flex items-center gap-2 text-sm">
                    <Checkbox checked={onCalendar} onCheckedChange={(c) => setOnCalendar(c === true)} />
                    Prepare an entry
                  </label>
                </div>
              </>
            ) : (
              <>
                <div className="space-y-2">
                  <Label>When</Label>
                  <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="When">
                    {(
                      [
                        ["date", "On a date"],
                        ["nth_weekday", "On a weekday of the month"],
                      ] as const
                    ).map(([value, text]) => (
                      <button
                        key={value}
                        type="button"
                        role="radio"
                        aria-checked={rule === value}
                        onClick={() => setRule(value)}
                        className={cn(
                          "rounded-lg border px-3 py-1.5 text-sm",
                          rule === value ? "border-brand bg-brand-soft font-medium text-brand" : "hover:bg-muted",
                        )}
                      >
                        {text}
                      </button>
                    ))}
                  </div>
                  {rule === "date" ? (
                    <div className="grid grid-cols-2 gap-3">
                      <select
                        aria-label="Month"
                        value={month}
                        onChange={(e) => setMonth(Number(e.target.value))}
                        className={select}
                      >
                        {MONTH_NAMES.map((m, i) => (
                          <option key={m} value={i + 1}>
                            {m}
                          </option>
                        ))}
                      </select>
                      <select
                        aria-label="Day"
                        value={Math.min(day, daysIn)}
                        onChange={(e) => setDay(Number(e.target.value))}
                        className={select}
                      >
                        {Array.from({ length: daysIn }, (_, i) => i + 1).map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 gap-2">
                      <select
                        aria-label="Which"
                        value={nth}
                        onChange={(e) => setNth(Number(e.target.value))}
                        className={select}
                      >
                        {[
                          [1, "1st"],
                          [2, "2nd"],
                          [3, "3rd"],
                          [4, "4th"],
                          [-1, "Last"],
                        ].map(([v, t]) => (
                          <option key={v} value={v}>
                            {t}
                          </option>
                        ))}
                      </select>
                      <select
                        aria-label="Weekday"
                        value={weekday}
                        onChange={(e) => setWeekday(Number(e.target.value))}
                        className={select}
                      >
                        {WEEKDAY_NAMES.map((w, i) => (
                          <option key={w} value={i}>
                            {w}
                          </option>
                        ))}
                      </select>
                      <select
                        aria-label="Month"
                        value={month}
                        onChange={(e) => setMonth(Number(e.target.value))}
                        className={select}
                      >
                        {MONTH_NAMES.map((m, i) => (
                          <option key={m} value={i + 1}>
                            of {m}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox checked={yearly} onCheckedChange={(c) => setYearly(c === true)} />
                  Every year
                </label>
                {!yearly && (
                  <div className="flex items-center gap-2 pl-6 text-sm">
                    <Label htmlFor="date-year">Only in</Label>
                    <Input
                      id="date-year"
                      type="number"
                      min={2000}
                      max={2100}
                      className="w-24"
                      value={year}
                      onChange={(e) => setYear(Number(e.target.value))}
                    />
                  </div>
                )}
              </>
            )}
            {!isEvent && (
              <label className="flex items-center gap-2 text-sm">
                <Checkbox checked={blocked} onCheckedChange={(c) => setBlocked(c === true)} />
                Non-working holiday (can still add an entry)
              </label>
            )}
            {!isEvent && (
              <label className="flex items-center gap-2 text-sm">
                <Checkbox checked={onCalendar} onCheckedChange={(c) => setOnCalendar(c === true)} />
                Prepare an entry
              </label>
            )}
            <div className="space-y-2">
              <Label htmlFor="date-note">Note (optional)</Label>
              <Input id="date-note" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
            </div>
          </div>
        )}
        {!editMode ? (
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={onClose}>
              Close
            </Button>
            <Button onClick={() => setEditMode(true)}>
              <PencilIcon />
              Edit
            </Button>
          </DialogFooter>
        ) : (
          <DialogFooter className="sticky -bottom-4 z-10 gap-2 bg-muted sm:justify-between">
            {date ? (
              confirmDelete ? (
                <div className="flex items-center gap-2">
                  <span className="text-sm">Delete it?</span>
                  <Button
                    variant="destructive"
                    size="sm"
                    disabled={pending}
                    onClick={() => run(() => deleteDate(date.id), "Deleted")}
                  >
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
              <Button variant="outline" onClick={requestClose}>
                Cancel
              </Button>
              <Button disabled={!canSave} onClick={saveNow}>
                Save
              </Button>
            </div>
          </DialogFooter>
        )}
      </DialogContent>
      <Dialog open={leaving} onOpenChange={setLeaving}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{dirty ? "Leave without saving?" : "Close this?"}</DialogTitle>
            <DialogDescription>
              {dirty ? "Your changes haven't been saved." : "You haven't changed anything."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setLeaving(false)}>
              Continue editing
            </Button>
            <Button variant="destructive" onClick={onClose}>
              Leave
            </Button>
            {/* Save from here too (owner, Dec 22). */}
            {dirty && (
              <Button
                disabled={!canSave}
                onClick={() => {
                  setLeaving(false);
                  saveNow();
                }}
              >
                Save
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {/* Back button / closing the tab ask too (owner, Dec 22). */}
      <UnsavedChangesGuard
        active={editMode && dirty}
        onSave={canSave ? saveNow : undefined}
        description="Your changes haven't been saved."
      />
    </Dialog>
  );
}

// The read-only holiday / event details (owner, Dec 17).
function DateView({ date }: { date: SocialDate }) {
  const row = (label: string, body: React.ReactNode) => (
    <div className="grid min-w-0 gap-1 sm:grid-cols-[9rem_1fr] sm:gap-3">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-sm break-words">{body}</dd>
    </div>
  );
  const notSet = (what: string) => <span className="text-muted-foreground italic">({what} not set)</span>;
  if (date.event_type) {
    const day =
      date.year && date.day
        ? format(new Date(date.year, date.month - 1, date.day), "EEE, MMM d, yyyy")
        : dateRuleText(date);
    const time = date.start_time
      ? `${timeText(date.start_time)}${date.end_time ? ` – ${timeText(date.end_time)}` : ""}`
      : null;
    return (
      <dl className="space-y-3">
        {row(
          "Type of event",
          <span className="inline-flex items-center gap-2">
            <span className="size-3 shrink-0 rounded-full" style={{ backgroundColor: dateColor(date) }} />
            {EVENT_TYPE_LABELS[date.event_type]}
          </span>,
        )}
        {date.audience &&
          row(
            "Internal or external",
            <span className={cn("rounded px-1.5 py-0.5 text-xs font-medium", AUDIENCE_STYLES[date.audience])}>
              {AUDIENCE_LABELS[date.audience]}
            </span>,
          )}
        {row(
          "Date",
          <>
            {day}
            {date.tentative && <span className="text-muted-foreground"> · placeholder, not final yet</span>}
          </>,
        )}
        {row("Time", time ?? notSet("time"))}
        {row("Location or platform", date.location || notSet("location"))}
        {row("Prepare an entry", date.on_calendar ? "Yes" : "No")}
        {date.note && row("Note", date.note)}
      </dl>
    );
  }
  return (
    <dl className="space-y-3">
      {row(
        "Category",
        date.category ? (
          <span className="inline-flex items-center gap-2">
            <span className="size-3 shrink-0 rounded-full" style={{ backgroundColor: dateColor(date) }} />
            {date.category.name}
          </span>
        ) : (
          "—"
        ),
      )}
      {row("Date", dateRuleText(date))}
      {row("Non-working holiday", date.blocked ? "Yes (greyed out; entries can still be added)" : "No")}
      {row("Prepare an entry", date.on_calendar ? "Yes" : "No")}
      {date.note && row("Note", date.note)}
    </dl>
  );
}
