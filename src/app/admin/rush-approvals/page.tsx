import { FileTextIcon } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LinkRow } from "@/components/data-table/LinkRow";
import { RushDecisionButtons } from "@/components/requests/RushDecision";
import { Button } from "@/components/ui/button";
import { RushTag } from "@/components/requests/RushTag";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireStaff } from "@/lib/auth";
import { formatDate, formatDateTime } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

const COLUMNS =
  "id, request_code, title, requester_name, created_at, first_draft_due, date_needed, tier, bu_head_name, bu_head_email, rush_status, rush_decided_at, rush_decline_reason, output_needed, tier_info:tiers(name, first_draft_days, final_days), team:teams(name), request_type:request_types(name), decider:profiles!requests_rush_decided_by_fkey(full_name)";

// Rush Approvals (owner, Dec 14): RUSH requests from Business Units other than
// Marketing wait here for a Marketing Lead. Nobody can be assigned until it's
// approved. Super Admins see the page; only Marketing Leads decide.
export default async function RushApprovalsPage() {
  const user = await requireStaff();
  if (!user.isMarketingLead && !user.isSuperAdmin) redirect("/admin/pipeline");
  const supabase = await createClient();
  const [{ data: waiting }, { data: decided }] = await Promise.all([
    supabase.from("requests").select(COLUMNS).eq("rush_status", "pending").order("created_at"),
    supabase
      .from("requests")
      .select(COLUMNS)
      .in("rush_status", ["approved", "declined"])
      .order("rush_decided_at", { ascending: false })
      .limit(20),
  ]);

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold">Rush Approvals</h1>
        <p className="text-muted-foreground">
          <span className="font-semibold text-foreground">{waiting?.length ?? 0} waiting</span> · Rush requests need BU
          Head approval, coordinated with the Marketing Manager. Fulfilling a rush request means we must pause another
          active request.
        </p>
        {!user.isMarketingLead && (
          <p className="text-sm text-muted-foreground">
            Only Marketing Leads approve or decline. You can see the list.
          </p>
        )}
      </div>

      {(waiting ?? []).length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-muted-foreground">No RUSH requests are waiting.</CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {(waiting ?? []).map((r) => (
            <Card key={r.id}>
              <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <p className="flex items-center gap-2 font-mono text-sm text-muted-foreground">
                    <Link
                      href={`/admin/requests/${r.request_code}`}
                      className="font-medium text-foreground hover:underline"
                    >
                      {r.request_code}
                    </Link>
                    <RushTag />
                  </p>
                  <CardTitle className="text-lg">{r.title}</CardTitle>
                  <p className="text-sm text-muted-foreground">
                    {r.request_type?.name} · {r.output_needed} · {r.requester_name} ({r.team?.name}) · filed{" "}
                    {formatDateTime(r.created_at)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {/* The whole request before deciding (owner, Dec 16). */}
                  <Button asChild size="sm" variant="outline">
                    <Link href={`/admin/requests/${r.request_code}`}>
                      <FileTextIcon />
                      View full request
                    </Link>
                  </Button>
                  {user.isMarketingLead && <RushDecisionButtons requestId={r.id} />}
                </div>
              </CardHeader>
              <CardContent>
                <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <dt className="text-muted-foreground">Estimated tier</dt>
                    <dd>
                      {r.tier_info
                        ? `Tier ${r.tier}: ${r.tier_info.name} (${r.tier_info.first_draft_days} / ${r.tier_info.final_days} working days)`
                        : "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">First Draft Deadline</dt>
                    <dd>{formatDate(r.first_draft_due)}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Final Delivery Deadline</dt>
                    <dd>{formatDate(r.date_needed)}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">BU Head</dt>
                    <dd className="break-words">{r.bu_head_name ? `${r.bu_head_name} · ${r.bu_head_email}` : "—"}</dd>
                  </div>
                </dl>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {(decided ?? []).length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Recent decisions</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="zebra w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="px-3 py-2 font-medium">Request ID</th>
                  <th className="px-3 py-2 font-medium">Request Title</th>
                  <th className="px-3 py-2 font-medium">Decision</th>
                  <th className="px-3 py-2 font-medium">By</th>
                  <th className="px-3 py-2 font-medium">When</th>
                  <th className="px-3 py-2 font-medium">Reason</th>
                </tr>
              </thead>
              <tbody>
                {(decided ?? []).map((r) => (
                  // The whole row opens the request (owner, Dec 16).
                  <LinkRow key={r.id} href={`/admin/requests/${r.request_code}`}>
                    <td className="px-3 py-2 font-mono whitespace-nowrap">
                      <Link href={`/admin/requests/${r.request_code}`} className="hover:underline">
                        {r.request_code}
                      </Link>
                    </td>
                    <td className="px-3 py-2">{r.title}</td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      {r.rush_status === "approved" ? (
                        <span className="font-medium text-emerald-700 dark:text-emerald-400">Approved</span>
                      ) : (
                        <span className="font-medium text-red-700 dark:text-red-400">Declined</span>
                      )}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">{r.decider?.full_name ?? "—"}</td>
                    <td className="px-3 py-2 whitespace-nowrap">{formatDateTime(r.rush_decided_at)}</td>
                    <td className="px-3 py-2">{r.rush_decline_reason ?? "—"}</td>
                  </LinkRow>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
