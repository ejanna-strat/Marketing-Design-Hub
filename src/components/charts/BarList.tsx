import Link from "next/link";
import type { ReactNode } from "react";

// href: optional page the row opens (e.g. that status's list).
// muted: a grey bar (e.g. Returned and Cancelled, owner Oct 24).
// icon: shown after the name, next to the bar, so the icons form one straight
// column (e.g. platform badges on planner reports, owner Dec 18). When any row
// has one, rows without keep an empty slot of the same size.
export type BarDatum = { label: string; value: number; href?: string; muted?: boolean; icon?: ReactNode };

// Horizontal bars in one hue (magnitude). Full category names wrap instead of
// being shortened (owner, Oct 21); the value (and share) sits at the bar end.
export function BarList({
  data,
  unit = "requests",
  emptyText = "No data yet.",
  total,
}: {
  data: BarDatum[];
  unit?: string;
  emptyText?: string;
  // When given, each value also shows its share of this total, e.g. "12 (40%)".
  total?: number;
}) {
  if (data.length === 0 || data.every((d) => d.value === 0)) {
    return <p className="py-6 text-center text-sm text-muted-foreground">{emptyText}</p>;
  }
  const max = Math.max(...data.map((d) => d.value));
  const icons = data.some((d) => d.icon);
  const pct = (v: number) => (total ? ` (${Math.round((v / total) * 100)}%)` : "");
  return (
    <ul className="space-y-2.5">
      {data.map((d) => (
        <li
          key={d.label}
          className="grid grid-cols-[minmax(0,11rem)_minmax(0,1fr)] items-center gap-3 sm:grid-cols-[minmax(0,15rem)_minmax(0,1fr)]"
          title={`${d.label}: ${d.value} ${unit}${pct(d.value)}`}
        >
          {d.href ? (
            <Link href={d.href} className="text-right text-xs leading-snug text-brand hover:underline">
              {d.label}
            </Link>
          ) : (
            <span className="flex items-center justify-end gap-1.5 text-right text-xs leading-snug text-muted-foreground">
              <span>{d.label}</span>
              {icons && <span className="flex w-5 shrink-0 justify-center">{d.icon}</span>}
            </span>
          )}
          {d.href ? (
            // The bar opens the same list as its name (owner, Nov 20); the
            // name link carries the label for screen readers.
            <Link href={d.href} tabIndex={-1} aria-hidden className="group flex items-center gap-2">
              <Bar d={d} max={max} pct={pct} unit={unit} linked />
            </Link>
          ) : (
            <span className="flex items-center gap-2">
              <Bar d={d} max={max} pct={pct} unit={unit} />
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

function Bar({
  d,
  max,
  pct,
  unit,
  linked = false,
}: {
  d: BarDatum;
  max: number;
  pct: (v: number) => string;
  unit: string;
  linked?: boolean;
}) {
  const fill = d.muted ? "bg-slate-400 dark:bg-slate-500" : "bg-brand";
  return (
    <>
      {d.value > 0 && (
        <span
          className={`h-[18px] rounded-r ${fill} ${linked ? "transition-opacity group-hover:opacity-80" : ""}`}
          style={{ width: `${(d.value / max) * 75}%` }}
          aria-hidden
        />
      )}
      <span
        className={`shrink-0 text-xs font-semibold whitespace-nowrap text-gray-700 dark:text-gray-300 tabular-nums ${
          linked ? "group-hover:underline" : ""
        }`}
      >
        {d.value}
        {pct(d.value)}
        <span className="sr-only"> {unit}</span>
      </span>
    </>
  );
}
