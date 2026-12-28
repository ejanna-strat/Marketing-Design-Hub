"use client";

import { format, parseISO } from "date-fns";
import { SearchIcon } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { LinkRow } from "@/components/data-table/LinkRow";
import { FilterMenu } from "@/components/FilterMenu";
import { Input } from "@/components/ui/input";
import {
  CONTENT_STATUS_LABELS,
  CONTENT_STATUS_STYLES,
  type ContentRequest,
  PIPELINE_VIEWS,
  type PipelineView,
  requestKind,
  searchWords,
} from "@/lib/content";
import { formatPeso } from "@/lib/money";
import { cn } from "@/lib/utils";

type FilterKey = "team" | "type" | "campaign" | "status";
type Filters = Record<FilterKey, string[]>;
const EMPTY: Filters = { team: [], type: [], campaign: [], status: [] };
const clean = (v: string | null) => (v ?? "").replace(/^Other: /, "");
const day = (v: string | null) => (v ? format(parseISO(v), "MMM d, yyyy") : "—");

// The Content Hub's request lists (owner, Dec 29), in Creative Hub's words:
// Content Pipeline (views = the status tabs, also in the left menu), and
// Completed / Deal / ABM / Inactive Requests. Search over every column shown;
// Team, Asset type and Campaign filters (+ Status where there are no tabs).
export function ContentPipelineTable({
  requests,
  teams,
  title,
  description,
  view,
  showDeal = false,
  statusFilter = false,
}: {
  requests: ContentRequest[];
  teams: { id: string; name: string }[];
  title: string;
  description: string;
  // Content Pipeline only: the status view picked (tabs link to ?status=).
  view?: PipelineView;
  showDeal?: boolean;
  statusFilter?: boolean;
}) {
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<Filters>(EMPTY);
  const words = useMemo(() => searchWords(search), [search]);
  const team = (id: string | null) => teams.find((t) => t.id === id)?.name ?? "—";
  const kind = (r: ContentRequest) => r.asset_type ?? requestKind(r);
  const requester = (r: ContentRequest) => (r.marketing_initiated ? "Marketing initiated" : r.requester_name);
  const text = (r: ContentRequest) =>
    [r.request_code, r.title, kind(r), requester(r), team(r.team_id), r.campaign, r.sub_campaign, r.deal_name]
      .map((v) => clean(v ?? "").toLowerCase())
      .join(" ") + ` ${CONTENT_STATUS_LABELS[r.status]?.toLowerCase() ?? ""}`;
  const valuesFor: Record<FilterKey, (r: ContentRequest) => string[]> = {
    team: (r) => [team(r.team_id)],
    type: (r) => [kind(r)],
    campaign: (r) => (r.campaign ? [clean(r.campaign)] : []),
    status: (r) => [CONTENT_STATUS_LABELS[r.status] ?? r.status],
  };
  const passes = (r: ContentRequest, except?: FilterKey) =>
    (Object.keys(filters) as FilterKey[]).every(
      (k) => k === except || !filters[k].length || valuesFor[k](r).some((v) => filters[k].includes(v)),
    ) && words.every((w) => text(r).includes(w));
  const inView = (r: ContentRequest, v: PipelineView | undefined) => !v || v === "all" || r.status === v;
  const filtered = requests.filter((r) => passes(r));
  const shown = filtered.filter((r) => inView(r, view));
  const facet = (k: FilterKey) => {
    const counts = new Map<string, number>();
    for (const r of requests.filter((x) => inView(x, view) && passes(x, k)))
      for (const v of valuesFor[k](r)) counts.set(v, (counts.get(v) ?? 0) + 1);
    return [...new Set([...counts.keys(), ...filters[k]])]
      .sort((a, b) => a.localeCompare(b))
      .map((v) => ({ value: v, label: v, count: counts.get(v) ?? 0 }));
  };
  const filter = (k: FilterKey, label: string) => (
    <FilterMenu
      label={label}
      options={facet(k)}
      value={filters[k]}
      onChange={(v) => setFilters({ ...filters, [k]: v })}
    />
  );
  const cols = 9 + (showDeal ? 2 : 0);
  const th = "px-3 py-2 font-medium whitespace-nowrap";

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">{title}</h1>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      {view && (
        <div className="flex flex-wrap gap-1 border-b">
          {PIPELINE_VIEWS.map((t) => (
            <Link
              key={t.key}
              href={`/content/pipeline?status=${t.key}`}
              className={cn(
                "-mb-px border-b-2 px-3 py-2 text-sm whitespace-nowrap",
                view === t.key
                  ? "border-brand font-medium text-brand"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {t.label}{" "}
              <span className="text-xs tabular-nums opacity-70">{filtered.filter((r) => inView(r, t.key)).length}</span>
            </Link>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-72">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ID, title, requester…"
            className="h-9 bg-background pl-8"
            aria-label="Search content requests"
          />
        </div>
        {filter("team", "Team")}
        {filter("type", "Asset type")}
        {filter("campaign", "Campaign")}
        {statusFilter && filter("status", "Status")}
      </div>
      <div className="overflow-x-auto rounded-xl border bg-background">
        <table className="zebra w-full min-w-[1100px] text-sm">
          <thead>
            <tr className="border-b bg-muted/40 text-left text-muted-foreground">
              <th className={th}>Request ID</th>
              <th className={th}>Request Date</th>
              <th className={th}>Date Needed</th>
              <th className={th}>Request Title</th>
              <th className={th}>Asset Type</th>
              <th className={th}>Status</th>
              {showDeal && <th className={th}>Deal Name</th>}
              {showDeal && <th className={th}>Deal Size</th>}
              <th className={th}>Campaign</th>
              <th className={th}>Requester&apos;s Name</th>
              <th className={th}>Requester&apos;s Team</th>
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 && (
              <tr>
                <td colSpan={cols} className="px-3 py-10 text-center text-muted-foreground">
                  {requests.length ? "No requests here." : "No content requests yet."}
                </td>
              </tr>
            )}
            {shown.map((r) => (
              <LinkRow key={r.id} href={`/content/pipeline/${r.request_code}`}>
                <td className="px-3 py-2">
                  <Link
                    href={`/content/pipeline/${r.request_code}`}
                    className="font-mono font-medium text-brand hover:underline"
                  >
                    {r.request_code}
                  </Link>
                </td>
                <td className="px-3 py-2 whitespace-nowrap">{day(r.created_at)}</td>
                <td className="px-3 py-2 whitespace-nowrap">{day(r.needed_by)}</td>
                <td className="max-w-72 px-3 py-2 font-medium">{r.title ?? "—"}</td>
                <td className="px-3 py-2">{kind(r)}</td>
                <td className="px-3 py-2">
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap",
                      CONTENT_STATUS_STYLES[r.status],
                    )}
                  >
                    {CONTENT_STATUS_LABELS[r.status] ?? r.status}
                  </span>
                </td>
                {showDeal && <td className="px-3 py-2">{r.deal_name ?? "—"}</td>}
                {showDeal && (
                  <td className="px-3 py-2 whitespace-nowrap tabular-nums">
                    {r.deal_size === null ? "—" : formatPeso(r.deal_size)}
                  </td>
                )}
                <td className="px-3 py-2">
                  {r.campaign ? [clean(r.campaign), clean(r.sub_campaign)].filter(Boolean).join(" › ") : "—"}
                </td>
                <td className={cn("px-3 py-2", r.marketing_initiated && "text-muted-foreground italic")}>
                  {requester(r)}
                </td>
                <td className="px-3 py-2">{team(r.team_id)}</td>
              </LinkRow>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
