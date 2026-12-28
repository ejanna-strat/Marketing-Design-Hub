"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getCurrentUser, requireStaff, requireUser } from "@/lib/auth";
import { ABM_CHANNELS, isHttp, isOtherAnswer } from "@/lib/content";
import { mapContentCsv } from "@/lib/content-import";
import { createClient } from "@/lib/supabase/server";

type Result = { ok: true } | { ok: false; error: string };
const refresh = () => revalidatePath("/content", "layout");

// Library items -----------------------------------------------------------------

const text = (max: number) => z.string().max(max);
const itemInput = z.object({
  id: z.uuid().optional(),
  title: text(300),
  stage: z.enum(["in_progress", "completed"]),
  services: z.array(text(80)).max(10),
  asset_type: text(60),
  industry: text(80),
  published_on: z.string(),
  published_year: z.string(),
  page_link: text(1000),
  final_link: text(1000),
  editable_link: text(1000),
  campaign: text(120),
  client: text(120),
  partner: text(120),
  format: text(120),
  award_name: text(200),
  event_name: text(200),
  notes: text(2000),
  publicly_available: z.boolean(),
  hidden: z.boolean(),
  writer: text(120),
  approvers: text(500),
});
export type ItemInput = z.infer<typeof itemInput>;

export async function saveItem(input: ItemInput): Promise<Result & { id?: string }> {
  await requireStaff();
  const parsed = itemInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Something in the form isn't valid. Please check it." };
  const d = parsed.data;
  const title = d.title.trim();
  if (!title) return { ok: false, error: "Please give it a title." };
  for (const [label, v] of [
    ["Page link", d.page_link],
    ["Final material", d.final_link],
    ["Editable file", d.editable_link],
  ] as const)
    if (v.trim() && !isHttp(v))
      return { ok: false, error: `${label} must be a link starting with http:// or https://.` };
  if (d.published_on && !/^\d{4}-\d{2}-\d{2}$/.test(d.published_on))
    return { ok: false, error: "Please enter a valid date." };
  const year = d.published_year.trim() ? Number(d.published_year) : null;
  if (year !== null && !(Number.isInteger(year) && year >= 1990 && year <= 2100))
    return { ok: false, error: "Please enter a year between 1990 and 2100." };
  const t = (v: string) => v.trim() || null;
  const row = {
    title,
    stage: d.stage,
    services: [...new Set(d.services.map((s) => s.trim()).filter(Boolean))],
    asset_type: t(d.asset_type),
    industry: t(d.industry),
    published_on: d.published_on || null,
    published_year: d.published_on ? Number(d.published_on.slice(0, 4)) : year,
    page_link: t(d.page_link),
    final_link: t(d.final_link),
    editable_link: t(d.editable_link),
    campaign: t(d.campaign),
    client: t(d.client),
    partner: t(d.partner),
    format: t(d.format),
    award_name: t(d.award_name),
    event_name: t(d.event_name),
    notes: t(d.notes),
    publicly_available: d.publicly_available,
    hidden: d.hidden,
    writer: t(d.writer),
    approvers: t(d.approvers),
  };
  const supabase = await createClient();
  const { data, error } = d.id
    ? await supabase.from("content_items").update(row).eq("id", d.id).select("id").single()
    : await supabase.from("content_items").insert(row).select("id").single();
  if (error || !data) {
    console.error("saveItem failed", error);
    return { ok: false, error: "We couldn't save it. Please try again." };
  }
  refresh();
  return { ok: true, id: data.id };
}

export async function deleteItem(id: string): Promise<Result> {
  await requireStaff();
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Not found." };
  const supabase = await createClient();
  const { error } = await supabase.from("content_items").delete().eq("id", id);
  if (error) return { ok: false, error: "We couldn't delete it. Please try again." };
  refresh();
  return { ok: true };
}

// Account-Based Marketing records (Marketing and Sales) --------------------------

