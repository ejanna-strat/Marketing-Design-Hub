"use client";

import { format, parseISO } from "date-fns";
import { ArrowDownIcon, ArrowUpDownIcon, ArrowUpIcon, SearchIcon } from "lucide-react";
import { ContentStatusSelect } from "@/app/content/ContentStatusSelect";
import { useMemo, useState } from "react";
import { DateFilter } from "@/components/data-table/DataTableToolbar";
import { LinkRow } from "@/components/data-table/LinkRow";
import { useUrlParams } from "@/components/data-table/use-url-params";
import { type ViewList, ViewSwitch } from "@/components/data-table/ViewSwitch";
import { FilterMenu } from "@/components/FilterMenu";
import { Input } from "@/components/ui/input";
import {
  CONTENT_STATUS_LABELS,
  CONTENT_STATUS_ORDER,
  CONTENT_STATUS_STYLES,
  type ContentRequest,
  INACTIVE_CONTENT_STATUSES,
  OPEN_CONTENT_STATUSES,
  requestKind,
  searchWords,
} from "@/lib/content";
import { formatPeso } from "@/lib/money";
import { cn } from "@/lib/utils";

type FilterKey = "team" | "type" | "campaign" | "status";
type Filters = Record<FilterKey, string[]>;
const EMPTY: Filters = { team: [], type: [], campaign: [], status: [] };
type SortKey =
  | "code"
  | "created"
  | "needed"
  | "title"
  | "type"
  | "status"
  | "deal_name"
  | "deal_size"
  | "campaign"
  | "requester"
  | "team"
  | "account";
const clean = (v: string | null) => (v ?? "").replace(/^Other: /, "");
const day = (v: string | null) => (v ? format(parseISO(v), "MMM d, yyyy") : "—");
const manilaDay = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });

