"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { type FieldValue, isEmptyValue, type PlannerField } from "@/lib/planner";
import { createClient } from "@/lib/supabase/server";

// Social Media Planner (owner, Dec 16): the Marketing team adds, edits, moves
// and deletes posts. Row Level Security limits all of it to the team.

type Result = { ok: true; id?: string } | { ok: false; error: string };

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{2}:\d{2}(:\d{2})?$/;
const URL_RE = /^https?:\/\/\S+$/i;

const postInput = z.object({
  id: z.uuid().optional(),
  title: z.string(),
  status: z.enum(["idea", "planned", "published"]),
  publish_date: z.string().nullable(),
  publish_time: z.string().nullable(),
  fields: z.record(z.string(), z.union([z.string(), z.array(z.string())])),
});
export type PostInput = z.infer<typeof postInput>;

async function activeFields(supabase: Awaited<ReturnType<typeof createClient>>): Promise<PlannerField[]> {
  const { data, error } = await supabase
    .from("social_fields")
    .select("key, label, help_text, field_type, options, required")
    .eq("active", true);
  if (error) throw new Error(error.message);
  return (data ?? []).map((f) => ({
    ...f,
    field_type: f.field_type as PlannerField["field_type"],
    options: Array.isArray(f.options) ? f.options.map(String) : [],
  }));
}

// Cleans one field's value; returns an error message or the value to save.
function cleanValue(field: PlannerField, raw: FieldValue | undefined): { error: string } | { value?: FieldValue } {
  if (raw === undefined) return {};
  if (field.field_type === "multi_select") {
    const list = (Array.isArray(raw) ? raw : [raw]).map((v) => v.trim()).filter(Boolean);
    const unknown = list.find((v) => !field.options.includes(v));
    if (unknown) return { error: `"${unknown}" isn't an option for ${field.label}.` };
    return { value: [...new Set(list)] };
  }
  const text = (Array.isArray(raw) ? raw.join(", ") : raw).trim();
  if (!text) return { value: "" };
  const max = field.field_type === "long_text" ? 5000 : 500;
  if (text.length > max) return { error: `${field.label} is too long (up to ${max.toLocaleString()} characters).` };
  if (field.field_type === "url" && !URL_RE.test(text))
    return { error: `${field.label} must be a link starting with http:// or https://.` };
  if (field.field_type === "select" && !field.options.includes(text))
    return { error: `Please pick one of the options for ${field.label}.` };
  return { value: text };
}

export async function savePost(input: PostInput): Promise<Result> {
  await requireStaff();
  const parsed = postInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Something in the form isn't valid. Please check it." };
  const p = parsed.data;
  const title = p.title.trim();
  if (!title) return { ok: false, error: "Please give the post a title." };
  if (title.length > 200) return { ok: false, error: "Please keep the title under 200 characters." };

  const isIdea = p.status === "idea";
  if (!isIdea && !(p.publish_date && DATE.test(p.publish_date)))
    return { ok: false, error: "Please choose the date to publish." };
  if (p.publish_time && !TIME.test(p.publish_time)) return { ok: false, error: "Please enter a valid release time." };

  const supabase = await createClient();
  const fields = await activeFields(supabase);

  // Keep values of fields that were removed from the form; replace the rest.
  let existing: Record<string, FieldValue> = {};
  if (p.id) {
    const { data } = await supabase.from("social_posts").select("fields").eq("id", p.id).maybeSingle();
    if (!data) return { ok: false, error: "This post no longer exists. Please refresh the page." };
    existing = (data.fields ?? {}) as Record<string, FieldValue>;
  }
  const values: Record<string, FieldValue> = { ...existing };
  for (const field of fields) {
    const result = cleanValue(field, p.fields[field.key]);
    if ("error" in result) return { ok: false, error: result.error };
    if (result.value === undefined || isEmptyValue(result.value)) delete values[field.key];
    else values[field.key] = result.value;
    // Required fields apply once the post is on the calendar; ideas can be rough.
    if (!isIdea && field.required && isEmptyValue(values[field.key]))
      return { ok: false, error: `Please fill in ${field.label}.` };
  }

  const row = {
    title,
    status: p.status,
    publish_date: isIdea ? null : p.publish_date,
    publish_time: p.publish_time || null,
    fields: values,
  };
  const { data, error } = p.id
    ? await supabase.from("social_posts").update(row).eq("id", p.id).select("id").single()
    : await supabase
        .from("social_posts")
        .insert({ ...row, position: Date.now() })
        .select("id")
        .single();
  if (error) {
    console.error("savePost failed", error);
    return { ok: false, error: "We couldn't save the post. Please try again." };
  }
  revalidatePath("/planner");
  return { ok: true, id: data.id };
}

// Drag and drop: onto a day (date) or back to the ideas list (null).
export async function movePost(id: string, date: string | null): Promise<Result> {
  await requireStaff();
  if (!z.uuid().safeParse(id).success || (date !== null && !DATE.test(date)))
    return { ok: false, error: "We couldn't move the post." };
  const supabase = await createClient();
  const { data: post } = await supabase.from("social_posts").select("status").eq("id", id).maybeSingle();
  if (!post) return { ok: false, error: "This post no longer exists. Please refresh the page." };
  const update =
    date === null
      ? { status: "idea" as const, publish_date: null, position: Date.now() }
      : { status: post.status === "idea" ? ("planned" as const) : post.status, publish_date: date };
  const { error } = await supabase.from("social_posts").update(update).eq("id", id);
  if (error) {
    console.error("movePost failed", error);
    return { ok: false, error: "We couldn't move the post. Please try again." };
  }
  revalidatePath("/planner");
  return { ok: true };
}

export async function deletePost(id: string): Promise<Result> {
  await requireStaff();
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Post not found." };
  const supabase = await createClient();
  const { error } = await supabase.from("social_posts").delete().eq("id", id);
  if (error) {
    console.error("deletePost failed", error);
    return { ok: false, error: "We couldn't delete the post. Please try again." };
  }
  revalidatePath("/planner");
  return { ok: true };
}