const abmInput = z.object({
  id: z.uuid().optional(),
  item_id: z.uuid(),
  account: text(160),
  stakeholders: z.array(z.object({ name: text(120), role: text(120) })).max(30),
  channel: z.enum(ABM_CHANNELS.map((c) => c.value) as [string, ...string[]]),
  used_on: z.string(),
  sent_by: text(120),
  notes: text(2000),
});
export type AbmInput = z.infer<typeof abmInput>;

export async function saveAbm(input: AbmInput): Promise<Result> {
  const user = await getCurrentUser();
  if (!user || !(user.isStaff || user.isSales)) return { ok: false, error: "Only Marketing and Sales can do that." };
  const parsed = abmInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Something in the form isn't valid. Please check it." };
  const d = parsed.data;
  if (!d.account.trim()) return { ok: false, error: "Please enter the account (the company)." };
  const stakeholders = d.stakeholders
    .map((s) => ({ name: s.name.trim(), role: s.role.trim() }))
    .filter((s) => s.name || s.role);
  if (stakeholders.some((s) => !s.name)) return { ok: false, error: "Each stakeholder needs a name." };
  if (d.used_on && !/^\d{4}-\d{2}-\d{2}$/.test(d.used_on)) return { ok: false, error: "Please enter a valid date." };
  const row = {
    item_id: d.item_id,
    account: d.account.trim(),
    stakeholders,
    channel: d.channel,
    used_on: d.used_on || null,
    sent_by: d.sent_by.trim() || null,
    notes: d.notes.trim() || null,
  };
  const supabase = await createClient();
  const { error } = d.id
    ? await supabase
        .from("content_abm_records")
        .update({ ...row, updated_at: new Date().toISOString() })
        .eq("id", d.id)
    : await supabase.from("content_abm_records").insert(row);
  if (error) {
    console.error("saveAbm failed", error);
    return { ok: false, error: "We couldn't save the record. Please try again." };
  }
  refresh();
  return { ok: true };
}

export async function deleteAbm(id: string): Promise<Result> {
  const user = await getCurrentUser();
  if (!user || !(user.isStaff || user.isSales)) return { ok: false, error: "Only Marketing and Sales can do that." };
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Not found." };
  const supabase = await createClient();
  const { error } = await supabase.from("content_abm_records").delete().eq("id", id);
  if (error) return { ok: false, error: "We couldn't delete the record. Please try again." };
  refresh();
  return { ok: true };
}

// Hub settings --------------------------------------------------------------------

