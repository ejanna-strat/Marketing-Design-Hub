import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { AccessArea } from "@/lib/access";
import { createClient } from "@/lib/supabase/server";
import { isTheme, type Theme } from "@/lib/theme/shared";
import type { Enums } from "@/lib/supabase/database.types";

export type CurrentUser = {
  id: string;
  email: string;
  fullName: string;
  teamId: string | null;
  theme: Theme;
  roles: Enums<"app_role">[];
  // Super Admin (owner, Oct 22): everything Admin could do before, plus
  // giving the Super Admin tag. Counts as Admin too.
  isSuperAdmin: boolean;
  // Super Admin or Admin.
  isAdmin: boolean;
  isLeadDesigner: boolean;
  // Marketing Lead (owner, Dec 14): approves or declines RUSH requests; sees
  // what Admins see but, without a Designer tag, doesn't change statuses.
  isMarketingLead: boolean;
  // Designer or Lead Designer: can be assigned requests.
  isDesigner: boolean;
  // Content Hub (owner, Dec 28): the writer (with a Marketing tag), and Sales,
  // who see and add Account-Based Marketing records.
  isContentWriter: boolean;
  isSales: boolean;
  // Reviewers: Super Admin or Lead Designer. Accept & assign, Return and
  // remove designers (Admins no longer, owner Oct 22).
  isManager: boolean;
  // Super Admin, Admin or Lead Designer: Settings → Members.
  canManageMembers: boolean;
  // Settings → Access (owner, Dec 15): Super Admins always; others when a
  // Super Admin ticked them (and they're still on the team).
  canPostAnnouncements: boolean;
  canEditForm: boolean;
  canEditTiers: boolean;
  canEditFaqs: boolean;
  // Marketing Support Hub Settings (/settings): Members or Announcements.
  canOpenSettings: boolean;
  // Admin, Lead Designer or Designer: can open the pipeline.
  isStaff: boolean;
  // The designers row linked to this person, if they are a designer.
  designerId: string | null;
};

// The signed-in person with their profile and roles. Cached per request.
// The session is checked locally (getClaims), then one query loads the
// profile, roles and designer link together.
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const claims = auth?.claims;
  if (!claims?.sub) return null;
  const userId = claims.sub;

  const { data: profile } = await supabase
    .from("profiles")
    .select(
      "full_name, email, team_id, theme, user_roles(role), designers(id), access:setting_access!setting_access_user_id_fkey(area)",
    )
    .eq("id", userId)
    .maybeSingle();

  const roles = (profile?.user_roles ?? []).map((r) => r.role);
  const designer = Array.isArray(profile?.designers) ? profile.designers[0] : profile?.designers;
  const isSuperAdmin = roles.includes("super_admin");
  const isAdmin = isSuperAdmin || roles.includes("admin");
  const isLeadDesigner = roles.includes("lead_designer");
  const isDesigner = isLeadDesigner || roles.includes("designer");
  const isMarketingLead = roles.includes("marketing_lead");
  const isStaff = isAdmin || isDesigner || isMarketingLead;
  const areas = new Set((profile?.access ?? []).map((a) => a.area));
  // Ticked people must still be on the team (has_setting_access() in the database).
  const can = (area: AccessArea) => isSuperAdmin || (isStaff && areas.has(area));
  return {
    id: userId,
    email: profile?.email ?? (typeof claims.email === "string" ? claims.email : ""),
    fullName: profile?.full_name ?? "",
    teamId: profile?.team_id ?? null,
    theme: isTheme(profile?.theme) ? profile.theme : "light",
    roles,
    isSuperAdmin,
    isAdmin,
    isLeadDesigner,
    isMarketingLead,
    isDesigner,
    isContentWriter: roles.includes("content_writer"),
    isSales: roles.includes("sales"),
    isManager: isSuperAdmin || isLeadDesigner,
    canManageMembers: isAdmin || isLeadDesigner,
    canPostAnnouncements: can("announcements"),
    canEditForm: can("request_form"),
    canEditTiers: can("tiers"),
    canEditFaqs: can("faqs"),
    // Everyone on the Marketing team sees Settings → Usage (owner, Nov 24).
    canOpenSettings: isStaff,
    isStaff,
    designerId: designer?.id ?? null,
  };
});

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

// Marketing team only. Everyone else goes back to the home page.
export async function requireStaff(): Promise<CurrentUser> {
  const user = await requireUser();
  if (!user.isStaff) redirect("/");
  return user;
}

// Settings → Members: Super Admins, Admins and Lead Designers. Designers go
// back to the pipeline.
export async function requireMembersManager(): Promise<CurrentUser> {
  const user = await requireStaff();
  if (!user.canManageMembers) redirect(user.canOpenSettings ? "/settings" : "/admin/pipeline");
  return user;
}
