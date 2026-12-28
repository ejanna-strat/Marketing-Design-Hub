import {
  BarChart3Icon,
  ClipboardListIcon,
  FilePenLineIcon,
  LayoutDashboardIcon,
  MessageSquareHeartIcon,
  SettingsIcon,
} from "lucide-react";
import type { HubMenuItem } from "@/components/shell/HubMenu";

// Content Hub's Marketing team menu (owner, Dec 28), in Creative Hub's order.
// Dashboard and Analytics come later ("Soon").
export function contentMenu(newCount: number): HubMenuItem[] {
  return [
    { title: "Dashboard", icon: LayoutDashboardIcon },
    { title: "Content Pipeline", icon: ClipboardListIcon, href: "/content/pipeline", count: newCount },
    { title: "In progress", icon: FilePenLineIcon, href: "/content/in-progress" },
    { title: "Feedback", icon: MessageSquareHeartIcon, href: "/content/feedback" },
    { title: "Analytics", icon: BarChart3Icon },
    { title: "Hub settings", icon: SettingsIcon, href: "/content/settings" },
  ];
}
