"use client";

import { ChevronDownIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

// A tick-box filter with counts (planner, Dec 16; shared with the Content Hub,
// Dec 28). Long names wrap instead of being cut.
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
