import { format, parseISO } from "date-fns";
import { PlusIcon } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth";
import { CONTENT_STATUS_LABELS, REQUEST_COLUMNS } from "@/lib/content";
import { createClient } from "@/lib/supabase/server";

// Content requests (owner, Dec 28). Marketing sees all; others their own.
// Confirming, approvals and emails come in the next step.
export default async function ContentRequestsPage() {
  const user = await requireUser();
  const supabase = await createClient();
  let query = supabase.from("content_requests").select(REQUEST_COLUMNS).order("created_at", { ascending: false });
  if (!user.isStaff) query = query.eq("requester_id", user.id);
  const [{ data: requests }, { data: teams }] = await Promise.all([
    query.limit(500),
    supabase.from("teams").select("id, name"),
  ]);
  const team = (id: string | null) => teams?.find((t) => t.id === id)?.name ?? "—";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Content requests</h1>
          <p className="text-sm text-muted-foreground">
            {user.isStaff ? "Every content request." : "Your content requests."} Confirming, approvals and email updates
            are being built next.
          </p>
        </div>
        <Button asChild>
          <Link href="/content/requests/new">
            <PlusIcon />
            New request
          </Link>
        </Button>
      </div>
      <div className="overflow-x-auto rounded-xl border">
        <table className="zebra w-full min-w-[860px] text-sm">
          <thead>
            <tr className="border-b bg-muted/40 text-left text-muted-foreground">
              <th className="px-3 py-2 font-medium">Request ID</th>
              <th className="px-3 py-2 font-medium">Requested</th>
              <th className="px-3 py-2 font-medium">Request</th>
              <th className="px-3 py-2 font-medium">Requester</th>
              <th className="px-3 py-2 font-medium">Business Unit</th>
              <th className="px-3 py-2 font-medium">Needed by</th>
              <th className="px-3 py-2 font-medium">Status</th>
            </tr>
          </thead>
          <tbody>
            {(requests ?? []).length === 0 && (
              <tr>
                <td colSpan={7} className="px-3 py-10 text-center text-muted-foreground">
                  No content requests yet.
                </td>
              </tr>
            )}
            {(requests ?? []).map((r) => (
              <tr key={r.id} className="border-b last:border-0">
                <td className="px-3 py-2">
                  <Link
                    href={`/content/requests/${r.request_code}`}
                    className="font-mono font-medium text-brand hover:underline"
                  >
                    {r.request_code}
                  </Link>
                </td>
                <td className="px-3 py-2 whitespace-nowrap">{format(parseISO(r.created_at), "MMM d, yyyy")}</td>
                <td className="px-3 py-2">{r.request_type.replace(/^Other: /, "")}</td>
                <td className="px-3 py-2">{r.requester_name}</td>
                <td className="px-3 py-2">{team(r.team_id)}</td>
                <td className="px-3 py-2 whitespace-nowrap">{format(parseISO(r.needed_by), "MMM d, yyyy")}</td>
                <td className="px-3 py-2">{CONTENT_STATUS_LABELS[r.status] ?? r.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
