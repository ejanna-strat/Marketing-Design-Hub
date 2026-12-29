import {
  ArchiveIcon,
  BarChart3Icon,
  BriefcaseBusinessIcon,
  CircleCheckBigIcon,
  ClipboardListIcon,
  FilePenLineIcon,
  LayoutDashboardIcon,
  MessageSquareHeartIcon,
  SettingsIcon,
  TargetIcon,
  XCircleIcon,
} from "lucide-react";
import type { HubMenuItem } from "@/components/shell/HubMenu";
import { CONTENT_STATUS_LABELS, MOVING_CONTENT_STATUSES } from "@/lib/content";

// Content Hub's Marketing team menu (owner, Dec 28; order and dropdowns Dec 29),
// in Creative Hub's order. Content Pipeline: All / New Requests, red count =
// New requests. In progress: the statuses still moving, with counts.
// Dashboard and Analytics since Dec 29.
export function contentMenu(counts: Record<string, number>): HubMenuItem[] {
  const moving = MOVING_CONTENT_STATUSES.reduce((n, s) => n + (counts[s] ?? 0), 0);
  const loaded = counts.all !== undefined;
  return [
    { title: "Dashboard", icon: LayoutDashboardIcon, href: "/content/dashboard" },
    {
      title: "Content Pipeline",
      icon: ClipboardListIcon,
      href: "/content/pipeline",
      count: counts.new_request ?? 0,
      group: {
        param: "status",
        items: [
          { label: "All", value: "all", count: counts.all },
          { label: "New Requests", value: "new_request", count: loaded ? (counts.new_request ?? 0) : undefined },
        ],
      },
    },
    {
      title: "In progress",
      icon: FilePenLineIcon,
      href: "/content/in-progress",
      count: loaded ? moving : undefined,
      group: {
        param: "status",
        plainCount: true,
        items: MOVING_CONTENT_STATUSES.map((s) => ({
          label: CONTENT_STATUS_LABELS[s],
          value: s,
          count: loaded ? (counts[s] ?? 0) : undefined,
        })),
      },
    },
    { title: "Completed Requests", icon: CircleCheckBigIcon, href: "/content/completed" },
    { title: "Deal Requests", icon: BriefcaseBusinessIcon, href: "/content/deals" },
    { title: "ABM Requests", icon: TargetIcon, href: "/content/abm" },
    { title: "Archive", icon: ArchiveIcon, href: "/content/archive" },
    { title: "Inactive Requests", icon: XCircleIcon, href: "/content/inactive" },
    { title: "Feedback", icon: MessageSquareHeartIcon, href: "/content/feedback" },
    { title: "Analytics", icon: BarChart3Icon, href: "/content/analytics" },
    { title: "Hub settings", icon: SettingsIcon, href: "/content/settings" },
  ];
}
