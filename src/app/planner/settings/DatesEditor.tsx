"use client";

import { BanIcon, CalendarPlusIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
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
import { type SocialDate, timeText } from "@/lib/planner";
import { cn } from "@/lib/utils";
import { type DateInput, deleteDate, saveDate } from "../actions";

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

// Holidays and awareness days (owner, Dec 16): every year on the same day,
// shown on the calendar (with an optional release time) and / or blocked
// (shaded; the planner asks before plotting there).
export function DatesEditor({ dates }: { dates: SocialDate[] }) {
  const [editing, setEditing] = useState<SocialDate | "new" | null>(null);
  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div className="space-y-1.5">
          <CardTitle>Holidays and awareness days</CardTitle>
          <CardDescription>
            These repeat every year. Click one on the calendar to start a post for it. Blocked dates are shaded, and the
            planner asks before a post is plotted there.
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
                <span className="w-24 shrink-0 text-sm font-medium">
                  {MONTHS[d.month - 1]!.slice(0, 3)} {d.day}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{d.title}</p>
                  <p className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                    <span>{d.kind === "holiday" ? "Holiday" : "Awareness day"}</span>
                    {d.on_calendar && (
                      <span className="inline-flex items-center gap-1">
                        <CalendarPlusIcon className="size-3" /> On the calendar
                        {d.release_time && ` · ${timeText(d.release_time)}`}
                      </span>
                    )}
                    {d.blocked && (
                      <span className="inline-flex items-center gap-1 text-red-700 dark:text-red-300">
                        <BanIcon className="size-3" /> Blocked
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
          onClose={() => setEditing(null)}
        />
      )}
    </Card>
  );
}

function DateDialog({ date, onClose }: { date: SocialDate | null; onClose: () => void }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [title, setTitle] = useState(date?.title ?? "");
  const [kind, setKind] = useState<SocialDate["kind"]>(date?.kind ?? "holiday");
  const [month, setMonth] = useState(date?.month ?? 1);
  const [day, setDay] = useState(date?.day ?? 1);
  const [onCalendar, setOnCalendar] = useState(date?.on_calendar ?? true);
  const [time, setTime] = useState(date?.release_time?.slice(0, 5) ?? "");
  const [blocked, setBlocked] = useState(date?.blocked ?? false);
  const [note, setNote] = useState(date?.note ?? "");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const daysIn = new Date(Date.UTC(2024, month, 0)).getUTCDate();

  function run(action: () => Promise<{ ok: true } | { ok: false; error: string }>, success: string) {
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(success);
      onClose();
      router.refresh();
    });
  }
  const input = (): DateInput => ({
    id: date?.id,
    title,
    kind,
    month,
    day: Math.min(day, daysIn),
    on_calendar: onCalendar,
    release_time: time || null,
    blocked,
    note,
  });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{date ? "Edit date" : "Add date"}</DialogTitle>
          <DialogDescription>It repeats every year on the same day.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="date-title">Name</Label>
            <Input
              id="date-title"
              value={title}
              maxLength={120}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Privacy Awareness Day"
            />
          </div>
          <div className="flex gap-2" role="radiogroup" aria-label="Kind">
            {(["holiday", "awareness"] as const).map((k) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={kind === k}
                onClick={() => setKind(k)}
                className={cn(
                  "rounded-lg border px-3 py-1.5 text-sm",
                  kind === k ? "border-brand bg-brand-soft font-medium text-brand" : "hover:bg-muted",
                )}
              >
                {k === "holiday" ? "Holiday" : "Awareness day"}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="date-month">Month</Label>
              <select
                id="date-month"
                value={month}
                onChange={(e) => setMonth(Number(e.target.value))}
                className="h-9 w-full rounded-md border bg-transparent px-3 text-sm"
              >
                {MONTHS.map((m, i) => (
                  <option key={m} value={i + 1}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="date-day">Day</Label>
              <select
                id="date-day"
                value={Math.min(day, daysIn)}
                onChange={(e) => setDay(Number(e.target.value))}
                className="h-9 w-full rounded-md border bg-transparent px-3 text-sm"
              >
                {Array.from({ length: daysIn }, (_, i) => i + 1).map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={onCalendar} onCheckedChange={(c) => setOnCalendar(c === true)} />
            Show on the calendar every year
          </label>
          {onCalendar && (
            <div className="space-y-2 pl-6">
              <Label htmlFor="date-time">Release time (optional)</Label>
              <Input
                id="date-time"
                type="time"
                className="w-40"
                value={time}
                onChange={(e) => setTime(e.target.value)}
              />
            </div>
          )}
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={blocked} onCheckedChange={(c) => setBlocked(c === true)} />
            Block the date every year (no posting)
          </label>
          <div className="space-y-2">
            <Label htmlFor="date-note">Note (optional)</Label>
            <Input id="date-note" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
          </div>
        </div>
        <DialogFooter className="gap-2 sm:justify-between">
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
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button disabled={pending || !title.trim()} onClick={() => run(() => saveDate(input()), "Saved")}>
              Save
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
