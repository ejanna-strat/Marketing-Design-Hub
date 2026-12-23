import { redirect } from "next/navigation";
import { NavLink } from "@/components/shell/NavLink";
import { SuiteHeader } from "@/components/shell/SuiteHeader";
import { requireUser } from "@/lib/auth";

const tab =
  "rounded-lg px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground";
const active = "bg-brand-soft font-medium text-brand hover:bg-brand-soft hover:text-brand";

// Social Media Planner (owner, Dec 16): part of the Marketing Support Hub, for
// the Marketing team only (anyone on Settings → Members with a team tag).
// Calendar, Events & special days, Reports and Settings (the whole team edits
// the settings).
export default async function PlannerLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  if (!user.isStaff) redirect("/hubs");
  return (
    <div className="min-h-screen bg-background">
      <SuiteHeader user={user} />
      <main className="mx-auto w-full space-y-5 px-4 pb-6 sm:px-6 2xl:px-10">
        {/* Stays in view while scrolling (owner, Dec 16), under the top bar. */}
        <nav
          className="sticky top-[calc(3.5rem+var(--strip-h))] z-30 -mx-4 flex flex-wrap items-center gap-1 border-b bg-background/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 2xl:-mx-10 2xl:px-10"
          aria-label="Marketing Planner"
        >
          <span className="mr-3 font-brand text-lg font-bold text-brand">Marketing Planner</span>
          <NavLink href="/planner" exact className={tab} activeClassName={active}>
            Calendar
          </NavLink>
          {/* Events and special days list (owner, Dec 23). */}
          <NavLink href="/planner/dates" className={tab} activeClassName={active}>
            Events &amp; special days
          </NavLink>
          <NavLink href="/planner/reports" className={tab} activeClassName={active}>
            Reports
          </NavLink>
          <NavLink href="/planner/settings" className={tab} activeClassName={active}>
            Settings
          </NavLink>
        </nav>
        {children}
      </main>
    </div>
  );
}
