"use client";

import { ChevronDownIcon } from "lucide-react";
import { useState } from "react";
import { type BarDatum, BarList } from "@/components/charts/BarList";

// The first few rows, with an arrow to show the rest (owner, Dec 29: the
// latest 3 years by default).
export function ExpandableBars({
  data,
  total,
  unit,
  shown = 3,
  more,
}: {
  data: BarDatum[];
  total: number;
  unit: string;
  shown?: number;
  // e.g. "earlier years"
  more: string;
}) {
  const [open, setOpen] = useState(false);
  const hidden = data.length - shown;
  return (
    <div className="space-y-3">
      <BarList data={open ? data : data.slice(0, shown)} unit={unit} total={total} emptyText="Nothing tagged yet." />
      {hidden > 0 && (
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          className="flex items-center gap-1 text-sm font-medium text-brand hover:underline"
        >
          <ChevronDownIcon className={`size-4 transition-transform ${open ? "rotate-180" : ""}`} />
          {open ? "Show less" : `Show ${hidden} ${more}`}
        </button>
      )}
    </div>
  );
}
