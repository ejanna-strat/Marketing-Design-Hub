"use client";

import { useUrlParams } from "@/components/data-table/use-url-params";
import { WIP_CAP } from "@/lib/tiers";
import { cn } from "@/lib/utils";

// One tab per Designer / Lead Designer (from the team list), plus All and
// Unassigned, each with its open-request count so the team's bandwidth shows
// at a glance (owner, Oct 21). Selecting a tab keeps the other filters.
export function DesignerTabs({
  designers,
  current,
  myDesignerId,
  counts,
  wip = {},
}: {
  designers: { id: string; name: string }[];
  // WIP points per designer id (owner, Dec 14).
  wip?: Record<string, number>;
  // Open requests per tab: "all", "none" or a designer id.
  counts: Record<string, number>;
  // "" = All, "none" = Unassigned, or a designer id
  current: string;
  myDesignerId: string | null;
}) {
  const { setParams, pending } = useUrlParams();
  const tabs = [
    { value: "all", label: "All", active: current === "" },
    { value: "none", label: "Unassigned", active: current === "none" },
    // Your own tab comes right after Unassigned (owner, Oct 22).
    ...[...designers.filter((d) => d.id === myDesignerId), ...designers.filter((d) => d.id !== myDesignerId)].map(
      (d) => ({
        value: d.id,
        label: d.id === myDesignerId ? `${d.name} (me)` : d.name,
        active: current === d.id,
      }),
    ),
  ];

  return (
    <div
      role="tablist"
      aria-label="Designer"
      className={cn("flex gap-1 overflow-x-auto border-b", pending && "opacity-60")}
    >
      {tabs.map((t) => (
        <button
          key={t.value}
          type="button"
          role="tab"
          aria-selected={t.active}
          aria-label={`${t.label}, ${counts[t.value] ?? 0} open${t.value in wip ? `, ${wip[t.value]} WIP points` : ""}`}
          title={`${wip[t.value] ?? 0} of ${WIP_CAP} WIP points on active work`}
          onClick={() => setParams({ designer: t.value === "all" ? null : t.value })}
          className={cn(
            "-mb-px shrink-0 border-b-2 px-3 py-2 text-sm whitespace-nowrap transition-colors",
            t.active
              ? "border-brand font-medium text-brand"
              : "border-transparent text-muted-foreground hover:border-muted-foreground/30 hover:text-foreground",
          )}
        >
          {t.label}
          <span
            className={cn(
              "ml-1.5 rounded-full px-1.5 py-0.5 text-xs tabular-nums",
              t.active ? "bg-brand-soft text-brand" : "bg-muted text-muted-foreground",
            )}
          >
            {counts[t.value] ?? 0}
          </span>
          {t.value !== "all" && t.value !== "none" && (
            <span
              className={cn(
                "ml-1 text-xs tabular-nums",
                (wip[t.value] ?? 0) >= WIP_CAP ? "font-medium text-red-600 dark:text-red-400" : "text-muted-foreground",
              )}
            >
              · {wip[t.value] ?? 0}/{WIP_CAP} WIP
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
