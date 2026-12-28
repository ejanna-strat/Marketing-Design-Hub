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
import { PIPELINE_VIEWS } from "@/lib/content";

// Content Hub's Marketing team menu (owner, Dec 28), in Creative Hub's order.
// Content Pipeline has a dropdown of its views with counts; the red count is
// New requests only (owner, Dec 29). Dashboard and Analytics come later.
export function contentMenu(counts: Record<string, number>): HubMenuItem[] {
  return [
    { title: "Dashboard", icon: LayoutDashboardIcon },
    {
      title: "Content Pipeline",
      icon: ClipboardListIcon,
      href: "/content/pipeline",
      count: counts.new_request ?? 0,
      group: {
        param: "status",
        items: PIPELINE_VIEWS.map((v) => ({ label: v.label, value: v.key, count: counts[v.key] })),
      },
    },
    { title: "Completed Requests", icon: CircleCheckBigIcon, href: "/content/completed" },
    { title: "Deal Requests", icon: BriefcaseBusinessIcon, href: "/content/deals" },
    { title: "ABM Requests", icon: TargetIcon, href: "/content/abm" },
    { title: "Inactive Requests", icon: XCircleIcon, href: "/content/inactive" },
    { title: "In progress", icon: FilePenLineIcon, href: "/content/in-progress" },
    { title: "Archive", icon: ArchiveIcon, href: "/content/archive" },
    { title: "Feedback", icon: MessageSquareHeartIcon, href: "/content/feedback" },
    { title: "Analytics", icon: BarChart3Icon },
    { title: "Hub settings", icon: SettingsIcon, href: "/content/settings" },
  ];
}