// The Content Hub's request lists (owner, Dec 29), in Creative Hub's words
// and look: Content Pipeline (All | New Requests tabs, Show: Open / On Hold /
// All), In progress (one moving status at a time), Completed / Deal / ABM /
// Inactive Requests, and the requester's My Requests (Show: Open / On Hold /
// Completed / Inactive / All). Search, filters, Request date and sortable
// columns everywhere.
export function ContentPipelineTable({
  requests,
  teams,
  title,
  description,
  tabs,
  show,
  showDeal = false,
  statusFilter = false,
  mine = false,
  actions,
  summary,
  accounts,
}: {
  requests: ContentRequest[];
  teams: { id: string; name: string }[];
  title: string;
  description: string;
  // Underlined tabs above the filters: each narrows to its statuses (?status=).
  tabs?: { key: string; label: string; statuses: string[] | null }[];
  // The Show switch (?view=): "pipeline" = Open / On Hold / All, "requester" adds Completed and Inactive.
  show?: Extract<ViewList, "pipeline" | "requester">;
  showDeal?: boolean;
  statusFilter?: boolean;
  // My Requests: the requester's own list (no requester / team columns; rows open their page).
  mine?: boolean;
  actions?: React.ReactNode;
  // Tiles above the tabs and filters (owner, Dec 29).
  summary?: React.ReactNode;
  // ABM Requests: the companies each request was used for (request id → names).
  accounts?: Record<string, string[]>;
}) {
  const { get, setParams } = useUrlParams();
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<Filters>(EMPTY);
  const [range, setRange] = useState({ from: "", to: "" });
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: "created", desc: true });
  const words = useMemo(() => searchWords(search), [search]);
  const team = (id: string | null) => teams.find((t) => t.id === id)?.name ?? "—";
  const kind = (r: ContentRequest) => r.asset_type ?? requestKind(r);
  const requester = (r: ContentRequest) => (r.marketing_initiated ? "Marketing initiated" : r.requester_name);
  const campaign = (r: ContentRequest) =>
    r.campaign ? [clean(r.campaign), clean(r.sub_campaign)].filter(Boolean).join(" › ") : "";
  const text = (r: ContentRequest) =>
    [r.request_code, r.title, kind(r), requester(r), team(r.team_id), r.campaign, r.sub_campaign, r.deal_name]
      .map((v) => clean(v ?? "").toLowerCase())
      .join(" ") +
    ` ${(accounts?.[r.id] ?? []).join(" ").toLowerCase()}` +
    ` ${CONTENT_STATUS_LABELS[r.status]?.toLowerCase() ?? ""}`;
  const valuesFor: Record<FilterKey, (r: ContentRequest) => string[]> = {
    team: (r) => [team(r.team_id)],
    type: (r) => [kind(r)],
    campaign: (r) => (r.campaign ? [clean(r.campaign)] : []),
    status: (r) => [CONTENT_STATUS_LABELS[r.status] ?? r.status],
  };

  // Tab, Show switch and Request date narrow first; filters count within them.
  const tab = tabs?.find((t) => t.key === get("status")) ?? tabs?.[0];
  const view = get("view") || "open";
  const inShow = (r: ContentRequest) => {
    if (!show || view === "all") return true;
    if (view === "open") return OPEN_CONTENT_STATUSES.includes(r.status);
    if (view === "inactive") return INACTIVE_CONTENT_STATUSES.includes(r.status);
    return r.status === view;
  };
  const inRange = (r: ContentRequest) => {
    const d = manilaDay(r.created_at);
    return (!range.from || d >= range.from) && (!range.to || d <= range.to);
  };
  const inTab = (r: ContentRequest, t = tab) => !t?.statuses || t.statuses.includes(r.status);
  const base = requests.filter((r) => inShow(r) && inRange(r));
  const passes = (r: ContentRequest, except?: FilterKey) =>
    (Object.keys(filters) as FilterKey[]).every(
      (k) => k === except || !filters[k].length || valuesFor[k](r).some((v) => filters[k].includes(v)),
    ) && words.every((w) => text(r).includes(w));
  const filtered = base.filter((r) => passes(r));
  const sortValue: Record<SortKey, (r: ContentRequest) => string | number> = {
    code: (r) => r.request_code,
    created: (r) => r.created_at,
    needed: (r) => r.needed_by,
    title: (r) => (r.title ?? "").toLowerCase(),
    type: (r) => kind(r).toLowerCase(),
    status: (r) => (CONTENT_STATUS_ORDER as readonly string[]).indexOf(r.status),
    deal_name: (r) => (r.deal_name ?? "").toLowerCase(),
    deal_size: (r) => r.deal_size ?? -1,
    campaign: (r) => campaign(r).toLowerCase(),
    requester: (r) => requester(r).toLowerCase(),
    team: (r) => team(r.team_id).toLowerCase(),
    account: (r) => (accounts?.[r.id] ?? []).join(", ").toLowerCase(),
  };
  const shown = filtered
    .filter((r) => inTab(r))
    .sort((a, b) => {
      const x = sortValue[sort.key](a);
      const y = sortValue[sort.key](b);
      return (x < y ? -1 : x > y ? 1 : 0) * (sort.desc ? -1 : 1);
    });
  const facet = (k: FilterKey) => {
    const counts = new Map<string, number>();
    for (const r of base.filter((x) => inTab(x) && passes(x, k)))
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
  const Th = ({ k, children }: { k: SortKey; children: React.ReactNode }) => {
    const on = sort.key === k;
    const Icon = !on ? ArrowUpDownIcon : sort.desc ? ArrowDownIcon : ArrowUpIcon;
    return (
      <th
        className="px-3 py-2 font-medium whitespace-nowrap"
        aria-sort={on ? (sort.desc ? "descending" : "ascending") : "none"}
      >
        <button
          type="button"
          onClick={() => setSort({ key: k, desc: on ? !sort.desc : k === "created" || k === "needed" })}
          className={cn("inline-flex items-center gap-1 hover:text-foreground", on && "text-foreground")}
        >
          {children}
          <Icon className={cn("size-3.5", !on && "opacity-40")} />
        </button>
      </th>
    );
  };
  const href = (r: ContentRequest) =>
    mine ? `/content/requests/${r.request_code}` : `/content/pipeline/${r.request_code}`;
  const cols = (mine ? 7 : 9) + (showDeal ? 2 : 0) + (accounts ? 1 : 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{title}</h1>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
        {actions}
      </div>
      {summary}
      {tabs && (
        <div className="flex flex-wrap gap-1 border-b">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setParams({ status: t.key === tabs[0].key ? null : t.key })}
              className={cn(
                "-mb-px border-b-2 px-3 py-2 text-sm whitespace-nowrap",
                tab?.key === t.key
                  ? "border-brand font-medium text-brand"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {t.label}{" "}
              <span className="text-xs tabular-nums opacity-70">{filtered.filter((r) => inTab(r, t)).length}</span>
            </button>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {show && <ViewSwitch list={show} />}
        <div className="relative w-full sm:w-64">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search"
            className="h-8 bg-background pl-8"
            aria-label="Search content requests"
          />
        </div>
        {(statusFilter || mine) && filter("status", "Status")}
        {!mine && filter("team", "Team")}
        {filter("type", "Asset type")}
        {!mine && filter("campaign", "Campaign")}
        <DateFilter from={range.from} to={range.to} onChange={(from, to) => setRange({ from, to })} />
      </div>
      <div className="overflow-x-auto rounded-xl border bg-background">
        <table className="zebra w-full min-w-[1100px] text-sm">
          <thead>
            <tr className="border-b bg-muted/40 text-left text-muted-foreground">
              <Th k="code">Request ID</Th>
              <Th k="created">Request Date</Th>
              <Th k="needed">Date Needed</Th>
              <Th k="title">Request Title</Th>
              <Th k="type">Asset Type</Th>
              <Th k="status">Status</Th>
              {showDeal && <Th k="deal_name">Deal Name</Th>}
              {showDeal && <Th k="deal_size">Deal Size</Th>}
              {accounts && <Th k="account">ABM Account</Th>}
              <Th k="campaign">Campaign</Th>
              {!mine && <Th k="requester">Requester&apos;s Name</Th>}
              {!mine && <Th k="team">Requester&apos;s Team</Th>}
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 && (
              <tr>
                <td colSpan={cols} className="px-3 py-10 text-center text-muted-foreground">
                  {requests.length
                    ? "No requests here."
                    : mine
                      ? "You haven't filed a content request yet."
                      : "No content requests yet."}
                </td>
              </tr>
            )}
            {shown.map((r) => (
              <LinkRow key={r.id} href={href(r)}>
                {/* Not blue: the whole row opens the request (owner, Dec 29). */}
                <td className="px-3 py-2 font-mono font-medium whitespace-nowrap">{r.request_code}</td>
                <td className="px-3 py-2 whitespace-nowrap">{day(r.created_at)}</td>
                <td className="px-3 py-2 whitespace-nowrap">{day(r.needed_by)}</td>
                <td className="max-w-72 px-3 py-2 font-medium">{r.title ?? "—"}</td>
                <td className="px-3 py-2">{kind(r)}</td>
                <td className="px-3 py-2">
                  {/* Changeable right in the table for Marketing (owner, Dec 29). */}
                  {mine ? (
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap",
                        CONTENT_STATUS_STYLES[r.status],
                      )}
                    >
                      {CONTENT_STATUS_LABELS[r.status] ?? r.status}
                    </span>
                  ) : (
                    <ContentStatusSelect req={r} className="h-7" />
                  )}
                </td>
                {showDeal && <td className="px-3 py-2">{r.deal_name ?? "—"}</td>}
                {showDeal && (
                  <td className="px-3 py-2 whitespace-nowrap tabular-nums">
                    {r.deal_size === null ? "—" : formatPeso(r.deal_size)}
                  </td>
                )}
                {accounts && <td className="px-3 py-2">{accounts[r.id]?.join(", ") || "—"}</td>}
                <td className="px-3 py-2">{campaign(r) || "—"}</td>
                {!mine && (
                  <td className={cn("px-3 py-2", r.marketing_initiated && "text-muted-foreground italic")}>
                    {requester(r)}
                  </td>
                )}
                {!mine && <td className="px-3 py-2">{team(r.team_id)}</td>}
              </LinkRow>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
