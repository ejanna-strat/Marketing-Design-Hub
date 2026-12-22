"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

type Result = { ok: true } | { ok: false; error: string };

// Super Admins and the people ticked in Settings → Access (can_edit_tiers()
// in the database, which checks again through Row Level Security).
const NOT_ALLOWED = "You don't have access to edit the tiers. A Super Admin can give it in Settings → Access.";

const tierSchema = z
  .object({
    id: z.number().int().min(1).max(5),
    name: z.string().trim().min(1, "Please name every tier.").max(80, "Please keep tier names under 80 characters."),
    deliverables: z.string().trim().max(500, "Please keep the deliverables under 500 characters."),
    first_draft_days: z.number().int().min(1, "Days must be at least 1.").max(60),
    final_days: z.number().int().min(1, "Days must be at least 1.").max(60),
    revision_rounds: z.number().int().min(0).max(3),
    wip_points: z.number().int().min(1).max(10),
  })
  .refine((t) => t.first_draft_days <= t.final_days, {
    message: "The first draft can't take longer than the final delivery.",
  });

export type TierInput = z.input<typeof tierSchema>;

const mappingSchema = z.object({
  request_type_id: z.uuid(),
  option: z.string().max(300),
  tier: z.number().int().min(1).max(5),
});

export type MappingInput = z.input<typeof mappingSchema>;

async function editor() {
  const user = await getCurrentUser();
  return user?.canEditTiers ? user : null;
}

function refresh() {
  revalidatePath("/admin/settings/tiers");
  revalidatePath("/requests/new");
}

export async function saveTiers(input: TierInput[]): Promise<Result> {
  const user = await editor();
  if (!user) return { ok: false, error: NOT_ALLOWED };
  const parsed = z.array(tierSchema).min(1).max(5).safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Please check the tiers." };

  const supabase = await createClient();
  for (const { id, ...tier } of parsed.data) {
    const { error } = await supabase
      .from("tiers")
      .update({ ...tier, updated_at: new Date().toISOString(), updated_by: user.id })
      .eq("id", id);
    if (error) {
      console.error("tier update failed", error);
      return { ok: false, error: "We couldn't save the tiers. Please try again." };
    }
  }
  refresh();
  return { ok: true };
}

export async function saveTierMapping(input: MappingInput[]): Promise<Result> {
  const user = await editor();
  if (!user) return { ok: false, error: NOT_ALLOWED };
  const parsed = z.array(mappingSchema).max(500).safeParse(input);
  if (!parsed.success) return { ok: false, error: "Please check the tier mapping." };
  if (parsed.data.length === 0) return { ok: true };

  const supabase = await createClient();
  const now = new Date().toISOString();
  const { error } = await supabase
    .from("tier_mapping")
    .upsert(parsed.data.map((m) => ({ ...m, updated_at: now, updated_by: user.id })));
  if (error) {
    console.error("tier mapping update failed", error);
    return { ok: false, error: "We couldn't save the tier mapping. Please try again." };
  }
  refresh();
  return { ok: true };
}
