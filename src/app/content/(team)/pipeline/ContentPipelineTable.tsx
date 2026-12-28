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
  CONTENT_STATUS_ORDER,
  CONTENT_STATUS_STYLES,
  type ContentRequest,
  OPEN_CONTENT_STATUSES,
  requestKind,
  searchWords,
} from "@/lib/content";
import { cn } from "@/lib/utils";

type Tab = "open" | "all" | (typeof CONTENT_STATUS_ORDER)[number];
type Filters = { team: string[]; type: string[]; campaign: string[] };
const EMPTY: Filters = { team: [], type: [], campaign: [] };
const clean = (v: string | null) => (v ?? "").replace(/^Other: /, "");

// The Content Pipeline (owner, Dec 28): status tabs with counts, search over
// every column shown, and filters for Business Unit, Request and Campaign.
export function ContentPipelineTable({
  requests,
  teams,
}: {
  requests: ContentRequest[];
  teams: { id: string; name: string }[];
}) {
  const [tab, setTab] = useState<Tab>("open");
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<Filters>(EMPTY);
  const words = useMemo(() => searchWords(search), [search]);
  const team = (id: string | null) => teams.find((t) => t.id === id)?.name ?? "—";
  const text = (r: ContentRequest) =>
    [r.request_code, r.title, requestKind(r), r.requester_name, team(r.team_id), r.campaign, r.sub_campaign, r.status]
      .map((v) => clean(v ?? "").toLowerCase())
      .join(" ") + ` ${CONTENT_STATUS_LABELS[r.status]?.toLowerCase() ?? ""}`;
  const valuesFor: Record<keyof Filters, (r: ContentRequest) => string[]> = {
    team: (r) => [team(r.team_id)],
    type: (r) => [requestKind(r)],
    campaign: (r) => (r.campaign ? [clean(r.campaign)] : []),
  };
  const passes = (r: ContentRequest, except?: keyof Filters) =>
    (Object.keys(filters) as (keyof Filters)[]).every(
      (k) => k === except || !filters[k].length || valuesFor[k](r).some((v) => filters[k].includes(v)),
    ) && words.every((w) => text(r).includes(w));
  const inTab = (r: ContentRequest, t: Tab) =>
    t === "all" ? true : t === "open" ? OPEN_CONTENT_STATUSES.includes(r.status) : r.status === t;
  const filtered = requests.filter((r) => passes(r));
  const shown = filtered.filter((r) => inTab(r, tab));
  const facet = (k: keyof Filters) => {
    const counts = new Map<string, number>();
    for (const r of requests.filter((x) => inTab(x, tab) && passes(x, k)))
      for (const v of valuesFor[k](r)) counts.set(v, (counts.get(v) ?? 0) + 1);
    return [...new Set([...counts.keys(), ...filters[k]])]
      .sort((a, b) => a.localeCompare(b))
      .map((v) => ({ value: v, label: v, count: counts.get(v) ?? 0 }));
  };
  const tabs: { key: Tab; label: string }[] = [
    { key: "open", label: "Open" },
    ...CONTENT_STATUS_ORDER.map((s) => ({ key: s, label: CONTENT_STATUS_LABELS[s] ?? s })),
    { key: "all", label: "All" },
  ];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">Content Pipeline</h1>
        <p className="text-sm text-muted-foreground">
          Every content request. Confirming, approvals and email updates are being built next.
        </p>
      </div>
      <div className="flex flex-wrap gap-1 border-b">
        {tabs.map((t) => {
          const n = filtered.filter((r) => inTab(r, t.key)).length;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={cn(
                "-mb-px border-b-2 px-3 py-2 text-sm whitespace-nowrap",
                tab === t.key
                  ? "border-brand font-medium text-brand"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {t.label} <span className="text-xs tabular-nums opacity-70">{n}</span>
            </button>
          );
        })}
      </div>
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
        <FilterMenu
          label="Business Unit"
          options={facet("team")}
          value={filters.team}
          onChange={(v) => setFilters({ ...filters, team: v })}
        />
        <FilterMenu
          label="Asset type"
          options={facet("type")}
          value={filters.type}
          onChange={(v) => setFilters({ ...filters, type: v })}
        />
        <FilterMenu
          label="Campaign"
          options={facet("campaign")}
          value={filters.campaign}
          onChange={(v) => setFilters({ ...filters, campaign: v })}
        />
      </div>
      <div className="overflow-x-auto rounded-xl border bg-background">
        <table className="zebra w-full min-w-[960px] text-sm">
          <thead>
            <tr className="border-b bg-muted/40 text-left text-muted-foreground">
              <th className="px-3 py-2 font-medium">Request ID</th>
              <th className="px-3 py-2 font-medium">Requested</th>
              <th className="px-3 py-2 font-medium">Request</th>
              <th className="px-3 py-2 font-medium">Requester</th>
              <th className="px-3 py-2 font-medium">Business Unit</th>
              <th className="px-3 py-2 font-medium">Campaign</th>
              <th className="px-3 py-2 font-medium">Needed by</th>
              <th className="px-3 py-2 font-medium">Status</th>
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 && (
              <tr>
                <td colSpan={8} className="px-3 py-10 text-center text-muted-foreground">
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
                <td className="px-3 py-2 whitespace-nowrap">{format(parseISO(r.created_at), "MMM d, yyyy")}</td>
                <td className="max-w-72 px-3 py-2">
                  {r.title && <span className="block font-medium">{r.title}</span>}
                  <span className={r.title ? "text-xs text-muted-foreground" : undefined}>{requestKind(r)}</span>
                </td>
                <td className="px-3 py-2">{r.requester_name}</td>
                <td className="px-3 py-2">{team(r.team_id)}</td>
                <td className="px-3 py-2">
                  {r.campaign ? [clean(r.campaign), clean(r.sub_campaign)].filter(Boolean).join(" › ") : "—"}
                </td>
                <td className="px-3 py-2 whitespace-nowrap">{format(parseISO(r.needed_by), "MMM d, yyyy")}</td>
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
              </LinkRow>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