export async function saveContentSettings(input: {
  revision_limit: number | null;
  show_hidden_to_all: boolean;
}): Promise<Result> {
  const user = await requireStaff();
  const limit = input.revision_limit;
  if (limit !== null && !(Number.isInteger(limit) && limit >= 1 && limit <= 20))
    return { ok: false, error: "Revision rounds must be between 1 and 20, or No limit." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("content_settings")
    .update({
      revision_limit: limit,
      show_hidden_to_all: input.show_hidden_to_all,
      updated_at: new Date().toISOString(),
      updated_by: user.id,
    })
    .eq("id", 1);
  if (error) return { ok: false, error: "We couldn't save the setting. Please try again." };
  refresh();
  return { ok: true };
}

export async function saveAssetType(input: { id?: string; name: string; active?: boolean }): Promise<Result> {
  await requireStaff();
  const name = input.name.trim();
  if (!name || name.length > 60)
    return { ok: false, error: "Please give the asset type a name (up to 60 characters)." };
  if (input.id && !z.uuid().safeParse(input.id).success) return { ok: false, error: "Not found." };
  const supabase = await createClient();
  let error;
  if (input.id) {
    const { data: old } = await supabase.from("content_asset_types").select("name").eq("id", input.id).maybeSingle();
    ({ error } = await supabase
      .from("content_asset_types")
      .update({ name, ...(input.active === undefined ? {} : { active: input.active }) })
      .eq("id", input.id));
    // A rename carries over to the items that use it.
    if (!error && old && old.name !== name)
      await supabase.from("content_items").update({ asset_type: name }).eq("asset_type", old.name);
  } else {
    ({ error } = await supabase.from("content_asset_types").insert({ name, sort_order: Date.now() % 1e9 }));
  }
  if (error) {
    if (error.code === "23505") return { ok: false, error: `There's already an asset type called ${name}.` };
    return { ok: false, error: "We couldn't save the asset type. Please try again." };
  }
  refresh();
  return { ok: true };
}

// Hidden rather than deleted when items use it, so their answer stays readable.
export async function deleteAssetType(id: string): Promise<Result> {
  await requireStaff();
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Not found." };
  const supabase = await createClient();
  const { data: type } = await supabase.from("content_asset_types").select("name").eq("id", id).maybeSingle();
  if (!type) return { ok: false, error: "Not found." };
  const { count } = await supabase
    .from("content_items")
    .select("id", { count: "exact", head: true })
    .eq("asset_type", type.name);
  const { error } = count
    ? await supabase.from("content_asset_types").update({ active: false }).eq("id", id)
    : await supabase.from("content_asset_types").delete().eq("id", id);
  if (error) return { ok: false, error: "We couldn't remove the asset type. Please try again." };
  refresh();
  return { ok: true };
}

// CSV import of the content sheet (owner, Dec 28) -------------------------------

export type ImportSummary = {
  total: number;
  newRows: number;
  alreadyIn: number;
  hidden: number;
  publiclyAvailable: number;
  skipped: { line: number; reason: string }[];
  unmappedProjects: string[];
};

export async function importLibrary(
  csv: string,
  run: boolean,
): Promise<{ ok: true; summary: ImportSummary } | { ok: false; error: string }> {
  await requireStaff();
  if (csv.length > 5_000_000) return { ok: false, error: "That file is too big (5 MB max)." };
  let mapped;
  try {
    mapped = mapContentCsv(csv);
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "We couldn't read that file." };
  }
  const supabase = await createClient();
  const { data: existing } = await supabase.from("content_items").select("import_key").not("import_key", "is", null);
  const have = new Set((existing ?? []).map((r) => r.import_key));
  const fresh = mapped.rows.filter((r) => !have.has(r.import_key));
  const summary: ImportSummary = {
    total: mapped.rows.length,
    newRows: fresh.length,
    alreadyIn: mapped.rows.length - fresh.length,
    hidden: fresh.filter((r) => r.hidden).length,
    publiclyAvailable: fresh.filter((r) => r.publicly_available).length,
    skipped: mapped.skipped,
    unmappedProjects: mapped.unmappedProjects,
  };
  if (!run || !fresh.length) return { ok: true, summary };
  for (let i = 0; i < fresh.length; i += 200) {
    const { error } = await supabase
      .from("content_items")
      .insert(fresh.slice(i, i + 200).map((r) => ({ ...r, stage: "completed", source: "import" })));
    if (error) {
      console.error("importLibrary failed", error);
      return {
        ok: false,
        error: `The import stopped after ${i} items. Please try again; items already in are skipped.`,
      };
    }
  }
  refresh();
  return { ok: true, summary };
}

// Content requests (form only for now) --------------------------------------------

const requestInput = z.object({
  requester_name: text(120),
  team_id: z.string(),
  campaigns: z.array(text(160)).max(20),
  request_type: text(160),
  objectives: text(5000),
  audience: text(2000),
  channels: z.array(text(160)).max(20),
  draft_format: text(160),
  word_count: text(500),
  draft_link: text(1000),
  template_link: text(1000),
  content_references: text(5000),
  mandatories: text(5000),
  notes: text(5000),
  needed_by: z.string(),
  needs_bu_approval: z.boolean(),
  bu_head_name: text(120),
  bu_head_email: text(254),
  reviewers: z.array(z.object({ name: text(120), email: text(254) })).max(10),
});
export type ContentRequestInput = z.infer<typeof requestInput>;

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

