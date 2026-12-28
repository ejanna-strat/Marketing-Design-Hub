import { cookies } from "next/headers";
import { HubMenu } from "@/components/shell/HubMenu";
import { Sidebar } from "@/components/shell/Sidebar";
import { SIDEBAR_COOKIE } from "@/components/shell/sidebar-cookie";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { INACTIVE_CONTENT_STATUSES, PIPELINE_VIEWS } from "@/lib/content";
import { contentMenu } from "../menu";

// Content Hub's Marketing pages (owner, Dec 28): Creative Hub's left menu.
export default async function ContentTeamLayout({ children }: { children: React.ReactNode }) {
  await requireStaff();
  const collapsed = (await cookies()).get(SIDEBAR_COOKIE)?.value === "collapsed";
  const supabase = await createClient();
  // Counts for the Content Pipeline dropdown (Cancelled / Returned left out).
  const { data } = await supabase
    .from("content_requests")
    .select("status")
    .not("status", "in", `(${INACTIVE_CONTENT_STATUSES.join(",")})`)
    .limit(10000);
  const counts: Record<string, number> = Object.fromEntries(PIPELINE_VIEWS.map((v) => [v.key, 0]));
  counts.all = data?.length ?? 0;
  for (const r of data ?? []) counts[r.status] = (counts[r.status] ?? 0) + 1;
  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-muted/30">
      <div className="flex gap-6 px-4 py-6 sm:px-6">
        <Sidebar initialCollapsed={collapsed}>
          <HubMenu items={contentMenu(counts)} />
        </Sidebar>
        <main className="min-w-0 flex-1 space-y-5">{children}</main>
      </div>
    </div>
  );
}
