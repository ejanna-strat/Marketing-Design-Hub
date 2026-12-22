import Link from "next/link";
import { redirect } from "next/navigation";
import { DataTableToolbar } from "@/components/data-table/DataTableToolbar";
import { WIP_CAP, wipPoints } from "@/lib/tiers";
import { RememberList } from "@/components/data-table/ListMemory";
import { ViewSwitch } from "@/components/data-table/ViewSwitch";
import { requireStaff } from "@/lib/auth";
import { facetsInView, listRequests, markAvailable, parseListParams } from "@/lib/requests/list";
import { statusFilterOptions } from "@/lib/statuses";
import { createClient } from "@/lib/supabase/server";
import { DesignerTabs } from "./DesignerTabs";
import { PipelineTable } from "./PipelineTable";

export default async function PipelinePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireStaff();
  const sp = await searchParams;
  const params = parseListParams(sp);
  // Completed requests moved to their own page (owner, Oct 30); old links
  // keep their other filters.
  if (params.view === "completed") {
    const rest = new URLSearchParams();
    for (const [key, value] of Object.entries(sp)) {
      if (key !== "view" && typeof value === "string") rest.set(key, value);
    }
    redirect(`/admin/completed${rest.size ? `?${rest}` : ""}`);
  }
  // Everyone opens on All + Open, so new requests are seen at once (owner,
  // Oct 21; replaces "designers open on their own tab").
  const supabase = await createClient();

  const options = { searchRequester: true, scope: "pipeline" } as const;
  const [{ rows, total }, facets, designers, teams, types, open, tiers] = await Promise.all([
    listRequests(supabase, params, options),
    facetsInView(supabase, params, options),
    supabase.from("designers").select("id, display_name, active").order("display_name"),
    supabase.from("teams").select("id, name").order("sort_order"),
    supabase.from("request_types").select("id, name").order("sort_order"),
    // Open work (not Completed, On hold, Cancelled or Returned) for the tab counts.
    supabase
      .from("requests")
      .select("designer_ids, status, tier, request_designers(designer_id, response)")
      .not("status", "in", "(completed,on_hold,cancelled,rejected)"),
    supabase.from("tiers").select("id, wip_points"),
  ]);
  const openRows = open.data ?? [];
  // A request counts in each of its designers' tabs (owner, Nov 12).
  const counts: Record<string, number> = { all: openRows.length };
  for (const r of openRows) {
    for (const key of r.designer_ids.length ? r.designer_ids : ["none"]) counts[key] = (counts[key] ?? 0) + 1;
  }
  const wip = wipPoints(openRows, tiers.data ?? []);
  const designerOptions = (designers.data ?? []).map((d) => ({ id: d.id, name: d.display_name, active: d.active }));
  // Tabs: active designers, plus a former designer if their tab is open.
  const tabDesigners = designerOptions.filter((d) => d.active || d.id === params.designer);

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold">Marketing Design Pipeline</h1>
        <p className="text-muted-foreground">
          <span className="font-semibold text-foreground">{counts.all} open requests</span>
          {counts.none ? ` · ${counts.none} unassigned` : ""} · Finished requests are on{" "}
          <Link href="/admin/completed" className="text-brand hover:underline">
            Completed Requests
          </Link>
          , cancelled and returned ones on{" "}
          <Link href="/admin/inactive" className="text-brand hover:underline">
            Inactive Requests
          </Link>
          .
        </p>
        {/* What the WIP points beside each designer mean (owner, Dec 15); the
            points per tier come from Hub settings → Tiers. */}
        <p className="text-sm text-muted-foreground">
          <span className="font-medium text-foreground">WIP points</span> show each designer&apos;s active work: every
          request they&apos;ve started (In progress, For review or For revision) adds its tier&apos;s points (
          {(tiers.data ?? [])
            .sort((a, b) => a.id - b.id)
            .map((t) => `Tier ${t.id}: ${t.wip_points}`)
            .join(" · ")}
          ; no tier yet: 1). The maximum is {WIP_CAP}: a designer can&apos;t start another request if it would take them
          over. Not started, On hold and Completed requests don&apos;t count.
        </p>
      </div>
      <RememberList label="Marketing Design Pipeline" />
      <DesignerTabs
        designers={tabDesigners}
        current={params.designer}
        myDesignerId={user.designerId}
        counts={counts}
        wip={wip}
      />
      <DataTableToolbar
        leading={<ViewSwitch />}
        filters={[
          {
            key: "status",
            label: "Status",
            // Cancelled and Returned live on the Inactive Requests page.
            options: statusFilterOptions(null, facets.status),
          },
          {
            key: "team",
            label: "Team",
            options: markAvailable(
              (teams.data ?? []).map((t) => ({ value: t.id, label: t.name })),
              facets.team,
            ),
          },
          {
            key: "type",
            label: "Type",
            options: markAvailable(
              (types.data ?? []).map((t) => ({ value: t.id, label: t.name })),
              facets.type,
            ),
          },
        ]}
        toggles={[{ key: "rush", label: "Rush", count: facets.rush }]}
      />
      <PipelineTable
        rows={rows}
        total={total}
        page={params.page}
        pageSize={params.pageSize}
        designers={designerOptions}
        viewer={{
          designerId: user.designerId,
          isManager: user.isManager,
          isAdmin: user.isAdmin,
          isMarketingLead: user.isMarketingLead,
        }}
      />
    </div>
  );
}
