"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import {
  type FieldValue,
  isEmptyValue,
  OPTION_COLORS,
  PLANNER_FIELD_COLUMNS,
  type PlannerField,
  toPlannerField,
} from "@/lib/planner";
import { createClient } from "@/lib/supabase/server";

// Social Media Planner (owner, Dec 16): the Marketing team adds, edits, moves
// and deletes posts and edits the planner's settings. Row Level Security
// limits all of it to the team.

type Result = { ok: true; id?: string } | { ok: false; error: string };
type Supabase = Awaited<ReturnType<typeof createClient>>;

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{2}:\d{2}(:\d{2})?$/;
const URL_RE = /^https?:\/\/\S+$/i;

const refresh = () => revalidatePath("/planner", "layout");

const postInput = z.object({
  id: z.uuid().optional(),
  title: z.string(),
  status: z.enum(["idea", "placeholder", "planned", "published"]),
  publish_date: z.string().nullable(),
  publish_time: z.string().nullable(),
  content_finalized: z.boolean(),
  published_links: z.array(z.string()),
  fields: z.record(z.string(), z.union([z.string(), z.array(z.string())])),
});
export type PostInput = z.infer<typeof postInput>;

async function activeFields(supabase: Supabase): Promise<PlannerField[]> {
  const { data, error } = await supabase.from("social_fields").select(PLANNER_FIELD_COLUMNS).eq("active", true);
  if (error) throw new Error(error.message);
  return (data ?? []).map(toPlannerField);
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
  const links = p.published_links.map((l) => l.trim()).filter(Boolean);
  if (links.length > 10) return { ok: false, error: "Please add up to 10 post links." };
  const badLink = links.find((l) => !URL_RE.test(l) || l.length > 500);
  if (badLink) return { ok: false, error: "Each post link must start with http:// or https://." };

  const supabase = await createClient();
  const fields = await activeFields(supabase);

  // Keep values of fields that were hidden from the form; replace the rest.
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
    content_finalized: p.content_finalized,
    published_links: p.status === "published" ? links : [],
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
  refresh();
  return { ok: true, id: data.id };
}

// Drag and drop: onto a day (and, in the week's time view, a time), or back
// to the ideas list (date null).
export async function movePost(id: string, date: string | null, time?: string | null): Promise<Result> {
  await requireStaff();
  if (!z.uuid().safeParse(id).success || (date !== null && !DATE.test(date)) || (time && !TIME.test(time)))
    return { ok: false, error: "We couldn't move the post." };
  const supabase = await createClient();
  const { data: post } = await supabase.from("social_posts").select("status").eq("id", id).maybeSingle();
  if (!post) return { ok: false, error: "This post no longer exists. Please refresh the page." };
  const update =
    date === null
      ? { status: "idea" as const, publish_date: null, position: Date.now() }
      : {
          status: post.status === "idea" ? ("planned" as const) : post.status,
          publish_date: date,
          ...(time !== undefined ? { publish_time: time } : {}),
        };
  const { error } = await supabase.from("social_posts").update(update).eq("id", id);
  if (error) {
    console.error("movePost failed", error);
    return { ok: false, error: "We couldn't move the post. Please try again." };
  }
  refresh();
  return { ok: true };
}

// The tick on the calendar (owner, Dec 16): published or back to planned.
export async function setPublished(id: string, published: boolean): Promise<Result> {
  await requireStaff();
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Post not found." };
  const supabase = await createClient();
  const { data: post } = await supabase.from("social_posts").select("status").eq("id", id).maybeSingle();
  if (!post || post.status === "idea") return { ok: false, error: "Only posts on the calendar can be published." };
  const { error } = await supabase
    .from("social_posts")
    .update({ status: published ? "published" : "planned" })
    .eq("id", id);
  if (error) return { ok: false, error: "We couldn't save that. Please try again." };
  refresh();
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
  refresh();
  return { ok: true };
}

// Link a design request filed earlier, by its Request ID (one per post).
export async function linkRequest(postId: string, code: string): Promise<Result> {
  await requireStaff();
  if (!z.uuid().safeParse(postId).success) return { ok: false, error: "Post not found." };
  const clean = code.trim().toUpperCase();
  if (!/^MDR-\d{2}-\d{4}$/.test(clean)) return { ok: false, error: "Please enter a Request ID like MDR-26-0001." };
  const supabase = await createClient();
  const { data: request } = await supabase.from("requests").select("id").eq("request_code", clean).maybeSingle();
  if (!request) return { ok: false, error: `${clean} wasn't found.` };
  const { error } = await supabase.from("social_posts").update({ design_request_id: request.id }).eq("id", postId);
  if (error) {
    if (error.code === "23505") return { ok: false, error: `${clean} is already linked to another post.` };
    return { ok: false, error: "We couldn't link the request. Please try again." };
  }
  refresh();
  return { ok: true };
}

export async function unlinkRequest(postId: string): Promise<Result> {
  await requireStaff();
  if (!z.uuid().safeParse(postId).success) return { ok: false, error: "Post not found." };
  const supabase = await createClient();
  const { error } = await supabase.from("social_posts").update({ design_request_id: null }).eq("id", postId);
  if (error) return { ok: false, error: "We couldn't unlink the request. Please try again." };
  refresh();
  return { ok: true };
}

// Settings: the post form's fields -------------------------------------------

const fieldInput = z.object({
  id: z.uuid().optional(),
  label: z.string(),
  help_text: z.string(),
  field_type: z.enum(["text", "long_text", "url", "suggest", "select", "multi_select"]),
  options: z.array(z.string()),
  option_colors: z.record(z.string(), z.string()),
  required: z.boolean(),
  active: z.boolean(),
});
export type FieldInput = z.infer<typeof fieldInput>;

