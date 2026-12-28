import { cookies } from "next/headers";
import { HubMenu } from "@/components/shell/HubMenu";
import { Sidebar } from "@/components/shell/Sidebar";
import { SIDEBAR_COOKIE } from "@/components/shell/sidebar-cookie";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { contentMenu } from "../menu";

// Content Hub's Marketing pages (owner, Dec 28): Creative Hub's left menu.
export default async function ContentTeamLayout({ children }: { children: React.ReactNode }) {
  await requireStaff();
  const collapsed = (await cookies()).get(SIDEBAR_COOKIE)?.value === "collapsed";
  const supabase = await createClient();
  const { count } = await supabase
    .from("content_requests")
    .select("id", { count: "exact", head: true })
    .eq("status", "new_request");
  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-muted/30">
      <div className="flex gap-6 px-4 py-6 sm:px-6">
        <Sidebar initialCollapsed={collapsed}>
          <HubMenu items={contentMenu(count ?? 0)} />
        </Sidebar>
        <main className="min-w-0 flex-1 space-y-5">{children}</main>
      </div>
    </div>
  );
}
