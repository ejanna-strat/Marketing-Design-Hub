import { requireMembersManager } from "@/lib/auth";
import { ACCESS_AREAS, type AccessArea } from "@/lib/access";
import { createClient } from "@/lib/supabase/server";
import { AccessTable, type AccessRow } from "./AccessTable";

const ROLE_LABELS: Record<string, string> = {
  super_admin: "Super Admin",
  admin: "Admin",
  marketing_lead: "Marketing Lead",
  lead_designer: "Lead Designer",
  designer: "Designer",
};

// Settings → Access (owner, Dec 15): who can edit which settings, one tick
// box per person. Members managers see it; only Super Admins tick. The
// request workflow and Archive stay with the roles.
export default async function AccessPage() {
  const user = await requireMembersManager();
  const supabase = await createClient();

  const [{ data: members, error }, { data: profiles }, { data: access, error: accessError }] = await Promise.all([
    supabase.from("team_members").select("email, full_name, roles").order("full_name"),
    supabase.from("profiles").select("id, email, full_name"),
    supabase.from("setting_access").select("user_id, area"),
  ]);
  if (error) throw new Error(error.message);
  if (accessError) throw new Error(accessError.message);

  const accounts = new Map((profiles ?? []).map((p) => [p.email.toLowerCase(), p]));
  const ticked = new Map<string, Set<string>>();
  for (const a of access ?? []) {
    if (!ticked.has(a.user_id)) ticked.set(a.user_id, new Set());
    ticked.get(a.user_id)!.add(a.area);
  }

  const rows: AccessRow[] = (members ?? [])
    .filter((m) => m.roles.some((r) => r in ROLE_LABELS))
    .map((m) => {
      const account = accounts.get(m.email.toLowerCase());
      const mine = account ? ticked.get(account.id) : undefined;
      return {
        id: account?.id ?? null,
        name: account?.full_name || m.full_name || m.email,
        email: m.email,
        roles: m.roles.filter((r) => r in ROLE_LABELS).map((r) => ROLE_LABELS[r]!),
        isSuperAdmin: m.roles.includes("super_admin"),
        areas: ACCESS_AREAS.filter((a) => mine?.has(a)) as AccessArea[],
      };
    })
    .sort((x, y) => x.name.localeCompare(y.name));

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <p className="text-sm font-medium text-muted-foreground">Settings</p>
        <h1 className="text-2xl font-bold">Access</h1>
        <p className="max-w-2xl text-muted-foreground">
          Who can edit which settings. Super Admins always can, so their boxes stay ticked.{" "}
          {user.isSuperAdmin
            ? "Tick or untick a box and it applies the next time that person opens or refreshes a page."
            : "Only Super Admins can change these."}
        </p>
        <p className="max-w-2xl text-sm text-muted-foreground">
          The request workflow (accepting, assigning, changing status) and Archive follow the tags in Members, not these
          boxes.
        </p>
      </div>
      <AccessTable rows={rows} canEdit={user.isSuperAdmin} myId={user.id} />
    </div>
  );
}
