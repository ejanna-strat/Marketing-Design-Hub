import Link from "next/link";
import { LibraryTable, type LibraryFilters } from "@/app/content/LibraryTable";
import { requireStaff } from "@/lib/auth";
import { forViewer, loadItems, loadLists } from "@/lib/content-data";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { LibraryGlance } from "./LibraryGlance";

const FILTER_KEYS = ["service", "asset", "industry", "campaign", "year"] as const;

// Content Hub library: completed content (owner, Dec 28), in two tabs (owner,
// Dec 29): All content (the table) and At a glance (what's available, every
// number opens All content filtered to it).
export default async function ContentLibraryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireStaff();
  const params = await searchParams;
  const glance = params.tab === "glance";
  const supabase = await createClient();
  const [all, lists] = await Promise.all([loadItems(supabase, "completed"), loadLists(supabase)]);
  const items = all.map((i) => forViewer(i, user.isStaff));
  const initial: Partial<LibraryFilters> = {};
  for (const k of FILTER_KEYS) {
    const v = params[k];
    if (typeof v === "string" && v) initial[k] = [v];
  }
  const tabs = (
    <div className="flex flex-wrap gap-1 border-b">
      {[
        { key: "all", label: "All content", href: "/content/library" },
        { key: "glance", label: "At a glance", href: "/content/library?tab=glance" },
      ].map((t) => (
        <Link
          key={t.key}
          href={t.href}
          className={cn(
            "-mb-px border-b-2 px-3 py-2 text-sm whitespace-nowrap",
            (t.key === "glance") === glance
              ? "border-brand font-medium text-brand"
              : "border-transparent text-muted-foreground hover:text-foreground",
          )}
        >
          {t.label}
        </Link>
      ))}
    </div>
  );
  if (glance)
    return (
      <div className="space-y-4">
        <div>
          <h1 className="text-xl font-semibold">Library</h1>
          <p className="text-sm text-muted-foreground">
            What content is available, at a glance. Click any number to see that content.
          </p>
        </div>
        {tabs}
        <LibraryGlance items={items} />
      </div>
    );
  return (
    <LibraryTable
      // A new filter link starts a fresh table.
      key={JSON.stringify(initial)}
      items={items}
      lists={lists}
      stage="completed"
      canEdit={user.isStaff}
      initial={initial}
      tabs={tabs}
    />
  );
}
