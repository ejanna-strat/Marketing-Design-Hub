import { redirect } from "next/navigation";
import { HubHeader, type HubLink } from "@/components/shell/HubHeader";
import { requireUser } from "@/lib/auth";

// Content Hub (owner, Dec 28): the library of marketing content and content
// requests. Under construction: Marketing team only for now; everyone else
// sees the hub card with an "Under construction" tag. One-row hub top bar.
export default async function ContentLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  if (!user.isStaff) redirect("/hubs");
  const links: HubLink[] = [
    { href: "/content", label: "Home", exact: true },
    { href: "/content/library", label: "Library" },
    ...(user.isStaff ? [{ href: "/content/in-progress", label: "In progress" }] : []),
    { href: "/content/my-requests", label: "My requests" },
    ...(user.isStaff ? [{ href: "/content/requests", label: "All requests", except: ["/content/requests/new"] }] : []),
    { href: "/content/requests/new", label: "New request" },
    ...(user.isStaff ? [{ href: "/content/settings", label: "Hub settings" }] : []),
  ];
  return (
    <div className="min-h-screen bg-background">
      <HubHeader
        user={user}
        hub={{ name: "Content Hub", href: "/content" }}
        links={links}
        tag={
          <span
            className="hidden shrink-0 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap text-amber-800 lg:inline dark:bg-amber-900/50 dark:text-amber-200"
            title="Marketing only for now"
          >
            Under construction
          </span>
        }
      />
      <main className="mx-auto w-full max-w-7xl space-y-5 px-4 pt-5 pb-10 sm:px-6">{children}</main>
    </div>
  );
}
