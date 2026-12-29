"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getAppUrl } from "@/lib/app-url";
import { getCurrentUser, requireStaff, requireUser } from "@/lib/auth";
import { notifyContentReview } from "@/lib/email/content-notifications";
import {
  ABM_CHANNELS,
  canHandleContent,
  type ContentLink,
  type ContentRequest,
  isHttp,
  isOtherAnswer,
  linkNeed,
  MAX_LINKS,
  NEEDS_EDITABLE_LINK,
  NEEDS_FINAL_LINK,
  PICKABLE_CONTENT_STATUSES,
  pickBlock,
  REQUEST_COLUMNS,
  REVIEW_CONTENT_STATUSES,
  toLinks,
} from "@/lib/content";
import { loadAbmQuestions, loadSettings } from "@/lib/content-data";
import { CONTENT_FIELDS } from "@/lib/content-fields";
import { mapContentCsv } from "@/lib/content-import";
import { optionsFor } from "@/lib/planner";
import { loadFields } from "@/lib/planner-data";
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
  youtube_link: text(1000),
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
    ["Website link", d.page_link],
    ["YouTube link", d.youtube_link],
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
    youtube_link: t(d.youtube_link),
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

// Archive instead of delete (owner, Dec 29): nothing is lost; archived items
// leave the Library and In progress and are hidden from non-Marketing.
export async function archiveItem(id: string, archive: boolean): Promise<Result> {
  const user = await requireStaff();
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Not found." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("content_items")
    .update(
      archive
        ? { archived_at: new Date().toISOString(), archived_by: user.id }
        : { archived_at: null, archived_by: null },
    )
    .eq("id", id);
  if (error) return { ok: false, error: "We couldn't change it. Please try again." };
  refresh();
  return { ok: true };
}

// Account-Based Marketing records (Marketing and Sales) --------------------------

