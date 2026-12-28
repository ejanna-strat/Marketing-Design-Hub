import { redirect } from "next/navigation";
import { HubHeader } from "@/components/shell/HubHeader";
import { requireUser } from "@/lib/auth";

// Social Media Planner (owner, Dec 16): part of the Marketing Support Hub, for
// the Marketing team only (anyone on Settings → Members with a team tag).
// Calendar, Key dates, Reports and Settings (the whole team edits the
// settings), in the one-row hub top bar (owner, Dec 28).
export default async function PlannerLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  if (!user.isStaff) redirect("/hubs");
  return (
    <div className="min-h-screen bg-background">
      <HubHeader
        user={user}
        hub={{ name: "Marketing Planner", href: "/planner" }}
        links={[
          { href: "/planner", label: "Calendar", exact: true },
          { href: "/planner/dates", label: "Key dates" },
          { href: "/planner/reports", label: "Reports" },
          { href: "/planner/settings", label: "Settings" },
        ]}
      />
      <main className="mx-auto w-full space-y-5 px-4 pt-5 pb-6 sm:px-6 2xl:px-10">{children}</main>
    </div>
  );
}
