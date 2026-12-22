"use client";

import Link from "next/link";
import { columnHelper, DataTable } from "@/components/data-table/DataTable";
import { Highlight } from "@/components/data-table/Highlight";
import { OutputLinksCell } from "@/components/LinkifiedText";
import { outputLinks } from "@/lib/links";
import { StarsDisplay } from "@/components/feedback/Stars";
import { StatusBadge } from "@/components/StatusBadge";
import { formatDate } from "@/lib/dates";
import { one, overallRating } from "@/lib/feedback";
import { accepted, designerNames } from "@/lib/requests/designers";
import type { RequestListRow } from "@/lib/requests/list";

const col = columnHelper<RequestListRow>();

const columns = col.columns([
  col.accessor("request_code", {
    header: "Request ID",
    cell: (info) => (
      <Link href={`/my-requests/${info.getValue()}`} className="font-mono font-medium text-foreground">
        <Highlight text={info.getValue()} />
      </Link>
    ),
  }),
  col.accessor("created_at", { header: "Request Date", cell: (info) => formatDate(info.getValue()) }),
  col.accessor("first_draft_due", { header: "First Draft", cell: (info) => formatDate(info.getValue()) }),
  col.accessor("date_needed", { header: "Final Delivery", cell: (info) => formatDate(info.getValue()) }),
  col.accessor("title", { header: "Request Title", cell: (info) => <Highlight text={info.getValue()} /> }),
  col.accessor((r) => r.request_type?.name ?? "", {
    id: "type",
    header: "Type of Request",
    cell: (info) => <Highlight text={info.getValue()} />,
  }),
  col.accessor("output_needed", { header: "Output Needed", cell: (info) => <Highlight text={info.getValue()} /> }),
  col.accessor("status", {
    header: "Status",
    // On hold shows the team's reason under the tag (owner, Dec 15).
    cell: (info) => {
      const reason = info.getValue() === "on_hold" ? info.row.original.on_hold_reason : null;
      return (
        <div className="space-y-1">
          <StatusBadge status={info.getValue()} audience="requester" />
          {reason && (
            <p className="line-clamp-3 max-w-56 text-xs whitespace-normal text-muted-foreground" title={reason}>
              Reason: {reason}
            </p>
          )}
        </div>
      );
    },
  }),
  // Designers who have accepted, e.g. "Sofia, Dasha"; anyone still to accept
  // isn't shown to the requester yet (owner, Nov 12).
  col.accessor((r) => designerNames(accepted(r.request_designers)), {
    id: "designer",
    header: "Assigned Designer",
    cell: (info) =>
      info.getValue() ? <Highlight text={info.getValue()} /> : <span className="text-muted-foreground">—</span>,
  }),
  col.accessor("link_to_output", {
    header: "Link to Output",
    cell: (info) => <OutputLinksCell links={outputLinks(info.row.original)} />,
  }),
  col.display({
    id: "feedback",
    header: "Overall Feedback",
    cell: (info) => {
      const r = info.row.original;
      const f = one(r.feedback);
      if (f) return <StarsDisplay value={overallRating(f)} />;
      if (r.status === "completed") {
        return (
          <Link href={`/feedback/${r.request_code}`} className="font-medium text-brand hover:underline">
            Share feedback
          </Link>
        );
      }
      return <span className="text-muted-foreground">—</span>;
    },
  }),
]);

export function MyRequestsTable({
  rows,
  total,
  page,
  pageSize,
}: {
  rows: RequestListRow[];
  total: number;
  page: number;
  pageSize: number;
}) {
  return (
    <DataTable
      columns={columns}
      data={rows}
      rowHref={(r) => `/my-requests/${r.request_code}`}
      total={total}
      page={page}
      pageSize={pageSize}
      sortable={["request_code", "created_at", "first_draft_due", "date_needed", "title", "output_needed", "status"]}
      columnClassNames={{
        title: "min-w-48 whitespace-normal",
        output_needed: "min-w-36 whitespace-normal",
        type: "min-w-36 whitespace-normal",
      }}
      emptyMessage="No requests yet. Your design requests will show up here."
    />
  );
}
