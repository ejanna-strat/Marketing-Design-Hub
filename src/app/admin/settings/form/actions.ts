"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { FIXED_KEYS, type FixedKey } from "@/lib/requests/fixed-fields";
import { createClient } from "@/lib/supabase/server";

type Result = { ok: true } | { ok: false; error: string };

// Super Admins and the people ticked in Settings → Access (owner, Dec 15).
// The database checks again (has_setting_access('request_form') in Row Level
// Security) and enforces the safety rules (form_questions_guard()).
const NOT_ALLOWED = "You don't have access to edit the request form. A Super Admin can give it in Settings → Access.";

const FIELD_TYPES = [
  "short_text",
  "long_text",
  "url",
  "email",
  "number",
  "date",
  "single_select",
  "multi_select",
] as const;
const SECTIONS = ["overview", "audience", "common", "timeline"] as const;

const questionSchema = z
  .object({
    id: z.uuid().optional(),
    // One of the two: a type's own question, or a general section.
    requestTypeId: z.uuid().nullable(),
    section: z.enum(SECTIONS).nullable(),
    label: z
      .string()
      .trim()
      .min(1, "Please enter the question.")
      .max(300, "Please keep the question under 300 characters."),
    helpText: z.string().trim().max(1000, "Please keep the help text under 1,000 characters."),
    fieldType: z.enum(FIELD_TYPES),
    options: z.array(z.string().trim().max(300, "Please keep each option under 300 characters.")).max(50),
    allowOther: z.boolean(),
    required: z.boolean(),
    allowNa: z.boolean(),
    isOutputNeeded: z.boolean(),
    minValue: z.number().finite().nullable(),
    maxValue: z.number().finite().nullable(),
  })
  .superRefine((q, ctx) => {
    if ((q.requestTypeId === null) === (q.section === null)) {
      ctx.addIssue({ code: "custom", message: "Please reload the page and try again." });
    }
    if (q.fieldType === "single_select" || q.fieldType === "multi_select") {
      const options = q.options.filter(Boolean);
      if (options.length === 0) ctx.addIssue({ code: "custom", message: "Please add at least one option." });
      if (new Set(options.map((o) => o.toLowerCase())).size !== options.length) {
        ctx.addIssue({ code: "custom", message: "Each option can only be listed once." });
      }
    }
    if (q.minValue !== null && q.maxValue !== null && q.minValue > q.maxValue) {
      ctx.addIssue({ code: "custom", message: "The lowest number can't be more than the highest." });
    }
  });

export type QuestionInput = z.input<typeof questionSchema>;

async function editor() {
  const user = await getCurrentUser();
  return user?.canEditForm ? user : null;
}

function refresh() {
  revalidatePath("/admin/settings/form");
  revalidatePath("/admin/settings/tiers");
  revalidatePath("/requests/new");
}

// Database errors from the safety rules are written for people; others aren't.
function failed(error: { message: string; code?: string }): Result {
  console.error("request form update failed", error);
  if (error.code === "P0001") return { ok: false, error: error.message };
  if (error.code === "23505") return { ok: false, error: "That name is already used. Please choose another." };
  return { ok: false, error: "We couldn't save the change. Please try again." };
}

