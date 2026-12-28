import { redirect } from "next/navigation";
import { NavLink } from "@/components/shell/NavLink";
import { SuiteHeader } from "@/components/shell/SuiteHeader";
import { requireUser } from "@/lib/auth";

const tab =
  "rounded-lg px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground";
const active = "bg-brand-soft font-medium text-brand hover:bg-brand-soft hover:text-brand";

// Content Hub (owner, Dec 28): the library of marketing content and content
// requests. Under construction: Marketing team only for now; everyone else
// sees the hub card with an "Under construction" tag.
export default async function ContentLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  if (!user.isStaff) redirect("/hubs");
  return (
    <div className="min-h-screen bg-background">
      <SuiteHeader user={user} />
      <main className="mx-auto w-full max-w-7xl space-y-5 px-4 pb-10 sm:px-6">
        <nav
          className="sticky top-[calc(3.5rem+var(--strip-h))] z-30 -mx-4 flex flex-wrap items-center gap-1 border-b bg-background/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6"
          aria-label="Content Hub"
        >
          <span className="mr-3 font-brand text-lg font-bold text-brand">Content Hub</span>
          <NavLink href="/content" exact className={tab} activeClassName={active}>
            Home
          </NavLink>
          <NavLink href="/content/library" className={tab} activeClassName={active}>
            Library
          </NavLink>
          {user.isStaff && (
            <NavLink href="/content/in-progress" className={tab} activeClassName={active}>
              In progress
            </NavLink>
          )}
          <NavLink href="/content/my-requests" className={tab} activeClassName={active}>
            My requests
          </NavLink>
          {user.isStaff && (
            <NavLink
              href="/content/requests"
              className={tab}
              activeClassName={active}
              except={["/content/requests/new"]}
            >
              All requests
            </NavLink>
          )}
          <NavLink href="/content/requests/new" className={tab} activeClassName={active}>
            New request
          </NavLink>
          {user.isStaff && (
            <NavLink href="/content/settings" className={tab} activeClassName={active}>
              Hub settings
            </NavLink>
          )}
          <span className="ml-auto rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-900/50 dark:text-amber-200">
            Under construction · Marketing only
          </span>
        </nav>
        {children}
      </main>
    </div>
  );
}