const abmInput = z.object({
  id: z.uuid().optional(),
  item_id: z.uuid(),
  account: text(160),
  stakeholders: z.array(z.object({ role: text(120) })).max(30),
  channels: z.array(z.enum(ABM_CHANNELS.map((c) => c.value) as [string, ...string[]])).max(6),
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
  // Roles only (owner, Dec 29: no names for now).
  const stakeholders = d.stakeholders.map((s) => ({ role: s.role.trim() })).filter((s) => s.role);
  const channels = [...new Set(d.channels)];
  if (!channels.length) return { ok: false, error: "Please tick where it was used." };
  if (d.used_on && !/^\d{4}-\d{2}-\d{2}$/.test(d.used_on)) return { ok: false, error: "Please enter a valid date." };
  const row = {
    item_id: d.item_id,
    account: d.account.trim(),
    stakeholders,
    channels,
    channel: channels[0],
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

// Hub settings → General (owner, Dec 29): how many working days a review
// waits with no answer from the Main approver before the Marketing Lead can
// approve on their behalf (and gets an email).
export async function saveLeadBypassDays(days: number): Promise<Result> {
  const user = await requireStaff();
  if (!Number.isInteger(days) || days < 1 || days > 30)
    return { ok: false, error: "Please choose between 1 and 30 working days." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("content_settings")
    .update({ lead_bypass_days: days, updated_at: new Date().toISOString(), updated_by: user.id })
    .eq("id", 1);
  if (error) return { ok: false, error: "We couldn't save the setting. Please try again." };
  refresh();
  return { ok: true };
}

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

// Drag to reorder, or Sort A–Z (owner, Dec 28): saves the list's new order.
async function reorder(table: "content_asset_types" | "content_form_options", ids: string[]): Promise<Result> {
  await requireStaff();
  if (!z.array(z.uuid()).max(200).safeParse(ids).success) return { ok: false, error: "We couldn't save the order." };
  const supabase = await createClient();
  const results = await Promise.all(
    ids.map((id, i) =>
      supabase
        .from(table)
        .update({ sort_order: (i + 1) * 10 })
        .eq("id", id),
    ),
  );
  if (results.some((r) => r.error)) return { ok: false, error: "We couldn't save the order. Please try again." };
  refresh();
  return { ok: true };
}
export async function reorderAssetTypes(ids: string[]): Promise<Result> {
  return reorder("content_asset_types", ids);
}
export async function reorderFormOptions(ids: string[]): Promise<Result> {
  return reorder("content_form_options", ids);
}

// Whether requesters outside Marketing can pick an asset type (owner, Dec 28).
export async function setAssetTypeVisible(id: string, visible: boolean): Promise<Result> {
  await requireStaff();
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Not found." };
  const supabase = await createClient();
  const { error } = await supabase.from("content_asset_types").update({ requester_visible: visible }).eq("id", id);
  if (error) return { ok: false, error: "We couldn't save the change. Please try again." };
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

// Content requests ---------------------------------------------------------------

const requestInput = z.object({
  requester_name: text(120),
  team_id: z.string(),
  title: text(200),
  campaign: text(160),
  sub_campaign: text(160),
  campaign_notes: text(1000),
  asset_type: text(60),
  objectives: text(5000),
  audience: text(2000),
  industry: text(160),
  services: z.array(text(160)).max(20),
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
  // The Main approver when BU approval isn't needed (owner, Dec 29): "" = the
  // requester, else one of the reviewers' emails.
  main_approver: text(254),
  // Deal (like Creative Hub) and Account-Based Marketing (owner, Dec 29).
  is_deal: z.enum(["", "yes", "no"]),
  deal_name: text(200),
  deal_size: text(20),
  is_abm: z.enum(["", "yes", "no"]),
  abm_answers: z.record(z.string(), z.union([text(5000), z.array(text(300)).max(30)])),
  // The content writer's own content (owner, Dec 29): no "Requested by".
  marketing_initiated: z.boolean(),
});
export type ContentRequestInput = z.infer<typeof requestInput>;
type FormResult = { ok: false; error: string; field?: string };

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

// Checks the form (filing and editing) and returns the row to save, or the
// first missing or invalid field.
async function checkRequest(
  input: ContentRequestInput,
  user: { isStaff: boolean; isSuperAdmin: boolean; isContentWriter: boolean },
  supabase: Awaited<ReturnType<typeof createClient>>,
  // The ABM question is asked when the section is on, or the request already has ABM details.
  askAbm: boolean,
  requesterEmail: string,
): Promise<{ row: Record<string, unknown> } | FormResult> {
  const parsed = requestInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Something in the form isn't valid. Please check it." };
  const d = parsed.data;
  const fields = await loadFields(supabase);
  const subField = fields.find((f) => f.key === "sub_campaign");
  const subOptions = subField ? optionsFor(subField, d.campaign) : [];
  // Asset types this person may pick (owner, Dec 28: some are Marketing-only).
  let typesQuery = supabase.from("content_asset_types").select("name").eq("active", true);
  if (!user.isStaff) typesQuery = typesQuery.eq("requester_visible", true);
  const { data: allowedTypes } = await typesQuery;
  const blank = (v: string) => !v.trim() || (isOtherAnswer(v) && !v.slice(7).trim());
  const need: [string, boolean, string][] = [
    ["requester_name", !d.requester_name.trim(), "Please enter your name."],
    ["team_id", !z.uuid().safeParse(d.team_id).success, "Please choose your business unit."],
    ["title", !d.title.trim(), "Please give your request a title."],
    ["campaign", blank(d.campaign), "Please choose the campaign."],
    [
      "sub_campaign",
      (!!d.sub_campaign && blank(d.campaign)) ||
        (!!d.sub_campaign && !isOtherAnswer(d.sub_campaign) && !subOptions.includes(d.sub_campaign)) ||
        (subOptions.length > 0 && blank(d.sub_campaign)),
      "Please choose the sub-campaign for this campaign.",
    ],
    ["asset_type", !(allowedTypes ?? []).some((t) => t.name === d.asset_type), "Please choose the asset type."],
    ["objectives", blank(d.objectives), "Please describe the purpose and objective."],
    ["audience", blank(d.audience), "Please describe the target audience."],
    ["industry", blank(d.industry), "Please choose the industry."],
    ["services", !d.services.length || d.services.some(blank), "Please choose the service."],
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
  // One Main approver (owner, Dec 29): the BU head when BU approval is
  // needed, else the requester or one of the listed reviewers.
  const pick = d.main_approver.trim().toLowerCase();
  const chosen = d.needs_bu_approval
    ? { name: d.bu_head_name.trim(), email: d.bu_head_email.trim().toLowerCase() }
    : !pick || pick === requesterEmail.toLowerCase()
      ? { name: d.requester_name.trim(), email: requesterEmail.toLowerCase() }
      : reviewers.find((r) => r.email === pick);
  if (!chosen) need.push(["main_approver", true, "Please choose the main approver from the requester or reviewers."]);
  need.push(["is_deal", !d.is_deal, "Please say whether this is associated with a deal."]);
  if (d.is_deal === "yes") {
    need.push(["deal_name", !d.deal_name.trim(), "Please enter the deal name."]);
    need.push([
      "deal_size",
      !/^\d{1,15}$/.test(d.deal_size.replace(/,/g, "")),
      "Please enter the deal size in whole pesos.",
    ]);
  }
  const questions = askAbm ? await loadAbmQuestions(supabase) : [];
  const answers: Record<string, string | string[]> = {};
  if (askAbm) {
    need.push(["is_abm", !d.is_abm, "Please say whether this is for Account-Based Marketing."]);
    if (d.is_abm === "yes")
      for (const q of questions) {
        const raw = d.abm_answers[q.id];
        const v = Array.isArray(raw) ? raw.map((x) => x.trim()).filter(Boolean) : (raw ?? "").trim();
        const empty = Array.isArray(v) ? !v.length || v.some((x) => blank(x)) : blank(v);
        if (q.required && empty) need.push([`abm:${q.id}`, true, `Please answer "${q.label}".`]);
        if (q.field_type === "url" && typeof v === "string" && v && !isHttp(v))
          need.push([`abm:${q.id}`, true, `"${q.label}" must be a link starting with http:// or https://.`]);
        if (!empty) answers[q.id] = v;
      }
  }
  const gap = need.find(([, missing]) => missing);
  if (gap) return { ok: false, error: gap[2], field: gap[0] };
  return {
    row: {
      requester_name: d.requester_name.trim(),
      team_id: d.team_id,
      title: d.title.trim(),
      campaign: d.campaign.trim(),
      sub_campaign: d.sub_campaign.trim() || null,
      campaign_notes: d.campaign_notes.trim() || null,
      asset_type: d.asset_type,
      objectives: d.objectives.trim(),
      audience: d.audience.trim(),
      industry: d.industry.trim(),
      services: d.services.map((c) => c.trim()),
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
      main_approver_name: chosen?.name ?? null,
      main_approver_email: chosen?.email ?? null,
      is_deal: d.is_deal === "yes",
      deal_name: d.is_deal === "yes" ? d.deal_name.trim() : null,
      deal_size: d.is_deal === "yes" ? Number(d.deal_size.replace(/,/g, "")) : null,
      ...(askAbm ? { is_abm: d.is_abm === "yes", abm_answers: d.is_abm === "yes" ? answers : {} } : {}),
      // Only content writers (and Super Admins) tick Marketing initiated.
      ...(canHandleContent(user) ? { marketing_initiated: d.marketing_initiated } : {}),
    },
  };
}

export async function submitContentRequest(input: ContentRequestInput): Promise<FormResult | never> {
  const user = await requireUser();
  const supabase = await createClient();
  const settings = await loadSettings(supabase);
  const checked = await checkRequest(input, user, supabase, settings.show_abm_section, user.email);
  if (!("row" in checked)) return checked;
  const { data, error } = await supabase
    .from("content_requests")
    .insert({ ...checked.row, requester_email: user.email } as never)
    .select("request_code")
    .single();
  if (error || !data?.request_code) {
    console.error("submitContentRequest failed", error);
    return { ok: false, error: "We couldn't submit your request. Please try again." };
  }
  refresh();
  redirect(`/content/requests/submitted?code=${encodeURIComponent(data.request_code)}`);
}

// Requesters edit their request while it's a New request; Marketing edits
// any open request (owner, Dec 29).
// `from`: the page the edit started on, so it goes back there (owner, Dec 29).
export async function updateContentRequest(
  code: string,
  input: ContentRequestInput,
  from: "pipeline" | "mine" = "mine",
): Promise<FormResult | never> {
  const user = await requireUser();
  const supabase = await createClient();
  const { data: req } = await supabase
    .from("content_requests")
    .select("id, requester_id, requester_email, status, is_abm")
    .eq("request_code", code)
    .maybeSingle();
  if (!req) return { ok: false, error: "Request not found." };
  const mine = req.requester_id === user.id;
  if (!user.isStaff && !(mine && req.status === "new_request"))
    return { ok: false, error: "This request can no longer be edited." };
  if (["completed", "cancelled", "returned"].includes(req.status))
    return { ok: false, error: "Closed requests can't be edited." };
  const settings = await loadSettings(supabase);
  const checked = await checkRequest(
    input,
    user,
    supabase,
    settings.show_abm_section || req.is_abm === true,
    req.requester_email,
  );
  if (!("row" in checked)) return checked;
  const { error } = await supabase
    .from("content_requests")
    .update(checked.row as never)
    .eq("id", req.id);
  if (error) {
    console.error("updateContentRequest failed", error);
    return {
      ok: false,
      error: error.code === "42501" ? error.message : "We couldn't save the changes. Please try again.",
    };
  }
  refresh();
  redirect(user.isStaff && (from === "pipeline" || !mine) ? `/content/pipeline/${code}` : `/content/requests/${code}`);
}

// Workflow (owner, Dec 29) ---------------------------------------------------------

async function handler() {
  const user = await requireStaff();
  if (!canHandleContent(user)) throw new Error("Only the content writer can do that.");
  return user;
}
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const failed = (error: { code?: string; message: string } | null, fallback: string): Result => {
  console.error("content workflow failed", error);
  return { ok: false, error: error?.code === "42501" ? error.message : fallback };
};

// Accept: the due date (on or before the requester's date) → Confirmed.
// Accept (owner, Dec 29): no date to pick; the due date is the requester's
// date. The writer can change it in the Pipeline card, or use Dates not
// feasible to propose a later one.
export async function acceptContentRequest(id: string): Promise<Result> {
  let user;
  try {
    user = await handler();
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Not found." };
  const supabase = await createClient();
  const { data: r } = await supabase.from("content_requests").select("status, needed_by").eq("id", id).maybeSingle();
  if (!r || r.status !== "new_request") return { ok: false, error: "Only new requests can be accepted." };
  const { error } = await supabase
    .from("content_requests")
    .update({
      status: "confirmed",
      confirmed_at: new Date().toISOString(),
      confirmed_by: user.id,
      proposed_due: null,
      proposed_note: null,
      proposed_at: null,
    })
    .eq("id", id);
  if (error) return failed(error, "We couldn't accept it. Please try again.");
  refresh();
  return { ok: true };
}

export async function returnContentRequest(id: string, reason: string): Promise<Result> {
  try {
    await handler();
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Not found." };
  if (!reason.trim() || reason.length > 2000) return { ok: false, error: "Please give the reason for returning it." };
  const supabase = await createClient();
  const { data: r } = await supabase.from("content_requests").select("status").eq("id", id).maybeSingle();
  if (!r || r.status !== "new_request") return { ok: false, error: "Only new requests can be returned." };
  const { error } = await supabase
    .from("content_requests")
    .update({ status: "returned", return_reason: reason.trim() })
    .eq("id", id);
  if (error) return failed(error, "We couldn't return it. Please try again.");
  refresh();
  return { ok: true };
}

// A later Date Needed the requester must accept (Option A, owner Dec 28), on
// a New or Accepted request (owner, Dec 29: "Dates not feasible?" in the
// Pipeline card, like Creative Hub).
export async function proposeContentDue(id: string, date: string, note: string): Promise<Result> {
  try {
    await handler();
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
  if (!z.uuid().safeParse(id).success || !DATE.test(date))
    return { ok: false, error: "Please choose the new deadline." };
  if (note.length > 2000) return { ok: false, error: "Please keep the note under 2,000 characters." };
  const supabase = await createClient();
  const { data: r } = await supabase.from("content_requests").select("status, needed_by").eq("id", id).maybeSingle();
  if (!r || !["new_request", "confirmed"].includes(r.status))
    return { ok: false, error: "New dates can only be proposed before work starts." };
  if (date <= r.needed_by) return { ok: false, error: "Please choose a date later than the current Date Needed." };
  const { error } = await supabase
    .from("content_requests")
    .update({ proposed_due: date, proposed_note: note.trim() || null, proposed_at: new Date().toISOString() })
    .eq("id", id);
  if (error) return failed(error, "We couldn't send the new deadline. Please try again.");
  refresh();
  return { ok: true };
}

// The requester accepts the proposed deadline (→ Confirmed) ...
export async function acceptProposedContentDue(id: string): Promise<Result> {
  const user = await requireUser();
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Not found." };
  const supabase = await createClient();
  const { data: r } = await supabase
    .from("content_requests")
    .select("status, requester_id, proposed_due")
    .eq("id", id)
    .maybeSingle();
  if (!r || r.requester_id !== user.id || !["new_request", "confirmed"].includes(r.status) || !r.proposed_due)
    return { ok: false, error: "There's no new date to accept." };
  const { error } = await supabase
    .from("content_requests")
    .update({
      status: "confirmed",
      needed_by: r.proposed_due,
      proposed_due: null,
      proposed_note: null,
      proposed_at: null,
      ...(r.status === "new_request" ? { confirmed_at: new Date().toISOString() } : {}),
    })
    .eq("id", id);
  if (error) return failed(error, "We couldn't accept the new deadline. Please try again.");
  refresh();
  return { ok: true };
}

// ... or cancels their request (any time while it's new).
export async function cancelMyContentRequest(id: string, reason: string): Promise<Result> {
  const user = await requireUser();
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Not found." };
  if (!reason.trim() || reason.length > 2000) return { ok: false, error: "Please give the reason for cancelling." };
  const supabase = await createClient();
  const { data: r } = await supabase
    .from("content_requests")
    .select("status, requester_id, proposed_due")
    .eq("id", id)
    .maybeSingle();
  // While it's new, or while a proposed date waits for them (owner, Dec 29).
  if (!r || r.requester_id !== user.id || !(r.status === "new_request" || (r.status === "confirmed" && r.proposed_due)))
    return { ok: false, error: "Only new requests can be cancelled here. Please contact the content writer." };
  const { error } = await supabase
    .from("content_requests")
    .update({ status: "cancelled", cancel_reason: reason.trim() })
    .eq("id", id);
  if (error) return failed(error, "We couldn't cancel it. Please try again.");
  refresh();
  return { ok: true };
}

// Marketing moves the status. Completed needs the final output link and, if a
// design is linked, the design done (owner, Dec 28), and creates the library
// item. Cancelled needs a reason.
export async function setContentStatus(id: string, status: string, reason = ""): Promise<Result> {
  await requireStaff();
  if (!z.uuid().safeParse(id).success || !PICKABLE_CONTENT_STATUSES.includes(status))
    return { ok: false, error: "Please choose a status." };
  const supabase = await createClient();
  const { data: r } = await supabase
    .from("content_requests")
    .select(REQUEST_COLUMNS + ", design:requests!content_requests_design_request_id_fkey(status, request_code)")
    .eq("id", id)
    .maybeSingle();
  if (!r) return { ok: false, error: "Not found." };
  const req = r as unknown as ContentRequest & { design: { status: string; request_code: string } | null };
  if (req.status === "new_request" && status !== "cancelled")
    return { ok: false, error: "Accept the request first (or return it)." };
  if (status === "cancelled" && !reason.trim()) return { ok: false, error: "Please give the reason for cancelling." };
  const order = req.status === status ? null : pickBlock(req.status, status);
  if (order) return { ok: false, error: `That status comes ${order}.` };
  const gap = linkGap(req, status);
  if (gap) return { ok: false, error: gap };
  if (status === "completed") {
    if (req.design && req.design.status !== "completed")
      return { ok: false, error: `The design request ${req.design.request_code} isn't completed yet.` };
    if (req.design_template_link && req.template_status !== "ready")
      return { ok: false, error: "The design template isn't ready yet." };
  }
  const { error } = await supabase
    .from("content_requests")
    .update({ status, ...(status === "cancelled" ? { cancel_reason: reason.trim() } : {}) })
    .eq("id", id);
  if (error) return failed(error, "We couldn't change the status. Please try again.");
  if (status === "completed" && !req.library_item_id) await addToLibrary(req);
  // A review round starts: the requester, BU head and reviewers get an email (owner, Dec 29).
  if (REVIEW_CONTENT_STATUSES.includes(status)) {
    const appUrl = await getAppUrl();
    after(() => notifyContentReview(id, appUrl));
  }
  refresh();
  return { ok: true };
}

// Links before review (owner, Dec 29); see linkNeed().
function linkGapCounts(status: string, editable: number, final: number): string | null {
  const need = linkNeed(status, editable, final);
  if (!need) return null;
  return need.includes("editable")
    ? "Add the editable file link first (Pipeline → Editable file link)."
    : "Add the final output link before completing it.";
}
const linkGap = (req: ContentRequest, status: string) =>
  linkGapCounts(status, toLinks(req.editable_links).length, toLinks(req.final_links).length);

// The writer (who accepted the request, else whoever completes it) and the
// approvers (who approved the final output, else the Main approver).
async function libraryCredits(supabase: Awaited<ReturnType<typeof createClient>>, req: ContentRequest) {
  const [{ data: row }, { data: approvals }, user] = await Promise.all([
    supabase.from("content_requests").select("confirmed_by").eq("id", req.id).maybeSingle(),
    supabase.from("content_approvals").select("approver_name").eq("request_id", req.id).eq("stage", "final"),
    getCurrentUser(),
  ]);
  const { data: confirmer } = row?.confirmed_by
    ? await supabase.from("profiles").select("full_name").eq("id", row.confirmed_by).maybeSingle()
    : { data: null };
  const names = [...new Set((approvals ?? []).map((a) => a.approver_name))];
  return {
    writer: confirmer?.full_name ?? user?.fullName ?? null,
    approvers: names.length ? names.join(", ") : req.main_approver_name,
  };
}

// Completing a request adds it to the Library, pre-filled (owner, Dec 28);
// Marketing checks it, adds the live link and ticks Publicly available.
async function addToLibrary(req: ContentRequest) {
  const supabase = await createClient();
  const credits = await libraryCredits(supabase, req);
  const strip = (v: string | null) => (v ? v.replace(/^Other: /, "") : null);
  const services = req.services.filter((x) => x !== "N/A").map((x) => x.replace(/^Other: /, ""));
  const { data, error } = await supabase
    .from("content_items")
    .insert({
      title: req.title ?? req.request_code,
      stage: "completed",
      services,
      asset_type: req.asset_type,
      industry: req.industry === "N/A" ? null : strip(req.industry),
      published_on: new Date().toISOString().slice(0, 10),
      page_link: req.website_link,
      youtube_link: req.youtube_link,
      // Who wrote and approved it (owner, Dec 29).
      writer: credits.writer,
      approvers: credits.approvers,
      final_link: req.final_link,
      editable_link: req.editable_link,
      campaign: strip(req.campaign),
      notes: req.campaign_notes,
      publicly_available: req.published,
      source: "request",
      request_id: req.id,
    })
    .select("id")
    .single();
  if (error || !data) {
    console.error("addToLibrary failed", error);
    return;
  }
  await supabase.from("content_requests").update({ library_item_id: data.id }).eq("id", req.id);
}

const linkList = z.array(z.object({ url: z.string().max(1000), label: z.string().max(60) })).max(MAX_LINKS);
const pipelineInput = z.object({
  needed_by: z.string(),
  published: z.boolean(),
  website_link: text(1000),
  youtube_link: text(1000),
});
export type PipelineInput = z.infer<typeof pipelineInput>;

// Date Needed, links and Published (Marketing).
export async function saveContentPipeline(id: string, input: PipelineInput): Promise<Result> {
  await requireStaff();
  const parsed = pipelineInput.safeParse(input);
  if (!z.uuid().safeParse(id).success || !parsed.success) return { ok: false, error: "Please check the form." };
  const d = parsed.data;
  if (!DATE.test(d.needed_by)) return { ok: false, error: "Please enter the Date Needed." };
  for (const [label, v] of [
    ["Website link", d.website_link],
    ["YouTube link", d.youtube_link],
  ] as const)
    if (v.trim() && !isHttp(v))
      return { ok: false, error: `${label} must be a link starting with http:// or https://.` };
  const t = (v: string) => v.trim() || null;
  const supabase = await createClient();
  const { error } = await supabase
    .from("content_requests")
    .update({
      needed_by: d.needed_by,
      published: d.published,
      website_link: d.published ? t(d.website_link) : null,
      youtube_link: d.published ? t(d.youtube_link) : null,
    })
    .eq("id", id);
  if (error) return failed(error, "We couldn't save it. Please try again.");
  // Keep the library item's links in step.
  const { data: r } = await supabase.from("content_requests").select("library_item_id").eq("id", id).maybeSingle();
  if (r?.library_item_id)
    await supabase
      .from("content_items")
      .update({
        publicly_available: d.published,
        ...(d.published ? { page_link: t(d.website_link), youtube_link: t(d.youtube_link) } : {}),
      })
      .eq("id", r.library_item_id);
  refresh();
  return { ok: true };
}

// Use a template instead of a design request (like the planner), or clear it.
export async function setContentTemplate(id: string, link: string, status: string | null): Promise<Result> {
  await requireStaff();
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Not found." };
  if (link.trim() && !isHttp(link))
    return { ok: false, error: "The template link must start with http:// or https://." };
  if (status !== null && !["not_started", "for_review", "ready"].includes(status))
    return { ok: false, error: "Please choose the template status." };
  const supabase = await createClient();
  const clear = status === null;
  const { error } = await supabase
    .from("content_requests")
    .update({
      design_template_link: clear ? null : link.trim() || null,
      template_status: clear ? null : status,
      ...(clear ? {} : { design_request_id: null }),
    })
    .eq("id", id);
  if (error) return failed(error, "We couldn't save the template. Please try again.");
  refresh();
  return { ok: true };
}

export async function unlinkContentDesign(id: string): Promise<Result> {
  await requireStaff();
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Not found." };
  const supabase = await createClient();
  const { error } = await supabase.from("content_requests").update({ design_request_id: null }).eq("id", id);
  if (error) return failed(error, "We couldn't unlink it. Please try again.");
  refresh();
  return { ok: true };
}

// Hub settings → Request form: the choice lists (owner, Dec 28) ---------------

export async function saveFormOption(input: {
  id?: string;
  list_key: string;
  value: string;
  active?: boolean;
}): Promise<Result> {
  await requireStaff();
  const value = input.value.trim();
  if (!value || value.length > 160) return { ok: false, error: "Please enter the choice (up to 160 characters)." };
  if (!["request_type", "channel", "draft_format", "abm_account"].includes(input.list_key))
    return { ok: false, error: "Not found." };
  if (input.id && !z.uuid().safeParse(input.id).success) return { ok: false, error: "Not found." };
  const supabase = await createClient();
  const { error } = input.id
    ? await supabase
        .from("content_form_options")
        .update({ value, ...(input.active === undefined ? {} : { active: input.active }) })
        .eq("id", input.id)
    : await supabase
        .from("content_form_options")
        .insert({ list_key: input.list_key, value, sort_order: Date.now() % 1e9 });
  if (error) {
    if (error.code === "23505") return { ok: false, error: `"${value}" is already in this list.` };
    return { ok: false, error: "We couldn't save the choice. Please try again." };
  }
  refresh();
  return { ok: true };
}

// Saved requests keep their answers, so a removed choice is only hidden.
export async function hideFormOption(id: string, active: boolean): Promise<Result> {
  await requireStaff();
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Not found." };
  const supabase = await createClient();
  const { error } = await supabase.from("content_form_options").update({ active }).eq("id", id);
  if (error) return { ok: false, error: "We couldn't save the change. Please try again." };
  refresh();
  return { ok: true };
}

// Hub settings → Revision rounds: per asset type, null = No limit (owner, Dec 28).
export async function setRevisionLimit(id: string, limit: number | null): Promise<Result> {
  await requireStaff();
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Not found." };
  if (limit !== null && !(Number.isInteger(limit) && limit >= 1 && limit <= 20))
    return { ok: false, error: "Revision rounds must be between 1 and 20, or No limit." };
  const supabase = await createClient();
  const { error } = await supabase.from("content_asset_types").update({ revision_limit: limit }).eq("id", id);
  if (error) return { ok: false, error: "We couldn't save the change. Please try again." };
  refresh();
  return { ok: true };
}

// Feedback on library content (owner, Dec 28): Content, Design/Layout (or Not
// applicable) and Process (only for content the person requested), 1–5 stars
// like Creative Hub's, plus optional comments. One per person per item.
export async function saveContentFeedback(input: {
  item_id: string;
  content: number;
  design: number | null;
  process?: number | null;
  comments: string;
}): Promise<Result> {
  const user = await requireUser();
  const star = (n: number | null) => n === null || (Number.isInteger(n) && n >= 1 && n <= 5);
  if (!z.uuid().safeParse(input.item_id).success) return { ok: false, error: "Not found." };
  if (!star(input.content) || !input.content) return { ok: false, error: "Please rate the content." };
  if (!star(input.design)) return { ok: false, error: "Please rate the design and layout, or tick Not applicable." };
  if (input.comments.length > 2000) return { ok: false, error: "Please keep the comments under 2,000 characters." };
  const supabase = await createClient();
  // Process: only the person who requested this content (owner, Dec 28).
  let process: number | null = null;
  if (input.process) {
    if (!star(input.process)) return { ok: false, error: "Please rate the process." };
    const { data: item } = await supabase
      .from("content_items")
      .select("request_id")
      .eq("id", input.item_id)
      .maybeSingle();
    const { data: req } = item?.request_id
      ? await supabase.from("content_requests").select("requester_id").eq("id", item.request_id).maybeSingle()
      : { data: null };
    if (req?.requester_id === user.id) process = input.process;
  }
  const { error } = await supabase.from("content_feedback").upsert(
    {
      item_id: input.item_id,
      user_id: user.id,
      content_rating: input.content,
      design_rating: input.design,
      process_rating: process,
      comments: input.comments.trim() || null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "item_id,user_id" },
  );
  if (error) {
    console.error("saveContentFeedback failed", error);
    return { ok: false, error: "We couldn't save your feedback. Please try again." };
  }
  refresh();
  return { ok: true };
}

// Hub settings → Account-Based Marketing (owner, Dec 29) ---------------------

export async function setAbmSectionShown(shown: boolean): Promise<Result> {
  const user = await requireStaff();
  const supabase = await createClient();
  const { error } = await supabase
    .from("content_settings")
    .update({ show_abm_section: shown, updated_at: new Date().toISOString(), updated_by: user.id })
    .eq("id", 1);
  if (error) return { ok: false, error: "We couldn't save the setting. Please try again." };
  refresh();
  return { ok: true };
}

const questionInput = z.object({
  id: z.uuid().optional(),
  label: text(300),
  help_text: text(1000),
  field_type: z.enum(["short_text", "long_text", "single_select", "multi_select", "date", "url"]),
  options: z.array(text(300)).max(50),
  allow_other: z.boolean(),
  required: z.boolean(),
});
export type QuestionInput = z.infer<typeof questionInput>;

export async function saveAbmQuestion(input: QuestionInput): Promise<Result> {
  await requireStaff();
  const parsed = questionInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Please check the form." };
  const d = parsed.data;
  if (!d.label.trim()) return { ok: false, error: "Please enter the question." };
  const choice = d.field_type === "single_select" || d.field_type === "multi_select";
  const options = choice ? [...new Set(d.options.map((o) => o.trim()).filter(Boolean))] : [];
  if (choice && !options.length) return { ok: false, error: "Please add at least one choice." };
  const row = {
    label: d.label.trim(),
    help_text: d.help_text.trim() || null,
    field_type: d.field_type,
    options,
    allow_other: choice && d.allow_other,
    required: d.required,
  };
  const supabase = await createClient();
  const { error } = d.id
    ? await supabase.from("content_form_questions").update(row).eq("id", d.id)
    : await supabase.from("content_form_questions").insert({ ...row, section: "abm", sort_order: Date.now() % 1e9 });
  if (error) return { ok: false, error: "We couldn't save the question. Please try again." };
  refresh();
  return { ok: true };
}

// Hidden, not deleted, so requests keep their answers readable.
export async function setAbmQuestionActive(id: string, active: boolean): Promise<Result> {
  await requireStaff();
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Not found." };
  const supabase = await createClient();
  const { error } = await supabase.from("content_form_questions").update({ active }).eq("id", id);
  if (error) return { ok: false, error: "We couldn't save the change. Please try again." };
  refresh();
  return { ok: true };
}

export async function reorderAbmQuestions(ids: string[]): Promise<Result> {
  await requireStaff();
  if (!z.array(z.uuid()).max(100).safeParse(ids).success) return { ok: false, error: "We couldn't save the order." };
  const supabase = await createClient();
  const results = await Promise.all(
    ids.map((id, i) =>
      supabase
        .from("content_form_questions")
        .update({ sort_order: (i + 1) * 10 })
        .eq("id", id),
    ),
  );
  if (results.some((r) => r.error)) return { ok: false, error: "We couldn't save the order. Please try again." };
  refresh();
  return { ok: true };
}

// Hub settings → Request form: a question's wording (owner, Dec 29). Planner
// fields are worded in the planner's settings.
export async function saveContentWording(key: string, label: string, help: string): Promise<Result> {
  const user = await requireStaff();
  const def = CONTENT_FIELDS.find((f) => f.key === key);
  if (!def || def.kind === "planner") return { ok: false, error: "That question can't be reworded here." };
  const l = label.trim();
  if (!l || l.length > 300) return { ok: false, error: "Please give the question a name (up to 300 characters)." };
  if (help.length > 1000) return { ok: false, error: "Please keep the description under 1,000 characters." };
  const supabase = await createClient();
  const { error } = await supabase.from("content_fixed_fields").upsert({
    key,
    label: l,
    help_text: help.trim() || null,
    updated_at: new Date().toISOString(),
    updated_by: user.id,
  });
  if (error) return failed(error, "We couldn't save the wording. Please try again.");
  refresh();
  return { ok: true };
}

// The editable file or final output links (owner, Dec 29: edited in a pop-up
// like Creative Hub's Link to Output). Up to 3; names needed with 2 or more.
export async function saveContentLinks(id: string, kind: "editable" | "final", input: ContentLink[]): Promise<Result> {
  await requireStaff();
  const parsed = linkList.safeParse(input);
  if (!z.uuid().safeParse(id).success || !parsed.success) return { ok: false, error: "Please check the links." };
  const links = parsed.data.map((l) => ({ url: l.url.trim(), label: l.label.trim() })).filter((l) => l.url);
  if (links.some((l) => !isHttp(l.url))) return { ok: false, error: "Links must start with http:// or https://." };
  if (links.length > 1 && links.some((l) => !l.label))
    return { ok: false, error: "Please name each link when there are 2 or more." };
  const supabase = await createClient();
  const { data: cur } = await supabase
    .from("content_requests")
    .select("status, library_item_id")
    .eq("id", id)
    .maybeSingle();
  if (!cur) return { ok: false, error: "Not found." };
  if (!links.length && (kind === "editable" ? NEEDS_EDITABLE_LINK : NEEDS_FINAL_LINK).includes(cur.status))
    return { ok: false, error: "The current status needs this link, so it can't be removed." };
  const first = links[0]?.url ?? null;
  const { error } = await supabase
    .from("content_requests")
    .update(
      kind === "editable" ? { editable_links: links, editable_link: first } : { final_links: links, final_link: first },
    )
    .eq("id", id);
  if (error) return failed(error, "We couldn't save the links. Please try again.");
  if (cur.library_item_id)
    await supabase
      .from("content_items")
      .update(kind === "editable" ? { editable_link: first } : { final_link: first })
      .eq("id", cur.library_item_id);
  refresh();
  return { ok: true };
}

// Link a Creative Hub design request that already exists (owner, Dec 29), by its Request ID.
export async function linkContentDesign(id: string, code: string): Promise<Result> {
  await requireStaff();
  const clean = code.trim().toUpperCase();
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Not found." };
  if (!/^MDR-\d{2}-\d{4}$/.test(clean)) return { ok: false, error: "Please enter a Request ID like MDR-26-0001." };
  const supabase = await createClient();
  const { data: design } = await supabase.from("requests").select("id").eq("request_code", clean).maybeSingle();
  if (!design) return { ok: false, error: `${clean} wasn't found.` };
  const { data: other } = await supabase
    .from("content_requests")
    .select("id, request_code")
    .eq("design_request_id", design.id)
    .maybeSingle();
  if (other && other.id !== id) return { ok: false, error: `${clean} is already linked to ${other.request_code}.` };
  const { error } = await supabase
    .from("content_requests")
    .update({ design_request_id: design.id, design_template_link: null, template_status: null })
    .eq("id", id);
  if (error) return failed(error, "We couldn't link it. Please try again.");
  refresh();
  return { ok: true };
}
