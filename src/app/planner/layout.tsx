import { redirect } from "next/navigation";
import { SuiteHeader } from "@/components/shell/SuiteHeader";
import { requireUser } from "@/lib/auth";

// Social Media Planner (owner, Dec 16): part of the Marketing Support Hub, for
// the Marketing team only (anyone on Settings → Members with a team tag).
export default async function PlannerLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  if (!user.isStaff) redirect("/hubs");
  return (
    <div className="min-h-screen bg-background">
      <SuiteHeader user={user} />
      <main className="mx-auto max-w-[1600px] space-y-6 px-4 py-6 sm:px-6">{children}</main>
    </div>
  );
}
