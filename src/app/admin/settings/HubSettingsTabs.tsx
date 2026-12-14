"use client";

import { NavLink } from "@/components/shell/NavLink";

// Creative Hub's own settings: Requester FAQs and Archive (Super Admins and
// Lead Designers, owner Nov 24) and Tiers (the whole team, owner Dec 14).
const TABS = [
  { href: "/admin/settings/faqs", label: "Requester FAQs", managers: true },
  { href: "/admin/settings/tiers", label: "Tiers", managers: false },
  { href: "/admin/settings/archive", label: "Archive", managers: true },
];

export function HubSettingsTabs({ isManager }: { isManager: boolean }) {
  return (
    <nav aria-label="Hub settings" className="flex gap-1 overflow-x-auto border-b">
      {TABS.filter((t) => isManager || !t.managers).map((t) => (
        <NavLink
          key={t.href}
          href={t.href}
          className="-mb-px shrink-0 border-b-2 border-transparent px-3 py-2 text-sm whitespace-nowrap text-muted-foreground transition-colors hover:border-muted-foreground/30 hover:text-foreground"
          activeClassName="border-brand font-medium text-brand hover:border-brand hover:text-brand"
        >
          {t.label}
        </NavLink>
      ))}
    </nav>
  );
}
