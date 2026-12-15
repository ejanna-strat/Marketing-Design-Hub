import Link from "next/link";
import { redirect } from "next/navigation";
import { ANNOUNCEMENT_COLUMNS, toAnnouncement } from "@/lib/announcements";
import { requireStaff } from "@/lib/auth";
import { todayInManila } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import { AnnouncementsManager } from "./AnnouncementsManager";

export default async function AnnouncementsPage() {
  // Super Admins, and the people ticked in Settings → Access (owner, Dec 15).
  const user = await requireStaff();
  if (!user.canPostAnnouncements) redirect("/settings");
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("announcements")
    .select(ANNOUNCEMENT_COLUMNS)
    .order("starts_on", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <p className="text-sm font-medium text-muted-foreground">Settings</p>
        <h1 className="text-2xl font-bold">Announcements</h1>
        <p className="max-w-2xl text-muted-foreground">
          Important news on the main page, where everyone picks a space. Up to 3 take turns in the top banner; the
          megaphone at the top right lists every live announcement. People can close the banner; it comes back the next
          time they sign in.
        </p>
      </div>
      <AnnouncementsManager announcements={(data ?? []).map(toAnnouncement)} today={todayInManila()} />
      {user.isSuperAdmin && (
        <p className="text-sm text-muted-foreground">
          Choose who else can post in{" "}
          <Link href="/settings/access" className="font-medium text-brand underline-offset-4 hover:underline">
            Settings → Access
          </Link>
          .
        </p>
      )}
    </div>
  );
}
