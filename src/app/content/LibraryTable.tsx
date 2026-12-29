"use client";

import { format, parseISO } from "date-fns";
import { ExternalLinkIcon, EyeOffIcon, PlusIcon, SearchIcon } from "lucide-react";
import Link from "next/link";
import { LinkRow } from "@/components/data-table/LinkRow";
import { useMemo, useState } from "react";
import { CopyButton } from "@/components/CopyButton";
import { FilterMenu } from "@/components/FilterMenu";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { type ContentItem, HIDDEN_NOTE, itemSearchText, itemYear, searchWords } from "@/lib/content";
import type { ContentLists } from "@/lib/content-data";
import { cn } from "@/lib/utils";
import { ItemDialog } from "./ItemDialog";

export type LibraryFilters = {
  service: string[];
  asset: string[];
  industry: string[];
  campaign: string[];
  year: string[];
  visibility: string[];
};
type Filters = LibraryFilters;
const EMPTY: Filters = { service: [], asset: [], industry: [], campaign: [], year: [], visibility: [] };
const PAGE = 100;

// The Content Hub library (owner, Dec 28): a table like the Design Pipeline;
// everything shown is searchable. Filters: Service, Asset type, Industry,
// Year, and Hidden / Publicly available.
export function LibraryTable({
  items,
  lists,
  stage,
  canEdit,
  initial,
  tabs,
}: {
  items: ContentItem[];
  lists: ContentLists;
  // "archived" (owner, Dec 29): Content Pipeline → Archive; no Add button.
  stage: "completed" | "in_progress" | "archived";
  canEdit: boolean;
  // Filters from the link (At a glance, owner Dec 29), e.g. ?service=AI.
  initial?: Partial<Filters>;
  // The Library's tabs (All content | At a glance).
  tabs?: React.ReactNode;
}) {
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<Filters>({ ...EMPTY, ...initial });
  const [shownCount, setShownCount] = useState(PAGE);
  const [adding, setAdding] = useState(false);
  const words = useMemo(() => searchWords(search), [search]);
  const texts = useMemo(() => new Map(items.map((i) => [i.id, itemSearchText(i)])), [items]);

  const valuesFor: Record<keyof Filters, (i: ContentItem) => string[]> = {
    service: (i) => i.services,
    asset: (i) => (i.asset_type ? [i.asset_type] : []),
    industry: (i) => (i.industry ? [i.industry] : []),
    campaign: (i) => (i.campaign ? [i.campaign] : []),
    year: (i) => (itemYear(i) ? [String(itemYear(i))] : []),
    visibility: (i) => [i.hidden ? "hidden" : "visible", i.publicly_available ? "public" : "not_public"],
  };
  const passes = (i: ContentItem, except?: keyof Filters) =>
    (Object.keys(filters) as (keyof Filters)[]).every(
      (k) => k === except || !filters[k].length || valuesFor[k](i).some((v) => filters[k].includes(v)),
    ) && words.every((w) => texts.get(i.id)!.includes(w));
  const shown = items.filter((i) => passes(i));

  // Choices with how many items each would show (the other filters on).
  const facet = (k: keyof Filters, order: string[], label: (v: string) => string = (v) => v) => {
    const counts = new Map<string, number>();
    for (const i of items.filter((x) => passes(x, k)))
      for (const v of valuesFor[k](i)) counts.set(v, (counts.get(v) ?? 0) + 1);
    return [...new Set([...order, ...counts.keys(), ...filters[k]])]
      .filter((v) => (counts.get(v) ?? 0) > 0 || filters[k].includes(v))
      .map((v) => ({ value: v, label: label(v), count: counts.get(v) ?? 0 }));
  };
  const years = [...new Set(items.map((i) => itemYear(i)).filter(Boolean))].sort((a, b) => b! - a!).map(String);
  const VIS: Record<string, string> = {
    public: "Publicly available",
    not_public: "Not publicly available",
    hidden: "Hidden",
    visible: "Not hidden",
  };
  const active = Object.values(filters).reduce((n, v) => n + v.length, 0) + words.length;
  const set = (k: keyof Filters) => (v: string[]) => {
    setFilters({ ...filters, [k]: v });
    setShownCount(PAGE);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">
            {stage === "completed" ? "Library" : stage === "archived" ? "Archive" : "In progress"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {stage === "completed"
              ? "Completed marketing content. Search, filter and copy links."
              : stage === "archived"
                ? "Archived content, seen only by Marketing. Open one to restore it."
                : "Content still being written or reviewed. Marketing only for now."}
          </p>
        </div>
        {canEdit && stage !== "archived" && !tabs && (
          <Button onClick={() => setAdding(true)}>
            <PlusIcon />
            Add content
          </Button>
        )}
      </div>

      {tabs}
      <div className="flex flex-wrap items-center gap-2">
        {canEdit && stage !== "archived" && tabs && (
          <Button size="sm" onClick={() => setAdding(true)} className="order-last ml-auto">
            <PlusIcon />
            Add content
          </Button>
        )}
        <div className="relative w-full sm:w-72">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setShownCount(PAGE);
            }}
            placeholder="Search titles, tags, clients, links"
            className="h-9 pl-8"
            aria-label="Search the library"
          />
        </div>
        <FilterMenu
          label="Service"
          options={facet("service", lists.services)}
          value={filters.service}
          onChange={set("service")}
        />
        <FilterMenu
          label="Asset type"
          options={facet("asset", lists.assetTypes)}
          value={filters.asset}
          onChange={set("asset")}
        />
        <FilterMenu
          label="Industry"
          options={facet("industry", lists.industries)}
          value={filters.industry}
          onChange={set("industry")}
        />
        <FilterMenu
          label="Campaign"
          options={facet(
            "campaign",
            [...new Set(items.map((i) => i.campaign).filter((c): c is string => !!c))].sort((a, b) =>
              a.localeCompare(b),
            ),
          )}
          value={filters.campaign}
          onChange={set("campaign")}
        />
        <FilterMenu label="Year" options={facet("year", years)} value={filters.year} onChange={set("year")} />
        <FilterMenu
          label="Visibility"
          options={facet("visibility", Object.keys(VIS), (v) => VIS[v] ?? v)}
          value={filters.visibility}
          onChange={set("visibility")}
        />
        {active > 0 && (
          <>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setFilters(EMPTY);
                setSearch("");
              }}
            >
              Clear filters
            </Button>
            <span className="text-xs text-muted-foreground">
              Showing {shown.length} of {items.length}
            </span>
          </>
        )}
      </div>

      <div className="overflow-x-auto rounded-xl border">
        <table className="zebra w-full min-w-[1100px] text-sm">
          <thead>
            <tr className="border-b bg-muted/40 text-left text-muted-foreground">
              <th className="w-[28%] min-w-80 px-3 py-2 font-medium">Title</th>
              <th className="px-3 py-2 font-medium">Service</th>
              <th className="px-3 py-2 font-medium">Asset type</th>
              <th className="px-3 py-2 font-medium">Industry</th>
              <th className="px-3 py-2 font-medium whitespace-nowrap">Published</th>
              <th className="px-3 py-2 font-medium">Page link</th>
              <th className="px-3 py-2 font-medium">Final material</th>
              <th className="px-3 py-2 font-medium">Campaign</th>
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 && (
              <tr>
                <td colSpan={8} className="px-3 py-10 text-center text-muted-foreground">
                  {items.length ? "Nothing matches your search or filters." : "Nothing here yet."}
                </td>
              </tr>
            )}
            {shown.slice(0, shownCount).map((i) => (
              // Hover tint + click anywhere opens the item (owner, Dec 29).
              <LinkRow key={i.id} href={`/content/items/${i.id}`}>
                <td className="px-3 py-2">
                  <Link href={`/content/items/${i.id}`} className="font-medium hover:text-brand hover:underline">
                    {i.title}
                  </Link>
                  <span className="mt-0.5 flex flex-wrap gap-1">
                    {i.hidden && (
                      <span
                        className="inline-flex items-center gap-1 rounded bg-slate-200 px-1.5 text-[11px] font-medium text-slate-700 dark:bg-slate-700 dark:text-slate-200"
                        title={HIDDEN_NOTE}
                      >
                        <EyeOffIcon className="size-3" />
                        Hidden
                      </span>
                    )}
                    {i.publicly_available && (
                      <span className="rounded bg-emerald-100 px-1.5 text-[11px] font-medium text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200">
                        Publicly available
                      </span>
                    )}
                  </span>
                </td>
                <td className="px-3 py-2">{i.services.join(", ") || "—"}</td>
                <td className="px-3 py-2">{i.asset_type ?? "—"}</td>
                <td className="px-3 py-2">{i.industry ?? "—"}</td>
                <td className="px-3 py-2 whitespace-nowrap">
                  {i.published_on ? format(parseISO(i.published_on), "MMM d, yyyy") : (i.published_year ?? "—")}
                </td>
                {/* "Website link ↗" / "YouTube link ↗", one per line (owner, Dec 29). */}
                <td className="px-3 py-2">
                  {i.page_link || i.youtube_link ? (
                    <span className="flex flex-col gap-1">
                      {i.page_link && <PageLink url={i.page_link} label="Website link" />}
                      {i.youtube_link && <PageLink url={i.youtube_link} label="YouTube link" />}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </td>
                <td className="px-3 py-2">
                  <LinkCell url={i.final_link} label="final material link" />
                </td>
                <td className="px-3 py-2">{i.campaign ?? "—"}</td>
              </LinkRow>
            ))}
          </tbody>
        </table>
      </div>
      {shown.length > shownCount && (
        <div className="text-center">
          <Button variant="outline" onClick={() => setShownCount((n) => n + PAGE)}>
            Show more ({shown.length - shownCount} left)
          </Button>
        </div>
      )}

      {adding && stage !== "archived" && (
        <ItemDialog item={null} stage={stage} lists={lists} onClose={() => setAdding(false)} />
      )}
    </div>
  );
}

// A link that opens in a new tab, with a Copy button beside it (owner, Dec 28).
// A named link with an arrow and a copy button.
export function PageLink({ url, label }: { url: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-0.5 whitespace-nowrap">
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        title={url}
        className="inline-flex items-center gap-1 font-medium text-brand hover:underline"
      >
        {label}
        <ExternalLinkIcon className="size-3.5 shrink-0" />
      </a>
      <CopyButton value={url} label={`Copy ${label}`} />
    </span>
  );
}

export function LinkCell({ url, label, full = false }: { url: string | null; label: string; full?: boolean }) {
  if (!url) return <span className="text-muted-foreground">—</span>;
  const short = url.replace(/^https?:\/\/(www\.)?/, "");
  return (
    <span className="inline-flex max-w-full items-center gap-0.5">
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className={cn("text-brand hover:underline", full ? "break-all" : "block max-w-48 truncate")}
        title={url}
      >
        {full ? url : short}
      </a>
      <CopyButton value={url} label={`Copy ${label}`} />
    </span>
  );
}
