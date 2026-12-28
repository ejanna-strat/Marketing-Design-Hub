import { PlusIcon } from "lucide-react";
import Link from "next/link";
import { SpamNotice } from "@/components/SpamNotice";
import { DataTableToolbar } from "@/components/data-table/DataTableToolbar";
import { RememberList } from "@/components/data-table/ListMemory";
import { ViewSwitch } from "@/components/data-table/ViewSwitch";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth";
import { designerFilterOptions, facetsInView, listRequests, markAvailable, parseListParams } from "@/lib/requests/list";
import { statusOptions } from "@/lib/statuses";
import { createClient } from "@/lib/supabase/server";
import { MyRequestsTable } from "./MyRequestsTable";

export default async function MyRequestsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireUser();
  const params = parseListParams(await searchParams);
  const supabase = await createClient();

  const options = { requesterId: user.id, scope: "requester" } as const;
  const [{ rows, total }, facets, types, designers] = await Promise.all([
    listRequests(supabase, params, options),
    facetsInView(supabase, params, options),
    supabase.from("request_types").select("id, name").order("sort_order"),
    supabase.from("designers").select("id, display_name, active").order("display_name"),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold">My Design Requests</h1>
          <p className="text-muted-foreground">Track the status of the requests you filed.</p>
        </div>
        <Button asChild>
          <Link href="/requests/new">
            <PlusIcon />
            New Design Request
          </Link>
        </Button>
      </div>
      <SpamNotice />
      <RememberList label="My Design Requests" />
      <DataTableToolbar
        leading={<ViewSwitch list="requester" />}
        filters={[
          // Options with none of your requests in the current view are greyed out (owner, Oct 21).
          { key: "status", label: "Status", options: markAvailable(statusOptions("requester"), facets.status) },
          {
            key: "type",
            label: "Type",
            options: markAvailable(
              (types.data ?? []).map((t) => ({ value: t.id, label: t.name })),
              facets.type,
            ),
          },
          {
            key: "assignee",
            label: "Designer",
            options: designerFilterOptions(designers.data ?? [], facets.assignee),
          },
        ]}
      />
      <MyRequestsTable rows={rows} total={total} page={params.page} pageSize={params.pageSize} />
    </div>
  );
}
