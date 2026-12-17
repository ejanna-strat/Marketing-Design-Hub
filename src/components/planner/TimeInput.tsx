"use client";

import { cn } from "@/lib/utils";

// A 12-hour time picker (owner, Dec 17): Hour, Minute, then AM / PM, the same
// on every computer and phone (the browser's own time box follows the device's
// 12/24-hour setting). Value in and out is "HH:MM" (24-hour) or "" for none.
const HOURS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const MINUTES = Array.from({ length: 12 }, (_, i) => i * 5);
const pad = (n: number) => String(n).padStart(2, "0");

export function TimeInput({
  id,
  value,
  onChange,
  disabled,
  label = "Time",
  className,
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  label?: string;
  className?: string;
}) {
  const [h24, m] = value ? value.split(":").map(Number) : [NaN, NaN];
  const has = !Number.isNaN(h24);
  const hour12 = has ? h24! % 12 || 12 : null;
  const pm = has ? h24! >= 12 : false;
  const minute = has ? m! : 0;
  // Keep an odd minute (e.g. 10:07) that was saved earlier.
  const minutes = has && !MINUTES.includes(minute) ? [...MINUTES, minute].sort((a, b) => a - b) : MINUTES;

  const emit = (h: number, min: number, isPm: boolean) => onChange(`${pad((h % 12) + (isPm ? 12 : 0))}:${pad(min)}`);
  const box =
    "h-9 min-w-0 rounded-md border bg-transparent px-2 text-sm disabled:cursor-not-allowed disabled:opacity-50";

  return (
    <div className={cn("flex min-w-0 items-center gap-1.5", className)} role="group" aria-label={label}>
      <select
        id={id}
        aria-label={`${label}: hour`}
        disabled={disabled}
        value={hour12 ?? ""}
        onChange={(e) => (e.target.value === "" ? onChange("") : emit(Number(e.target.value), minute, pm))}
        className={cn(box, "flex-1")}
      >
        <option value="">--</option>
        {HOURS.map((h) => (
          <option key={h} value={h}>
            {h}
          </option>
        ))}
      </select>
      <span className="text-muted-foreground">:</span>
      <select
        aria-label={`${label}: minute`}
        disabled={disabled || !has}
        value={has ? minute : ""}
        onChange={(e) => emit(hour12!, Number(e.target.value), pm)}
        className={cn(box, "flex-1")}
      >
        {!has && <option value="">--</option>}
        {minutes.map((n) => (
          <option key={n} value={n}>
            {pad(n)}
          </option>
        ))}
      </select>
      <div
        className="flex shrink-0 overflow-hidden rounded-md border"
        role="radiogroup"
        aria-label={`${label}: AM or PM`}
      >
        {(["AM", "PM"] as const).map((p) => {
          const on = has && (p === "PM") === pm;
          return (
            <button
              key={p}
              type="button"
              role="radio"
              aria-checked={on}
              disabled={disabled || !has}
              onClick={() => emit(hour12!, minute, p === "PM")}
              className={cn(
                "h-[34px] px-2.5 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-50",
                on ? "bg-brand text-white" : "text-muted-foreground hover:bg-muted",
              )}
            >
              {p}
            </button>
          );
        })}
      </div>
    </div>
  );
}