// Returns the first missing or invalid field, with its key, for the form.
export async function submitContentRequest(
  input: ContentRequestInput,
): Promise<{ ok: false; error: string; field?: string } | never> {
  const user = await requireUser();
  const parsed = requestInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Something in the form isn't valid. Please check it." };
  const d = parsed.data;
  const blank = (v: string) => !v.trim() || (isOtherAnswer(v) && !v.slice(7).trim());
  const need: [string, boolean, string][] = [
    ["requester_name", !d.requester_name.trim(), "Please enter your name."],
    ["team_id", !z.uuid().safeParse(d.team_id).success, "Please choose your business unit."],
    ["campaigns", !d.campaigns.length || d.campaigns.some(blank), "Please choose the campaign alignment."],
    ["request_type", blank(d.request_type), "Please choose what your request is."],
    ["objectives", blank(d.objectives), "Please describe your objectives."],
    ["audience", blank(d.audience), "Please describe the audience."],
    ["channels", !d.channels.length || d.channels.some(blank), "Please choose where the content will be released."],
    ["draft_format", blank(d.draft_format), "Please choose the format of the draft."],
    ["word_count", blank(d.word_count), "Please fill in the word or character count (N/A if none)."],
    ["draft_link", blank(d.draft_link), "Please add the link to the draft (N/A if it's new content)."],
    ["template_link", blank(d.template_link), "Please add the link to the template (N/A if none)."],
    ["content_references", blank(d.content_references), "Please add the content peg or references."],
    ["mandatories", blank(d.mandatories), "Please fill in the mandatories, dos and don'ts (N/A if none)."],
    ["notes", blank(d.notes), "Please add notes that give context to your request."],
    ["needed_by", !/^\d{4}-\d{2}-\d{2}$/.test(d.needed_by), "Please choose when you need this."],
  ];
  if (d.needs_bu_approval) {
    need.push(["bu_head_name", !d.bu_head_name.trim(), "Please enter the BU head's name."]);
    need.push(["bu_head_email", !EMAIL.test(d.bu_head_email.trim()), "Please enter the BU head's email."]);
  }
  const reviewers = d.reviewers
    .map((r) => ({ name: r.name.trim(), email: r.email.trim().toLowerCase() }))
    .filter((r) => r.name || r.email);
  if (reviewers.some((r) => !r.name || !EMAIL.test(r.email)))
    need.push(["reviewers", true, "Each extra reviewer needs a name and a valid email."]);
  const gap = need.find(([, missing]) => missing);
  if (gap) return { ok: false, error: gap[2], field: gap[0] };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("content_requests")
    .insert({
      requester_name: d.requester_name.trim(),
      requester_email: user.email,
      team_id: d.team_id,
      campaigns: d.campaigns.map((c) => c.trim()),
      request_type: d.request_type.trim(),
      objectives: d.objectives.trim(),
      audience: d.audience.trim(),
      channels: d.channels.map((c) => c.trim()),
      draft_format: d.draft_format.trim(),
      word_count: d.word_count.trim(),
      draft_link: d.draft_link.trim(),
      template_link: d.template_link.trim(),
      content_references: d.content_references.trim(),
      mandatories: d.mandatories.trim(),
      notes: d.notes.trim(),
      needed_by: d.needed_by,
      needs_bu_approval: d.needs_bu_approval,
      bu_head_name: d.needs_bu_approval ? d.bu_head_name.trim() : null,
      bu_head_email: d.needs_bu_approval ? d.bu_head_email.trim().toLowerCase() : null,
      reviewers,
    })
    .select("request_code")
    .single();
  if (error || !data?.request_code) {
    console.error("submitContentRequest failed", error);
    return { ok: false, error: "We couldn't submit your request. Please try again." };
  }
  refresh();
  redirect(`/content/requests/${data.request_code}?filed=1`);
}