// Adds a question at the bottom of its section or type, or saves changes.
export async function saveQuestion(input: QuestionInput): Promise<Result> {
  if (!(await editor())) return { ok: false, error: NOT_ALLOWED };
  const parsed = questionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Please check the question." };
  const q = parsed.data;
  const choice = q.fieldType === "single_select" || q.fieldType === "multi_select";
  const star = q.isOutputNeeded && q.requestTypeId !== null;

  const row = {
    label: q.label,
    help_text: q.helpText || null,
    field_type: q.fieldType,
    options: choice ? q.options.filter(Boolean) : [],
    allow_other: choice && q.allowOther,
    required: star || q.required,
    allow_na: !star && q.allowNa,
    is_output_needed: star,
    min_value: q.fieldType === "number" ? q.minValue : null,
    max_value: q.fieldType === "number" ? q.maxValue : null,
  };

  const supabase = await createClient();
  // One Output Needed question per type: the star moves to this one.
  if (star) {
    let others = supabase
      .from("form_questions")
      .update({ is_output_needed: false })
      .eq("request_type_id", q.requestTypeId!)
      .eq("is_output_needed", true);
    if (q.id) others = others.neq("id", q.id);
    const { error } = await others;
    if (error) return failed(error);
  }

  if (q.id) {
    const { error } = await supabase.from("form_questions").update(row).eq("id", q.id);
    if (error) return failed(error);
  } else {
    let last = supabase.from("form_questions").select("sort_order").order("sort_order", { ascending: false }).limit(1);
    last = q.requestTypeId ? last.eq("request_type_id", q.requestTypeId) : last.eq("section", q.section!);
    const { data, error: lastError } = await last.maybeSingle();
    if (lastError) return failed(lastError);
    const { error } = await supabase.from("form_questions").insert({
      ...row,
      request_type_id: q.requestTypeId,
      section: q.section,
      sort_order: (data?.sort_order ?? 0) + 1,
    });
    if (error) return failed(error);
  }
  refresh();
  return { ok: true };
}

export async function setQuestionActive(id: string, active: boolean): Promise<Result> {
  if (!(await editor())) return { ok: false, error: NOT_ALLOWED };
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Please try again." };
  const supabase = await createClient();
  const { error } = await supabase.from("form_questions").update({ active }).eq("id", id);
  if (error) {
    // Showing a second Output Needed question for the same type.
    if (error.code === "23505") {
      return { ok: false, error: "This type already has an Output Needed question. Remove the star from one first." };
    }
    return failed(error);
  }
  refresh();
  return { ok: true };
}

// Only questions nobody has answered (the database refuses the rest).
export async function deleteQuestion(id: string): Promise<Result> {
  if (!(await editor())) return { ok: false, error: NOT_ALLOWED };
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Please try again." };
  const supabase = await createClient();
  const { error } = await supabase.from("form_questions").delete().eq("id", id);
  if (error) return failed(error);
  refresh();
  return { ok: true };
}

// The questions of one section or type, in their new order.
export async function reorderQuestions(ids: string[]): Promise<Result> {
  if (!(await editor())) return { ok: false, error: NOT_ALLOWED };
  if (!z.array(z.uuid()).max(200).safeParse(ids).success) return { ok: false, error: "Please try again." };
  const supabase = await createClient();
  const { data: rows, error: readError } = await supabase.from("form_questions").select("id, sort_order").in("id", ids);
  if (readError) return failed(readError);
  // Keep the group's own range of numbers (general sections use 101, 201…).
  const start = Math.min(...(rows ?? []).map((r) => r.sort_order));
  for (const [i, id] of ids.entries()) {
    const { error } = await supabase
      .from("form_questions")
      .update({ sort_order: start + i })
      .eq("id", id);
    if (error) return failed(error);
  }
  refresh();
  return { ok: true };
}

const typeNameSchema = z
  .string()
  .trim()
  .min(1, "Please enter the name.")
  .max(100, "Please keep the name under 100 characters.");

