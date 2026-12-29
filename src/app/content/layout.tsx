import { redirect } from "next/navigation";
import { HubHeader, type HubLink } from "@/components/shell/HubHeader";
import { HubMenu } from "@/components/shell/HubMenu";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { contentMenu } from "./menu";

// Content Hub (owner, Dec 28): laid out like Creative Hub. Top tabs Home ·
// Library · My Requests · Content Pipeline (Marketing only, violet); the
// Marketing pages have the left menu ((team) layout). Under construction:
// Marketing team only for now; everyone else sees the hub card's tag.
export default async function ContentLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  if (!user.isStaff) redirect("/hubs");
  const supabase = await createClient();
  const { count } = await supabase
    .from("content_requests")
    .select("id", { count: "exact", head: true })
    .eq("status", "new_request");
  const links: HubLink[] = [
    { href: "/content", label: "Home", exact: true },
    { href: "/content/library", label: "Library" },
    { href: "/content/my-requests", label: "My Requests" },
    ...(user.isStaff
      ? [
          {
            href: "/content/pipeline",
            label: "Content Pipeline",
            team: true,
            // The other Marketing pages highlight it too.
            also: [
              "/content/dashboard",
              "/content/analytics",
              "/content/in-progress",
              "/content/completed",
              "/content/deals",
              "/content/abm",
              "/content/archive",
              "/content/inactive",
              "/content/feedback",
              "/content/settings",
            ],
          },
        ]
      : []),
  ];
  return (
    <div className="min-h-screen bg-background">
      <HubHeader
        user={user}
        hub={{ name: "Content Hub", href: "/content" }}
        links={links}
        menu={user.isStaff ? <HubMenu items={contentMenu({ new_request: count ?? 0 })} /> : undefined}
        tag={
          <span
            className="hidden shrink-0 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap text-amber-800 xl:inline dark:bg-amber-900/50 dark:text-amber-200"
            title="Marketing only for now"
          >
            Under construction
          </span>
        }
      />
      {children}
    </div>
  );
}
