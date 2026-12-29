import { SummaryBox, shareOf } from "@/components/SummaryBox";
import { type ContentRequest, INACTIVE_CONTENT_STATUSES } from "@/lib/content";
import { formatPeso } from "@/lib/money";

// Total / Pending / Completed tiles for Deal and ABM Requests (owner, Dec 29).
// Pending = still open (on hold included); Canceled / Returned count in the
// total only.
export function requestTiles(requests: ContentRequest[], title: string, withDeal = false) {
  const inactive = requests.filter((r) => INACTIVE_CONTENT_STATUSES.includes(r.status));
  const completed = requests.filter((r) => r.status === "completed");
  const pending = requests.filter((r) => r.status !== "completed" && !INACTIVE_CONTENT_STATUSES.includes(r.status));
  const size = (list: ContentRequest[]) => list.reduce((sum, r) => sum + (r.deal_size ?? 0), 0);
  const dealLine = (list: ContentRequest[]) => (withDeal ? [`Deal size ${formatPeso(size(list))}`] : []);
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <SummaryBox
        title={title}
        value={requests.length}
        lines={[
          ...dealLine(requests),
          ...(inactive.length ? [`Includes ${inactive.length} canceled or returned`] : []),
        ]}
      />
      <SummaryBox
        title="Pending"
        value={pending.length}
        rate={shareOf(pending.length, requests.length)}
        lines={["Not completed yet, on hold included", ...dealLine(pending)]}
      />
      <SummaryBox
        title="Completed"
        value={completed.length}
        rate={shareOf(completed.length, requests.length)}
        lines={dealLine(completed)}
      />
    </div>
  );
}
