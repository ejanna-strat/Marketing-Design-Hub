import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { theme } from "@/config/theme";
import type { CurrentUser } from "@/lib/auth";
import { roleLabel } from "./AppHeader";
import { IdleSignOut } from "./IdleSignOut";
import { MenuButtonPlaceholder, MobileMenu } from "./MobileMenu";
import { NavLink } from "./NavLink";
import { TeamLegend } from "./TeamLegend";
import { teamActiveClass, teamDot, teamLinkClass } from "./team-tab";
import { UserMenu } from "./UserMenu";

const linkClass =
  "rounded-lg px-3 py-1.5 text-sm whitespace-nowrap text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50";
const activeClass = "bg-brand-soft font-medium text-brand hover:bg-brand-soft hover:text-brand";
const phoneLink =
  "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-muted-foreground hover:bg-muted hover:text-foreground";
const phoneActive = "bg-brand-soft font-medium text-brand hover:bg-brand-soft hover:text-brand";

// team: Marketing-only page, shown in violet with the "Marketing only" legend.
export type HubLink = {
  href: string;
  label: string;
  exact?: boolean;
  except?: string[];
  also?: string[];
  team?: boolean;
};

// One-row top bar for a hub (owner, Dec 28: like Creative Hub's, to save
// space): Marketing Support Hub › hub name, the hub's pages, an optional tag,
// and the profile menu. Phones get the pages in the ☰ menu. Use it for every
// new hub.
export function HubHeader({
  user,
  hub,
  links,
  tag,
  menu,
}: {
  user: CurrentUser;
  hub: { name: string; href: string };
  links: HubLink[];
  tag?: React.ReactNode;
  // The hub's Marketing team menu, also shown in the ☰ menu on phones.
  menu?: React.ReactNode;
}) {
  return (
    <header className="sticky top-[var(--strip-h)] z-40 border-b bg-background/95 backdrop-blur">
      <div className="flex h-14 items-center gap-4 px-4 sm:px-6">
        <Suspense fallback={<MenuButtonPlaceholder />}>
          <MobileMenu>
            {links.map((l) => (
              <NavLink
                key={l.href}
                href={l.href}
                exact={l.exact}
                except={l.except}
                className={phoneLink}
                activeClassName={phoneActive}
              >
                {l.label}
              </NavLink>
            ))}
            {menu && (
              <>
                <p className="px-3 pt-4 pb-1 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                  Marketing team
                </p>
                {menu}
              </>
            )}
          </MobileMenu>
        </Suspense>
        <div className="flex shrink-0 items-center gap-2">
          <Link href="/hubs" aria-label={`${theme.suiteName}: choose a hub`} className="flex items-center gap-2">
            <Image src="/brand/logo.png" alt="" width={30} height={30} priority />
            <span className="hidden text-sm font-medium text-muted-foreground hover:text-foreground xl:inline">
              {theme.suiteName}
            </span>
          </Link>
          <span aria-hidden className="hidden text-muted-foreground xl:inline">
            ›
          </span>
          <Link href={hub.href} className="hidden font-brand font-bold whitespace-nowrap text-brand sm:inline">
            {hub.name}
          </Link>
        </div>
        <nav className="hidden min-w-0 flex-1 items-center gap-1 overflow-x-auto md:flex" aria-label={hub.name}>
          {links.map((l) => (
            <NavLink
              key={l.href}
              href={l.href}
              exact={l.exact}
              except={l.except}
              also={l.also}
              className={l.team ? teamLinkClass : linkClass}
              activeClassName={l.team ? teamActiveClass : activeClass}
            >
              {l.team && <span className={teamDot} aria-hidden />}
              {l.label}
            </NavLink>
          ))}
        </nav>
        <span className="flex-1 md:hidden" />
        {links.some((l) => l.team) && <TeamLegend />}
        {tag}
        <UserMenu
          name={user.fullName}
          email={user.email}
          roleLabel={roleLabel(user)}
          theme={user.theme}
          showSettings={user.canOpenSettings}
        />
      </div>
      <IdleSignOut team={user.isStaff} />
    </header>
  );
}
