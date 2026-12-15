import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/auth";

export default async function HubSettingsHome() {
  const user = await requireStaff();
  redirect(user.canEditForm ? "/admin/settings/form" : "/admin/settings/tiers");
}
