import { createClient } from "@/lib/supabase/server";
import { NavLink } from "./NavLink";

// Rush Approvals in the top bar for Marketing Leads (owner, Dec 16), beside
// Home · My Requests · Design Pipeline, with the number waiting in red.
export async function RushNavLink({ className, activeClassName }: { className: string; activeClassName: string }) {
  const supabase = await createClient();
  const { count } = await supabase
    .from("requests")
    .select("id", { count: "exact", head: true })
    .eq("rush_status", "pending");
  return (
    <NavLink
      href="/admin/rush-approvals"
      className={`${className} inline-flex items-center gap-1.5`}
      activeClassName={activeClassName}
    >
      Rush Approvals
      {!!count && (
        <span className="rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] leading-none font-bold text-white tabular-nums">
          {count}
        </span>
      )}
    </NavLink>
  );
}
