"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ACCESS_AREAS } from "@/lib/access";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

type Result = { ok: true } | { ok: false; error: string };

const inputSchema = z.object({ userId: z.uuid(), area: z.enum(ACCESS_AREAS), on: z.boolean() });

// Ticks or unticks one setting for one person. Super Admins only (Row Level
// Security checks again).
export async function setAccess(input: z.input<typeof inputSchema>): Promise<Result> {
  const user = await getCurrentUser();
  if (!user?.isSuperAdmin) return { ok: false, error: "Only Super Admins can change who has access." };
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Please try again." };
  const { userId, area, on } = parsed.data;

  const supabase = await createClient();
  const { error } = on
    ? await supabase
        .from("setting_access")
        .upsert({ user_id: userId, area, added_by: user.id }, { onConflict: "user_id,area", ignoreDuplicates: true })
    : await supabase.from("setting_access").delete().eq("user_id", userId).eq("area", area);
  if (error) {
    console.error("setting access update failed", error);
    return { ok: false, error: "We couldn't save the change. Please try again." };
  }
  // Menus and tabs change everywhere.
  revalidatePath("/", "layout");
  return { ok: true };
}
