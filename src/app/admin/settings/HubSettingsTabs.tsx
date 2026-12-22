"use client";

import { NavLink } from "@/components/shell/NavLink";

// Creative Hub's own settings. Request form and Requester FAQs: the people
// ticked in Settings → Access (owner, Dec 15). Tiers: the whole team sees it.
// Archive: Super Admins and Lead Designers (owner, Nov 24).
const TABS = [
  { href: "/admin/settings/form", label: "Request form", key: "form" },
  { href: "/admin/settings/tiers", label: "Tiers", key: null },
  { href: "/admin/settings/faqs", label: "Requester FAQs", key: "faqs" },
  { href: "/admin/settings/archive", label: "Archive", key: "archive" },
] as const;

export function HubSettingsTabs({ show }: { show: { form: boolean; faqs: boolean; archive: boolean } }) {
  return (
    <nav aria-label="Hub settings" className="flex gap-1 overflow-x-auto border-b">
      {TABS.filter((t) => t.key === null || show[t.key]).map((t) => (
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