const keyFrom = (label: string) =>
  (
    "f_" +
    label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "")
  ).slice(0, 36) +
  "_" +
  Math.random().toString(36).slice(2, 6);

export async function saveField(input: FieldInput): Promise<Result> {
  await requireStaff();
  const parsed = fieldInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Something in the form isn't valid. Please check it." };
  const f = parsed.data;
  const label = f.label.trim();
  if (!label || label.length > 120)
    return { ok: false, error: "Please give the field a label (up to 120 characters)." };
  const help = f.help_text.trim();
  if (help.length > 500) return { ok: false, error: "Please keep the help text under 500 characters." };
  const hasOptions = ["select", "multi_select", "suggest"].includes(f.field_type);
  const options = hasOptions ? [...new Set(f.options.map((o) => o.trim()).filter(Boolean))] : [];
  if ((f.field_type === "select" || f.field_type === "multi_select") && options.length === 0)
    return { ok: false, error: "Please add at least one option." };
  if (options.some((o) => o.length > 80)) return { ok: false, error: "Please keep each option under 80 characters." };
  const colors: Record<string, string> = {};
  if (f.field_type === "select")
    for (const o of options) if (OPTION_COLORS.includes(f.option_colors[o] ?? "")) colors[o] = f.option_colors[o]!;

  const supabase = await createClient();
  const row = {
    label,
    help_text: help || null,
    field_type: f.field_type,
    options,
    option_colors: colors,
    required: f.required,
    active: f.active,
  };
  let error;
  if (f.id) {
    ({ error } = await supabase.from("social_fields").update(row).eq("id", f.id));
  } else {
    const { data: last } = await supabase
      .from("social_fields")
      .select("sort_order")
      .order("sort_order", { ascending: false })
      .limit(1)
      .maybeSingle();
    ({ error } = await supabase
      .from("social_fields")
      .insert({ ...row, key: keyFrom(label), sort_order: (last?.sort_order ?? 0) + 10 }));
  }
  if (error) {
    console.error("saveField failed", error);
    return {
      ok: false,
      error: error.code === "P0001" ? error.message : "We couldn't save the field. Please try again.",
    };
  }
  refresh();
  return { ok: true };
}

export async function reorderFields(ids: string[]): Promise<Result> {
  await requireStaff();
  if (!z.array(z.uuid()).max(100).safeParse(ids).success) return { ok: false, error: "We couldn't save the order." };
  const supabase = await createClient();
  const results = await Promise.all(
    ids.map((id, i) =>
      supabase
        .from("social_fields")
        .update({ sort_order: (i + 1) * 10 })
        .eq("id", id),
    ),
  );
  if (results.some((r) => r.error)) return { ok: false, error: "We couldn't save the order. Please try again." };
  refresh();
  return { ok: true };
}

// Settings: holidays and awareness days ---------------------------------------

const dateInput = z.object({
  id: z.uuid().optional(),
  title: z.string(),
  kind: z.enum(["holiday", "awareness"]),
  month: z.number().int().min(1).max(12),
  day: z.number().int().min(1).max(31),
  on_calendar: z.boolean(),
  release_time: z.string().nullable(),
  blocked: z.boolean(),
  note: z.string(),
});
export type DateInput = z.infer<typeof dateInput>;

export async function saveDate(input: DateInput): Promise<Result> {
  await requireStaff();
  const parsed = dateInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Something in the form isn't valid. Please check it." };
  const d = parsed.data;
  const title = d.title.trim();
  if (!title || title.length > 120) return { ok: false, error: "Please give it a name (up to 120 characters)." };
  // Feb 29 is allowed (shown in leap years only).
  const check = new Date(Date.UTC(2024, d.month - 1, d.day));
  if (check.getUTCMonth() !== d.month - 1) return { ok: false, error: "That day doesn't exist in that month." };
  if (d.release_time && !TIME.test(d.release_time)) return { ok: false, error: "Please enter a valid time." };
  if (!d.on_calendar && !d.blocked)
    return { ok: false, error: "Please tick Show on the calendar, Block the date, or both." };
  const supabase = await createClient();
  const row = {
    title,
    kind: d.kind,
    month: d.month,
    day: d.day,
    on_calendar: d.on_calendar,
    release_time: d.on_calendar ? d.release_time || null : null,
    blocked: d.blocked,
    note: d.note.trim() || null,
  };
  const { error } = d.id
    ? await supabase.from("social_dates").update(row).eq("id", d.id)
    : await supabase.from("social_dates").insert(row);
  if (error) {
    console.error("saveDate failed", error);
    return { ok: false, error: "We couldn't save it. Please try again." };
  }
  refresh();
  return { ok: true };
}

export async function deleteDate(id: string): Promise<Result> {
  await requireStaff();
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Not found." };
  const supabase = await createClient();
  const { error } = await supabase.from("social_dates").delete().eq("id", id);
  if (error) return { ok: false, error: "We couldn't delete it. Please try again." };
  refresh();
  return { ok: true };
}

// A post's history, newest first (owner, Dec 16).
export type ActivityEntry = { id: string; action: string; detail: string | null; at: string; actor: string | null };

export async function loadActivity(postId: string): Promise<ActivityEntry[]> {
  await requireStaff();
  if (!z.uuid().safeParse(postId).success) return [];
  const supabase = await createClient();
  const { data } = await supabase
    .from("social_post_activity")
    .select("id, action, detail, created_at, actor:profiles(full_name)")
    .eq("post_id", postId)
    .order("created_at", { ascending: false })
    .limit(100);
  return (data ?? []).map((a) => ({
    id: a.id,
    action: a.action,
    detail: a.detail,
    at: a.created_at,
    actor: a.actor?.full_name ?? null,
  }));
}
