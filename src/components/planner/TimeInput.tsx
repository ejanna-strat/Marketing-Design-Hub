"use client";

import { useEffect, useId, useState } from "react";
import { timeText } from "@/lib/planner";
import { cn } from "@/lib/utils";

// A typed 12-hour time box (owner, Dec 17): type "9", "930" or "9:30" and pick
// 9:30 AM or 9:30 PM from the suggestions; adding "a" or "p" narrows it to AM
// or PM. Enter or leaving the box takes the first suggestion. The same on every
// device (the browser's own time box follows the device's 12/24-hour setting).
// Value in and out is "HH:MM" (24-hour) or "" for none.

const pad = (n: number) => String(n).padStart(2, "0");

// The times the typed text could mean, most likely first.
export function timeSuggestions(text: string): string[] {
  const t = text.trim().toLowerCase().replace(/\s+/g, "").replace(/\./g, ":");
  if (!t) return [];
  const m = t.match(/^(\d{1,2})(?::?(\d{2}))?(a|am|p|pm)?$/) ?? t.match(/^(\d{1,2}):(\d{1,2})(a|am|p|pm)?$/);
  if (!m) return [];
  const hour = Number(m[1]);
  const minute = m[2] === undefined ? 0 : Number(m[2]);
  if (minute > 59) return [];
  const half = m[3]?.[0] as "a" | "p" | undefined;
  const at = (h24: number) => `${pad(h24)}:${pad(minute)}`;
  // 24-hour typing (13:00, 0:30) needs no AM / PM.
  if (!half && (hour === 0 || (hour > 12 && hour < 24))) return [at(hour)];
  if (hour < 1 || hour > 12) return [];
  const am = at(hour % 12);
  const pm = at((hour % 12) + 12);
  if (half === "a") return [am];
  if (half === "p") return [pm];
  // No AM / PM yet: working hours first (7–11 → AM, 12 and 1–6 → PM).
  return hour >= 7 && hour <= 11 ? [am, pm] : [pm, am];
}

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
  const listId = useId();
  const [text, setText] = useState(value ? timeText(value) : "");
  const [focused, setFocused] = useState(false);
  const [active, setActive] = useState(0);
  // Follow changes from outside (e.g. a reset) while not typing.
  useEffect(() => {
    if (!focused) setText(value ? timeText(value) : "");
  }, [value, focused]);

  const typed = text.trim() !== (value ? timeText(value) : "");
  const options = focused && typed ? timeSuggestions(text) : [];

  const choose = (v: string) => {
    onChange(v);
    setText(timeText(v));
    setActive(0);
  };
  const commit = () => {
    if (!text.trim()) {
      if (value) onChange("");
      return;
    }
    const first = timeSuggestions(text)[0];
    if (first) choose(first);
    else setText(value ? timeText(value) : "");
  };

  return (
    <div className={cn("relative min-w-0", className)}>
      <input
        id={id}
        type="text"
        inputMode="text"
        autoComplete="off"
        aria-label={label}
        role="combobox"
        aria-expanded={options.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        disabled={disabled}
        placeholder="e.g. 9:30 AM"
        maxLength={10}
        value={text}
        onFocus={(e) => {
          setFocused(true);
          e.target.select();
        }}
        onBlur={() => {
          setFocused(false);
          commit();
        }}
        onChange={(e) => {
          setText(e.target.value);
          setActive(0);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" && options.length) {
            e.preventDefault();
            setActive((i) => (i + 1) % options.length);
          } else if (e.key === "ArrowUp" && options.length) {
            e.preventDefault();
            setActive((i) => (i - 1 + options.length) % options.length);
          } else if (e.key === "Enter") {
            e.preventDefault();
            if (options[active]) choose(options[active]!);
            else commit();
          } else if (e.key === "Escape" && typed) {
            // Undo the typing first; a second Escape closes the pop-up.
            e.stopPropagation();
            setText(value ? timeText(value) : "");
          }
        }}
        className="h-9 w-full min-w-0 rounded-md border bg-transparent px-3 text-sm shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
      />
      {options.length > 0 && (
        <ul
          id={listId}
          role="listbox"
          className="absolute top-full left-0 z-50 mt-1 w-full min-w-32 overflow-hidden rounded-md border bg-popover p-1 text-sm shadow-md"
        >
          {options.map((o, i) => (
            <li
              key={o}
              role="option"
              aria-selected={i === active}
              // Keep the box focused so blur doesn't commit something else first.
              onMouseDown={(e) => {
                e.preventDefault();
                choose(o);
              }}
              onMouseEnter={() => setActive(i)}
              className={cn("cursor-pointer rounded px-2 py-1.5", i === active && "bg-muted font-medium")}
            >
              {timeText(o)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