// Adds a type of request at the bottom (it starts at Tier 3), or renames one.
export async function saveRequestType(input: { id?: string; name: string }): Promise<Result> {
  if (!(await editor())) return { ok: false, error: NOT_ALLOWED };
  const name = typeNameSchema.safeParse(input.name);
  if (!name.success) return { ok: false, error: name.error.issues[0]?.message ?? "Please check the name." };
  if (input.id && !z.uuid().safeParse(input.id).success) return { ok: false, error: "Please try again." };

  const supabase = await createClient();
  if (input.id) {
    const { error } = await supabase.from("request_types").update({ name: name.data }).eq("id", input.id);
    if (error) return failed(error);
  } else {
    const { data, error: lastError } = await supabase
      .from("request_types")
      .select("sort_order")
      .order("sort_order", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (lastError) return failed(lastError);
    const { error } = await supabase
      .from("request_types")
      .insert({ name: name.data, sort_order: (data?.sort_order ?? 0) + 1 });
    if (error) return failed(error);
  }
  refresh();
  revalidatePath("/", "layout");
  return { ok: true };
}

// Hidden types leave the form; old requests keep theirs.
export async function setRequestTypeActive(id: string, active: boolean): Promise<Result> {
  if (!(await editor())) return { ok: false, error: NOT_ALLOWED };
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Please try again." };
  const supabase = await createClient();
  const { error } = await supabase.from("request_types").update({ active }).eq("id", id);
  if (error) return failed(error);
  refresh();
  return { ok: true };
}

export async function reorderRequestTypes(ids: string[]): Promise<Result> {
  if (!(await editor())) return { ok: false, error: NOT_ALLOWED };
  if (!z.array(z.uuid()).max(100).safeParse(ids).success) return { ok: false, error: "Please try again." };
  const supabase = await createClient();
  for (const [i, id] of ids.entries()) {
    const { error } = await supabase
      .from("request_types")
      .update({ sort_order: i + 1 })
      .eq("id", id);
    if (error) return failed(error);
  }
  refresh();
  revalidatePath("/", "layout");
  return { ok: true };
}

const fixedSchema = z.object({
  key: z.enum(FIXED_KEYS as [FixedKey, ...FixedKey[]]),
  label: z.string().trim().min(1, "Please enter the label.").max(300, "Please keep the label under 300 characters."),
  help: z.string().trim().max(3000, "Please keep the help text under 3,000 characters."),
  options: z.record(
    z.string(),
    z
      .string()
      .trim()
      .min(1, "Please give every option some wording.")
      .max(200, "Please keep each option under 200 characters."),
  ),
});

// A fixed field's wording: label, help text and option wording only.
export async function saveFixedField(input: z.input<typeof fixedSchema>): Promise<Result> {
  const user = await editor();
  if (!user) return { ok: false, error: NOT_ALLOWED };
  const parsed = fixedSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Please check the field." };
  const { key, label, help, options } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase
    .from("form_fixed_fields")
    .update({ label, help_text: help || null, options, updated_at: new Date().toISOString(), updated_by: user.id })
    .eq("key", key);
  if (error) return failed(error);
  refresh();
  revalidatePath("/my-requests", "layout");
  return { ok: true };
}

const teamSchema = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(1, "Please enter the name.").max(100, "Please keep the name under 100 characters."),
  isMarketing: z.boolean(),
});

// Adds a business unit at the bottom, or renames one / changes its Marketing tick.
export async function saveTeam(input: z.input<typeof teamSchema>): Promise<Result> {
  if (!(await editor())) return { ok: false, error: NOT_ALLOWED };
  const parsed = teamSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Please check the name." };
  const { id, name, isMarketing } = parsed.data;
  const supabase = await createClient();
  if (id) {
    const { error } = await supabase.from("teams").update({ name, is_marketing: isMarketing }).eq("id", id);
    if (error) return failed(error);
  } else {
    const { data, error: lastError } = await supabase
      .from("teams")
      .select("sort_order")
      .order("sort_order", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (lastError) return failed(lastError);
    const { error } = await supabase
      .from("teams")
      .insert({ name, is_marketing: isMarketing, sort_order: (data?.sort_order ?? 0) + 1 });
    if (error) return failed(error);
  }
  refresh();
  revalidatePath("/", "layout");
  return { ok: true };
}

// Hidden business units leave the form; old requests keep theirs.
export async function setTeamActive(id: string, active: boolean): Promise<Result> {
  if (!(await editor())) return { ok: false, error: NOT_ALLOWED };
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Please try again." };
  const supabase = await createClient();
  const { error } = await supabase.from("teams").update({ active }).eq("id", id);
  if (error) return failed(error);
  refresh();
  return { ok: true };
}

export async function reorderTeams(ids: string[]): Promise<Result> {
  if (!(await editor())) return { ok: false, error: NOT_ALLOWED };
  if (!z.array(z.uuid()).max(200).safeParse(ids).success) return { ok: false, error: "Please try again." };
  const supabase = await createClient();
  for (const [i, id] of ids.entries()) {
    const { error } = await supabase
      .from("teams")
      .update({ sort_order: i + 1 })
      .eq("id", id);
    if (error) return failed(error);
  }
  refresh();
  revalidatePath("/", "layout");
  return { ok: true };
}
