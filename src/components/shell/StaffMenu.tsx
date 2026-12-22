import {
  ArchiveIcon,
  BarChart3Icon,
  BriefcaseBusinessIcon,
  CircleCheckBigIcon,
  ClipboardListIcon,
  LayoutDashboardIcon,
  MessageSquareHeartIcon,
  SettingsIcon,
  ZapIcon,
} from "lucide-react";
import { cache, Suspense } from "react";
import type { CurrentUser } from "@/lib/auth";
import { PENDING_STATUSES, PENDING_TABS } from "@/lib/statuses";
import { createClient } from "@/lib/supabase/server";
import { MenuTip } from "./MenuTip";
import { NavLink } from "./NavLink";
import { PendingsMenu } from "./PendingsMenu";
import { PipelineMenu } from "./PipelineMenu";

type MenuItem =
  { title: string; icon: typeof ClipboardListIcon; href?: string; count?: number } | "pipeline" | "pendings";

// Later phases show as disabled "Coming soon" items. Hub settings is for the
// whole team; its tabs follow Settings → Access (owner, Dec 15); Members and Announcements are in the Marketing
// Support Hub's Settings (profile menu, owner Nov 20).
// Rush Approvals (owner, Dec 14): Marketing Leads, and Super Admins to see it.
function menuFor(rushCount: number | null): MenuItem[] {
  return [
    { title: "Dashboard", icon: LayoutDashboardIcon, href: "/admin/dashboard" },
    "pipeline",
    "pendings",
    ...(rushCount === null
      ? []
      : [{ title: "Rush Approvals", icon: ZapIcon, href: "/admin/rush-approvals", count: rushCount }]),
    { title: "Completed Requests", icon: CircleCheckBigIcon, href: "/admin/completed" },
    { title: "Deal Requests", icon: BriefcaseBusinessIcon, href: "/admin/deals" },
    { title: "Inactive Requests", icon: ArchiveIcon, href: "/admin/inactive" },
    { title: "Feedback", icon: MessageSquareHeartIcon, href: "/admin/feedback" },
    { title: "Analytics", icon: BarChart3Icon, href: "/admin/analytics" },
    { title: "Hub settings", icon: SettingsIcon, href: "/admin/settings" },
  ];
}

// Collapsed menu (icons only): labels hide, icons centre.
const itemClass =
  "group/item relative flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm group-data-[collapsed=true]/side:justify-center group-data-[collapsed=true]/side:px-0";
const labelClass = "group-data-[collapsed=true]/side:sr-only";

// Open work counts for the menu, loaded once per page even though the menu
// shows twice (left sidebar and the ☰ menu on phones).
const loadMenuData = cache(async (myId: string | null, showRush: boolean) => {
  const supabase = await createClient();
  // Open work (the Pendings statuses), counted per status and per designer.
  const [{ data: open }, { data: designers }, rush] = await Promise.all([
    supabase.from("requests").select("status, designer_ids").in("status", PENDING_STATUSES),
    supabase.from("designers").select("id, display_name").eq("active", true).order("display_name"),
    showRush
      ? supabase.from("requests").select("id", { count: "exact", head: true }).eq("rush_status", "pending")
      : Promise.resolve({ count: null }),
  ]);
  const pendingTabs = PENDING_TABS.map((t) => ({
    ...t,
    count: (open ?? []).filter((r) => (t.statuses as readonly string[]).includes(r.status)).length,
  }));
  // A request counts for each of its designers; Unassigned = none (owner, Nov 12).
  const openFor = (id: string | null) =>
    (open ?? []).filter((r) => (id ? r.designer_ids.includes(id) : r.designer_ids.length === 0)).length;
  const pipelineItems = [
    { value: "none", label: "Unassigned", count: openFor(null) },
    // Your own tab first, like the pipeline tabs (owner, Oct 22).
    ...[...(designers ?? []).filter((d) => d.id === myId), ...(designers ?? []).filter((d) => d.id !== myId)].map(
      (d) => ({
        value: d.id,
        label: d.id === myId ? `${d.display_name} (me)` : d.display_name,
        count: openFor(d.id),
      }),
    ),
  ];

  return { pendingTabs, pipelineItems, rushCount: showRush ? (rush.count ?? 0) : null };
});

// The Marketing team menu items (owner's menu; the left sidebar and the ☰
// menu on phones, owner Oct 24).
export async function StaffMenu({ user }: { user: CurrentUser }) {
  const { pendingTabs, pipelineItems, rushCount } = await loadMenuData(
    user.designerId,
    user.isMarketingLead || user.isSuperAdmin,
  );
  return (
    <>
      {menuFor(rushCount).map((item) =>
        item === "pipeline" ? (
          <Suspense key="pipeline">
            <PipelineMenu items={pipelineItems} />
          </Suspense>
        ) : item === "pendings" ? (
          <Suspense key="pendings">
            <PendingsMenu tabs={pendingTabs} />
          </Suspense>
        ) : item.href ? (
          <NavLink
            key={item.title}
            href={item.href}
            className={`${itemClass} text-muted-foreground hover:bg-muted hover:text-foreground`}
            activeClassName="bg-brand-soft font-medium text-brand hover:bg-brand-soft hover:text-brand"
          >
            <item.icon className="size-4 shrink-0" />
            <span className={`flex-1 ${labelClass}`}>{item.title}</span>
            {!!item.count && (
              <span
                className={`rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] leading-none font-bold text-white tabular-nums ${labelClass}`}
              >
                {item.count}
              </span>
            )}
            <MenuTip>{item.title}</MenuTip>
          </NavLink>
        ) : (
          <div key={item.title} aria-disabled className={`${itemClass} cursor-not-allowed text-muted-foreground/60`}>
            <MenuTip>{item.title} (coming soon)</MenuTip>
            <item.icon className="size-4 shrink-0" />
            <span className={`flex-1 ${labelClass}`}>{item.title}</span>
            <span className={`text-[10px] uppercase tracking-wide ${labelClass}`}>Soon</span>
          </div>
        ),
      )}
    </>
  );
}
