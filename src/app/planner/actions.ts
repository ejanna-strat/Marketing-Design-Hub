"use server";

import { revalidatePath } from "next/cache";
import { format, parseISO } from "date-fns";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import {
  type FieldValue,
  isEmptyValue,
  OPTION_COLORS,
  eventTagsGap,
  AWARDEE,
  PLANNER_FIELD_COLUMNS,
  COLOR_FIELD,
  designerNames,
  isNA,
  isTileField,
  NOT_APPLICABLE,
  OTHER_PREFIX,
  optionsFor,
  type PlannerField,
  type PostContent,
  type PostDesign,
  toPlannerField,
  linkPlatforms,
  APPROVALS,
  type ApprovalKind,
  approvalOk,
  FIXED_APPROVAL_OPTIONS,
  GO_WITHOUT,
  isApprovalField,
  isCopyField,
  isSystemField,
  matchesSearch,
  type PlannerPost,
  searchWords,
  COPY_FIELD,
  FIXED_SOCMED_OPTIONS,
  isSocmedField,
  SOCMED_DONE,
  SOCMED_FIELD,
  startingStages,
} from "@/lib/planner";
import { outputLinks } from "@/lib/links";
import { PLANNER_TOPICS, type PlannerTopic } from "@/lib/planner-notifications";
import { CONTENT_LINK_COLUMNS, POST_COLUMNS, toPost, toPostContent } from "@/lib/planner-data";
import { createClient } from "@/lib/supabase/server";

// Social Media Planner (owner, Dec 16): the Marketing team adds, edits, moves
// and deletes posts and edits the planner's settings. Row Level Security
// limits all of it to the team.

// `field`: the form field the error is about, so the form can scroll to it
// (owner, Dec 16).
type Result = { ok: true; id?: string } | { ok: false; error: string; field?: string };
type Supabase = Awaited<ReturnType<typeof createClient>>;

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{2}:\d{2}(:\d{2})?$/;
const URL_RE = /^https?:\/\/\S+$/i;

const refresh = () => revalidatePath("/planner", "layout");

// Content Hub link (owner, Dec 29): an entry promoting content can't be dated
// before the content's due date (the writer's due date, else Needed by).
async function contentDateGap(
  supabase: Awaited<ReturnType<typeof createClient>>,
  contentId: string | null | undefined,
  date: string | null | undefined,
): Promise<string | null> {
  if (!contentId || !date) return null;
  const { data } = await supabase
    .from("content_requests")
    .select(CONTENT_LINK_COLUMNS)
    .eq("id", contentId)
    .maybeSingle();
  if (!data) return null;
  const c = toPostContent(data);
  return c.due && date < c.due
    ? `${c.code} is due ${format(parseISO(c.due), "MMM d, yyyy")}, so the entry can be dated that day or later.`
    : null;
}

const postInput = z.object({
  id: z.uuid().optional(),
  title: z.string(),
  status: z.enum(["idea", "placeholder", "planned", "scheduled", "published", "cancelled"]),
  publish_date: z.string().nullable(),
  publish_time: z.string().nullable(),
  published_links: z.array(z.string()),
  // A link per platform once published (owner, Dec 17).
  platform_links: z.record(z.string(), z.string()).optional(),
  // Why an approval is Go without approval (owner, Dec 17).
  bu_approval_note: z.string().nullable().optional(),
  lead_approval_note: z.string().nullable().optional(),
  // One design request per post, or a template the team uses themselves.
  design_request_id: z.uuid().nullable(),
  design_template: z.boolean(),
  design_links: z.array(z.string()),
  template_status: z.enum(["not_started", "for_review", "ready"]).nullable(),
  fields: z.record(z.string(), z.union([z.string(), z.array(z.string())])),
  // A new entry made from a Content Hub request's Social Promotion (owner, Dec 29).
  content_request_id: z.uuid().nullable().optional(),
});
export type PostInput = z.infer<typeof postInput>;

async function activeFields(supabase: Supabase): Promise<PlannerField[]> {
  const { data, error } = await supabase.from("social_fields").select(PLANNER_FIELD_COLUMNS).eq("active", true);
  if (error) throw new Error(error.message);
  return (data ?? []).map(toPlannerField);
}

// Cleans one field's value; returns an error message or the value to save.
// An allowed option, or "Other: ___" when the field allows it.
function okOption(field: PlannerField, v: string) {
  if (field.options.includes(v)) return true;
  return field.allow_other && v.startsWith(OTHER_PREFIX) && v.slice(OTHER_PREFIX.length).trim().length > 0;
}

function cleanValue(field: PlannerField, raw: FieldValue | undefined): { error: string } | { value?: FieldValue } {
  if (raw === undefined) return {};
  // "Not applicable" where the field allows it (owner, Dec 16).
  if (isNA(raw)) {
    if (!field.allow_na) return { error: `${field.label} can't be marked Not applicable.` };
    return { value: NOT_APPLICABLE };
  }
  if (field.field_type === "multi_select") {
    const list = (Array.isArray(raw) ? raw : [raw]).map((v) => v.trim()).filter((v) => v && v !== OTHER_PREFIX.trim());
    if (list.some((v) => v.length > 200)) return { error: `Please keep answers for ${field.label} short.` };
    const unknown = list.find((v) => !okOption(field, v));
    if (unknown) return { error: `"${unknown}" isn't an option for ${field.label}.` };
    return { value: [...new Set(list)] };
  }
  const text = (Array.isArray(raw) ? raw.join(", ") : raw).trim();
  // "Other:" with nothing typed counts as no answer.
  if (!text || text === OTHER_PREFIX.trim()) return { value: "" };
  const max = field.field_type === "long_text" ? 5000 : 500;
  if (text.length > max) return { error: `${field.label} is too long (up to ${max.toLocaleString()} characters).` };
  if (field.field_type === "url" && !URL_RE.test(text))
    return { error: `${field.label} must be a link starting with http:// or https://.` };
  if (field.field_type === "select" && !okOption(field, text))
    return {
      error: text.startsWith(OTHER_PREFIX)
        ? `Please type your answer for ${field.label} (Other).`
        : `Please pick one of the options for ${field.label}.`,
    };
  return { value: text };
}

export async function savePost(input: PostInput): Promise<Result> {
  await requireStaff();
  const parsed = postInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Something in the form isn't valid. Please check it." };
  const p = parsed.data;
  const title = p.title.trim();
  if (!title) return { ok: false, error: "Please give the entry a title.", field: "title" };
  if (title.length > 200) return { ok: false, error: "Please keep the title under 200 characters." };

  const isIdea = p.status === "idea";
  if (!isIdea && !(p.publish_date && DATE.test(p.publish_date)))
    return { ok: false, error: "Please choose the date to publish.", field: "date" };
  if (p.publish_time && !TIME.test(p.publish_time)) return { ok: false, error: "Please enter a valid release time." };
  const links = p.published_links.map((l) => l.trim()).filter(Boolean);
  if (links.length > 10) return { ok: false, error: "Please add up to 10 post links." };
  const badLink = links.find((l) => !URL_RE.test(l) || l.length > 500);
  if (badLink) return { ok: false, error: "Each post link must start with http:// or https://." };
  const designLinks = p.design_template ? p.design_links.map((l) => l.trim()).filter(Boolean) : [];
  if (designLinks.length > 5) return { ok: false, error: "Please add up to 5 design links." };
  if (designLinks.some((l) => !URL_RE.test(l) || l.length > 500))
    return { ok: false, error: "Each design link must start with http:// or https://." };

  const supabase = await createClient();
  // The fields and the saved post load together (speed, owner Dec 17).
  const [fields, current] = await Promise.all([
    activeFields(supabase),
    p.id
      ? supabase
          .from("social_posts")
          .select("fields, status, publish_date, content_request_id")
          .eq("id", p.id)
          .maybeSingle()
      : null,
  ]);

  // Keep values of fields that were hidden from the form; replace the rest.
  let existing: Record<string, FieldValue> = {};
  let oldStatus: string | null = null;
  if (p.id) {
    const data = current?.data;
    if (!data) return { ok: false, error: "This entry no longer exists. Please refresh the page." };
    existing = (data.fields ?? {}) as Record<string, FieldValue>;
    oldStatus = data.status;
    // Scheduled / Published / Cancelled posts are read-only (owner, Dec 17).
    if (isFrozen(oldStatus) && p.status === oldStatus) return { ok: false, error: FROZEN_ERROR };
  }
  const values: Record<string, FieldValue> = { ...existing };
  for (const field of fields) {
    const result = cleanValue(field, p.fields[field.key]);
    if ("error" in result) return { ok: false, error: result.error, field: field.key };
    if (result.value === undefined || isEmptyValue(result.value)) delete values[field.key];
    else values[field.key] = result.value;
    // Required fields apply once the post is on the calendar; ideas can be
    // rough, except Campaign, which every post and idea needs (owner, Dec 16).
    if ((field.key === COLOR_FIELD || (!isIdea && field.required)) && isEmptyValue(values[field.key]))
      return { ok: false, error: `Please fill in ${field.label}.`, field: field.key };
  }
  // A new post starts at "Not started" (or the first stage) for Artwork Copy
  // Status (owner, Dec 17).
  // SocMed Copy Status too (owner, Dec 17).
  if (!p.id) for (const [k, v] of Object.entries(startingStages(fields))) if (values[k] === undefined) values[k] = v;
  // Connected fields: an answer must sit under the parent's answer.
  for (const field of fields.filter((f) => f.depends_on)) {
    const v = values[field.key];
    if (v === undefined || isNA(v)) continue;
    const allowed = optionsFor(field, values[field.depends_on!]);
    const list = Array.isArray(v) ? v : [v];
    const parentValue = values[field.depends_on!];
    const noParent = !parentValue || (Array.isArray(parentValue) && !parentValue.length);
    // "Other" needs the parent answered too (owner, Dec 28).
    if (list.some((x) => (x.startsWith(OTHER_PREFIX) ? noParent && !!x : !allowed.includes(x)))) {
      const parent = fields.find((f) => f.key === field.depends_on)?.label ?? "the field it depends on";
      return {
        ok: false,
        error: `${field.label} doesn't match the ${parent} chosen. Please pick again.`,
        field: field.key,
      };
    }
  }

  // Platform links (owner, Dec 17): only for ticked platforms that get one,
  // and only saved while the post is published (kept as they are otherwise).
  const platformLinks: Record<string, string> = {};
  const allowedPlatforms = linkPlatforms(values);
  for (const [platform, raw] of Object.entries(p.platform_links ?? {})) {
    const url = raw.trim();
    if (!url || !allowedPlatforms.includes(platform)) continue;
    if (!URL_RE.test(url) || url.length > 500)
      return { ok: false, error: `The ${platform} link must start with http:// or https://.` };
    platformLinks[platform] = url;
  }

  // Approvals (owner, Dec 17): answers of the two approval fields. Go without
  // approval needs a note; becoming Scheduled / Published needs both in (only
  // on the change, like the database rule, so older posts can still be edited).
  const approvals: Record<string, string | null> = {};
  for (const a of APPROVALS) {
    const goWithout = values[a.key] === GO_WITHOUT;
    const note = goWithout ? (p[`${a.kind}_approval_note`] ?? "").trim() : "";
    if (goWithout && !note)
      return { ok: false, error: `Please add a note on why ${a.short} is Go without approval.`, field: a.key };
    if (note.length > 500) return { ok: false, error: "Please keep the approval note under 500 characters." };
    approvals[`${a.kind}_approval_note`] = note || null;
  }
  const missing = APPROVALS.find((a) => !approvalOk(values[a.key]));
  if ((p.status === "scheduled" || p.status === "published") && p.status !== oldStatus && missing)
    return {
      ok: false,
      error: `${missing.short} must be Approved, Go without approval or Not applicable before the entry can be Scheduled or Published.`,
      field: missing.key,
    };
  // SocMed copy approved too (owner, Dec 17).
  if (
    (p.status === "scheduled" || p.status === "published") &&
    p.status !== oldStatus &&
    values[SOCMED_FIELD] !== SOCMED_DONE
  )
    return {
      ok: false,
      error: "SocMed Copy Status must be Approved before the entry can be Scheduled or Published.",
      field: SOCMED_FIELD,
    };

  // Content Hub link: new entries, or a saved one moved to another date.
  const linkedContent = p.id ? current?.data?.content_request_id : p.content_request_id;
  if (!isIdea && (!p.id || current?.data?.publish_date !== p.publish_date)) {
    const gap = await contentDateGap(supabase, linkedContent, p.publish_date);
    if (gap) return { ok: false, error: gap, field: "date" };
  }

  const row = {
    ...approvals,
    ...(p.status === "published" && p.platform_links ? { platform_links: platformLinks } : {}),
    title,
    status: p.status,
    publish_date: isIdea ? null : p.publish_date,
    publish_time: p.publish_time || null,
    published_links: p.status === "published" ? links : [],
    design_request_id: p.design_template ? null : p.design_request_id,
    design_template: p.design_template,
    design_links: designLinks,
    template_status: p.design_template ? (p.template_status ?? "not_started") : null,
    fields: values,
  };
  const { data, error } = p.id
    ? await supabase.from("social_posts").update(row).eq("id", p.id).select("id").single()
    : await supabase
        .from("social_posts")
        .insert({ ...row, position: Date.now(), content_request_id: p.content_request_id ?? null })
        .select("id")
        .single();
  if (error) {
    console.error("savePost failed", error);
    if (error.code === "23505") return { ok: false, error: "That design request is already linked to another entry." };
    if (error.code === "P0001") return { ok: false, error: error.message };
    return { ok: false, error: "We couldn't save the entry. Please try again." };
  }
  refresh();
  return { ok: true, id: data.id };
}

// Drag and drop: onto a day (and, in the week's time view, a time), or back
// to the ideas list (date null).
// A cancelled post can be reopened on the new date (owner, Dec 17): reopenAs.
export async function movePost(
  id: string,
  date: string | null,
  time?: string | null,
  reopenAs?: "placeholder" | "planned",
): Promise<Result> {
  await requireStaff();
  if (
    !z.uuid().safeParse(id).success ||
    (date !== null && !DATE.test(date)) ||
    (time && !TIME.test(time)) ||
    (reopenAs !== undefined && !["placeholder", "planned"].includes(reopenAs))
  )
    return { ok: false, error: "We couldn't move the entry." };
  const supabase = await createClient();
  const { data: post } = await supabase
    .from("social_posts")
    .select("status, fields, content_request_id")
    .eq("id", id)
    .maybeSingle();
  if (!post) return { ok: false, error: "This entry no longer exists. Please refresh the page." };
  // An idea goes on the calendar only once it has a Campaign (owner, Dec 16).
  if (date !== null && isEmptyValue((post.fields as Record<string, FieldValue> | null)?.[COLOR_FIELD]))
    return { ok: false, error: "Please choose a Campaign first." };
  const dateGap = await contentDateGap(supabase, post.content_request_id, date);
  if (dateGap) return { ok: false, error: dateGap };
  const update =
    date === null
      ? { status: "idea" as const, publish_date: null, position: Date.now() }
      : {
          status:
            post.status === "cancelled" && reopenAs
              ? reopenAs
              : post.status === "idea"
                ? ("planned" as const)
                : post.status,
          publish_date: date,
          ...(time !== undefined ? { publish_time: time } : {}),
        };
  const { error } = await supabase.from("social_posts").update(update).eq("id", id);
  if (error) {
    console.error("movePost failed", error);
    return {
      ok: false,
      error: error.code === "P0001" ? error.message : "We couldn't move the entry. Please try again.",
    };
  }
  refresh();
  return { ok: true };
}

// Scheduled, Published and Cancelled posts are read-only (owner, Dec 17): only
// their status (and post links once published) can change.
const isFrozen = (status: string | null | undefined) =>
  status === "scheduled" || status === "published" || status === "cancelled";
const FROZEN_ERROR = "This entry is read-only. Set its status back to Planned or Placeholder to edit it.";

// The ticks on the calendar (owner, Dec 16): Scheduled (queued in the
// scheduling tool), then Published; unticking steps back.
// Also the status chips on a post's details (owner, Dec 17): any status but Idea.
export async function setQuickStatus(
  id: string,
  status: "placeholder" | "planned" | "scheduled" | "published" | "cancelled",
): Promise<Result> {
  await requireStaff();
  if (
    !z.uuid().safeParse(id).success ||
    !["placeholder", "planned", "scheduled", "published", "cancelled"].includes(status)
  )
    return { ok: false, error: "Entry not found." };
  const supabase = await createClient();
  const { data: post } = await supabase.from("social_posts").select("status").eq("id", id).maybeSingle();
  if (!post || post.status === "idea") return { ok: false, error: "Only entries on the calendar can be scheduled." };
  const { error } = await supabase.from("social_posts").update({ status }).eq("id", id);
  if (error?.code === "P0001") return { ok: false, error: error.message };
  if (error) return { ok: false, error: "We couldn't save that. Please try again." };
  refresh();
  return { ok: true };
}

// One approval, saved from the post details (owner, Dec 17): an option of the
// approval field, or null to clear it. Go without approval needs a note; a
// post already Scheduled or Published keeps an approval that allows it.
export async function setApproval(id: string, kind: ApprovalKind, value: string | null, note: string): Promise<Result> {
  await requireStaff();
  const a = APPROVALS.find((x) => x.kind === kind);
  if (!z.uuid().safeParse(id).success || !a) return { ok: false, error: "Entry not found." };
  const supabase = await createClient();
  const [{ data: post }, { data: field }] = await Promise.all([
    supabase.from("social_posts").select("status, fields").eq("id", id).maybeSingle(),
    supabase.from("social_fields").select("options, allow_na").eq("key", a.key).maybeSingle(),
  ]);
  if (!post) return { ok: false, error: "This entry no longer exists. Please refresh the page." };
  if (
    value !== null &&
    !((field?.options ?? []) as string[]).includes(value) &&
    !(value === NOT_APPLICABLE && field?.allow_na)
  )
    return { ok: false, error: "That option is no longer available. Please refresh the page." };
  const clean = value === GO_WITHOUT ? note.trim() : "";
  if (value === GO_WITHOUT && !clean)
    return { ok: false, error: `Please add a note on why ${a.short} is Go without approval.` };
  if (clean.length > 500) return { ok: false, error: "Please keep the note under 500 characters." };
  if (isFrozen(post.status)) return { ok: false, error: FROZEN_ERROR };
  const fields = { ...((post.fields ?? {}) as Record<string, FieldValue>) };
  if (value === null) delete fields[a.key];
  else fields[a.key] = value;
  const { error } = await supabase
    .from("social_posts")
    .update(kind === "bu" ? { fields, bu_approval_note: clean || null } : { fields, lead_approval_note: clean || null })
    .eq("id", id);
  if (error) return { ok: false, error: "We couldn't save that. Please try again." };
  refresh();
  return { ok: true };
}

// Artwork Copy Status or SocMed Copy Status (owner, Dec 17), saved from the
// post details: an option of the field, or null to clear it.
export async function setCopyStatus(
  id: string,
  value: string | null,
  key: typeof COPY_FIELD | typeof SOCMED_FIELD = COPY_FIELD,
): Promise<Result> {
  await requireStaff();
  if (!z.uuid().safeParse(id).success || (key !== COPY_FIELD && key !== SOCMED_FIELD))
    return { ok: false, error: "Entry not found." };
  const supabase = await createClient();
  const [{ data: post }, { data: field }] = await Promise.all([
    supabase.from("social_posts").select("status, fields").eq("id", id).maybeSingle(),
    supabase.from("social_fields").select("options").eq("key", key).maybeSingle(),
  ]);
  if (!post) return { ok: false, error: "This entry no longer exists. Please refresh the page." };
  if (value !== null && !((field?.options ?? []) as string[]).includes(value))
    return { ok: false, error: "That option is no longer available. Please refresh the page." };
  // Like the approvals: a Scheduled / Published post keeps its approved copy.
  if (isFrozen(post.status)) return { ok: false, error: FROZEN_ERROR };
  const fields = { ...((post.fields ?? {}) as Record<string, FieldValue>) };
  if (value === null) delete fields[key];
  else fields[key] = value;
  const { error } = await supabase.from("social_posts").update({ fields }).eq("id", id);
  if (error) return { ok: false, error: "We couldn't save that. Please try again." };
  refresh();
  return { ok: true };
}

// One platform's post link, saved from the post details (owner, Dec 17).
// An empty link removes it.
export async function setPlatformLink(id: string, platform: string, link: string): Promise<Result> {
  await requireStaff();
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Entry not found." };
  const url = link.trim();
  if (url && (!URL_RE.test(url) || url.length > 500))
    return { ok: false, error: "The link must start with http:// or https://." };
  const supabase = await createClient();
  const { data: post } = await supabase
    .from("social_posts")
    .select("status, fields, platform_links")
    .eq("id", id)
    .maybeSingle();
  if (!post) return { ok: false, error: "This entry no longer exists. Please refresh the page." };
  if (post.status !== "published") return { ok: false, error: "Post links can be added once the entry is published." };
  if (!linkPlatforms((post.fields ?? {}) as Record<string, FieldValue>).includes(platform))
    return { ok: false, error: `${platform} isn't ticked under Platforms for this entry.` };
  const next = { ...((post.platform_links ?? {}) as Record<string, string>) };
  if (url) next[platform] = url;
  else delete next[platform];
  const { error } = await supabase.from("social_posts").update({ platform_links: next }).eq("id", id);
  if (error) return { ok: false, error: "We couldn't save the link. Please try again." };
  refresh();
  return { ok: true };
}

export async function deletePost(id: string): Promise<Result> {
  await requireStaff();
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Entry not found." };
  const supabase = await createClient();
  const { error } = await supabase.from("social_posts").delete().eq("id", id);
  if (error) {
    console.error("deletePost failed", error);
    return { ok: false, error: "We couldn't delete the entry. Please try again." };
  }
  refresh();
  return { ok: true };
}

// Finds a design request filed earlier by its Request ID, to link it to a
// post (saved with the post, owner Dec 16). One request per post.
export async function lookupRequest(
  code: string,
  postId: string | null,
): Promise<
  | {
      ok: true;
      id: string;
      design: PostDesign;
    }
  | { ok: false; error: string }
> {
  await requireStaff();
  const clean = code.trim().toUpperCase();
  if (!/^MDR-\d{2}-\d{4}$/.test(clean)) return { ok: false, error: "Please enter a Request ID like MDR-26-0001." };
  const supabase = await createClient();
  const { data: request } = await supabase
    .from("requests")
    .select(
      "id, request_code, title, status, link_to_output, link_to_output_2, link_to_output_3, link_label_1, link_label_2, link_label_3, request_designers(response, designer:designers(display_name))",
    )
    .eq("request_code", clean)
    .maybeSingle();
  if (!request) return { ok: false, error: `${clean} wasn't found.` };
  const { data: other } = await supabase
    .from("social_posts")
    .select("id, title")
    .eq("design_request_id", request.id)
    .maybeSingle();
  if (other && other.id !== postId) return { ok: false, error: `${clean} is already linked to "${other.title}".` };
  return {
    ok: true,
    id: request.id,
    design: {
      code: request.request_code,
      title: request.title,
      status: request.status,
      designers: designerNames(request.request_designers),
      links: outputLinks(request).map((l) => ({ label: l.label, url: l.url })),
    },
  };
}

// Content Hub link (owner, Dec 29): find a content request by its ID (MCR-…).
// Several entries can promote the same content.
export async function lookupContentRequest(
  code: string,
): Promise<{ ok: true; content: PostContent } | { ok: false; error: string }> {
  await requireStaff();
  const clean = code.trim().toUpperCase();
  if (!/^MCR-\d{2}-\d{4}$/.test(clean)) return { ok: false, error: "Please enter a content ID like MCR-26-0001." };
  const supabase = await createClient();
  const { data } = await supabase
    .from("content_requests")
    .select(CONTENT_LINK_COLUMNS)
    .eq("request_code", clean)
    .maybeSingle();
  if (!data) return { ok: false, error: `${clean} wasn't found.` };
  return { ok: true, content: toPostContent(data) };
}

// Links (code) or unlinks (null) a saved entry's content request straight
// from the entry details; the entry's date must be on or after its due date.
export async function setPostContent(
  postId: string,
  code: string | null,
): Promise<{ ok: true; content: PostContent | null } | { ok: false; error: string }> {
  await requireStaff();
  if (!z.uuid().safeParse(postId).success) return { ok: false, error: "We couldn't link the content." };
  let content: PostContent | null = null;
  if (code !== null) {
    const found = await lookupContentRequest(code);
    if (!found.ok) return found;
    content = found.content;
  }
  const supabase = await createClient();
  const { data: post } = await supabase.from("social_posts").select("publish_date").eq("id", postId).maybeSingle();
  if (!post) return { ok: false, error: "This entry no longer exists. Please refresh the page." };
  if (content) {
    const gap = await contentDateGap(supabase, content.id, post.publish_date);
    if (gap) return { ok: false, error: `${gap} Move the entry first.` };
  }
  const { error } = await supabase
    .from("social_posts")
    .update({ content_request_id: content?.id ?? null })
    .eq("id", postId);
  if (error) {
    console.error("setPostContent failed", error);
    return { ok: false, error: "We couldn't link the content. Please try again." };
  }
  refresh();
  return { ok: true, content };
}

// The month's theme above the calendar (owner, Dec 16). Empty clears it.
export async function saveTheme(month: string, theme: string): Promise<Result> {
  await requireStaff();
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return { ok: false, error: "We couldn't save the theme." };
  const text = theme.trim();
  if (text.length > 500) return { ok: false, error: "Please keep the theme under 500 characters." };
  const supabase = await createClient();
  const { error } = text
    ? await supabase.from("social_month_themes").upsert({ month, theme: text, updated_at: new Date().toISOString() })
    : await supabase.from("social_month_themes").delete().eq("month", month);
  if (error) {
    console.error("saveTheme failed", error);
    return { ok: false, error: "We couldn't save the theme. Please try again." };
  }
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
  allow_other: z.boolean(),
  depends_on: z.string().nullable(),
  option_parents: z.record(z.string(), z.string()),
  allow_na: z.boolean(),
  option_help: z.record(z.string(), z.string()),
  // Artwork Copy Status: options that allow a design request (owner, Dec 17).
  design_options: z.array(z.string()).optional(),
  // Options renamed in the editor (old → new), carried over to connected
  // fields and existing posts (owner, Dec 16).
  renames: z.record(z.string(), z.string()),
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

  const choice = f.field_type === "select" || f.field_type === "multi_select";
  const help_: Record<string, string> = {};
  if (choice)
    for (const o of options) {
      const text = (f.option_help[o] ?? "").trim();
      if (text.length > 300) return { ok: false, error: `Please keep the description of ${o} under 300 characters.` };
      if (text) help_[o] = text;
    }
  const dependsOn = choice && f.depends_on ? f.depends_on : null;
  const parents: Record<string, string> = {};
  if (dependsOn) for (const o of options) if (f.option_parents[o]) parents[o] = f.option_parents[o]!;

  const supabase = await createClient();
  // Tile fields keep their name, response type and visibility (owner, Dec 16).
  let locked: { label: string; field_type: string; active: boolean } | null = null;
  if (f.id) {
    const { data: current } = await supabase
      .from("social_fields")
      .select("key, label, field_type, active")
      .eq("id", f.id)
      .maybeSingle();
    if (current && isTileField(current.key)) locked = current;
    // The approval fields (owner, Dec 17): a visible dropdown keeping
    // "Approved" and "Go without approval" (also enforced in the database).
    if (current && isApprovalField(current.key)) {
      if (FIXED_APPROVAL_OPTIONS.some((o) => !options.includes(o) || f.renames[o]))
        return { ok: false, error: '"Approved" and "Go without approval" can\'t be removed or renamed.' };
      locked = { label, field_type: "select", active: true };
    }
    // Artwork Copy Status (owner, Dec 17): a visible dropdown; options editable.
    if (current && isCopyField(current.key)) locked = { label, field_type: "select", active: true };
    // SocMed Copy Status (owner, Dec 17): "Not started" and "Approved" stay.
    if (current && isSocmedField(current.key)) {
      if (FIXED_SOCMED_OPTIONS.some((o) => !options.includes(o) || f.renames[o]))
        return { ok: false, error: '"Not started" and "Approved" can\'t be removed or renamed.' };
      locked = { label, field_type: "select", active: true };
    }
  }
  const row = {
    label: locked?.label ?? label,
    help_text: help || null,
    field_type: (locked?.field_type ?? f.field_type) as FieldInput["field_type"],
    options,
    option_colors: colors,
    allow_other: choice && f.allow_other,
    depends_on: dependsOn,
    option_parents: parents,
    allow_na: f.allow_na,
    option_help: help_,
    design_options: (f.design_options ?? []).filter((o) => options.includes(o)),
    required: f.required,
    active: locked ? true : f.active,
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
  if (!error && f.id) {
    const renames = Object.entries(f.renames).filter(([from, to]) => from && to.trim() && from !== to.trim());
    if (renames.length) {
      const map = new Map(renames.map(([from, to]) => [from, to.trim()]));
      const { data: me } = await supabase.from("social_fields").select("key").eq("id", f.id).maybeSingle();
      if (me) await carryRenames(supabase, me.key, map);
    }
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

// A renamed option keeps its place in connected fields and in the posts that
// already use it.
async function carryRenames(supabase: Supabase, key: string, map: Map<string, string>) {
  const { data: children } = await supabase.from("social_fields").select("id, option_parents").eq("depends_on", key);
  for (const child of children ?? []) {
    const parents = (child.option_parents ?? {}) as Record<string, string>;
    const next = Object.fromEntries(Object.entries(parents).map(([o, p]) => [o, map.get(p) ?? p]));
    if (JSON.stringify(next) !== JSON.stringify(parents))
      await supabase.from("social_fields").update({ option_parents: next }).eq("id", child.id);
  }
  const { data: posts } = await supabase.from("social_posts").select("id, fields").not(`fields->${key}`, "is", null);
  for (const post of posts ?? []) {
    const fields = (post.fields ?? {}) as Record<string, FieldValue>;
    const v = fields[key];
    const next = Array.isArray(v) ? v.map((x) => map.get(x) ?? x) : typeof v === "string" ? (map.get(v) ?? v) : v;
    if (JSON.stringify(next) !== JSON.stringify(v))
      await supabase
        .from("social_posts")
        .update({ fields: { ...fields, [key]: next } })
        .eq("id", post.id);
  }
  // Company events use the Sub-campaign, Service and Industry lists too (Dec 23).
  const column =
    key === "sub_campaign"
      ? "event_kind"
      : key === "service"
        ? "event_services"
        : key === "industry"
          ? "event_industry"
          : null;
  if (!column) return;
  const { data: events } = await supabase
    .from("social_dates")
    .select("id, event_kind, event_services, event_industry")
    .not("event_type", "is", null);
  for (const e of events ?? []) {
    if (column === "event_services") {
      const next = (e.event_services ?? []).map((x) => map.get(x) ?? x);
      if (JSON.stringify(next) !== JSON.stringify(e.event_services ?? []))
        await supabase.from("social_dates").update({ event_services: next }).eq("id", e.id);
    } else {
      const v = e[column];
      if (v && map.has(v))
        await supabase
          .from("social_dates")
          .update(column === "event_kind" ? { event_kind: map.get(v)! } : { event_industry: map.get(v)! })
          .eq("id", e.id);
    }
  }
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
  category_id: z.uuid().nullable(),
  event_type: z.enum(["live", "online", "hybrid"]).nullable(),
  start_time: z.string().nullable(),
  end_time: z.string().nullable(),
  location: z.string(),
  tentative: z.boolean(),
  // Internal or External event (owner, Dec 17).
  audience: z.enum(["internal", "external"]).nullable().optional(),
  // Company event tags (owner, Dec 23).
  event_kind: z.string().max(120).nullable().optional(),
  event_services: z.array(z.string().max(120)).max(20).nullable().optional(),
  event_industry: z.string().max(120).nullable().optional(),
  // External events: participation (owner, Dec 23).
  event_participation: z.array(z.string().max(120)).max(10).nullable().optional(),
  event_sponsorship: z.string().max(200).nullable().optional(),
  event_attendee_count: z.number().int().min(0).max(10000).nullable().optional(),
  event_attendees: z.string().max(2000).nullable().optional(),
  event_awards: z.string().max(1000).nullable().optional(),
  event_speakers: z.string().max(1000).nullable().optional(),
  month: z.number().int().min(1).max(12),
  rule: z.enum(["date", "nth_weekday"]),
  day: z.number().int().min(1).max(31).nullable(),
  nth: z.number().int().min(-1).max(4).nullable(),
  weekday: z.number().int().min(0).max(6).nullable(),
  year: z.number().int().min(2000).max(2100).nullable(),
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
  if (d.rule === "date") {
    // Feb 29 is allowed (shown in leap years only).
    if (!d.day) return { ok: false, error: "Please choose the day." };
    const check = new Date(Date.UTC(d.year ?? 2024, d.month - 1, d.day));
    if (check.getUTCMonth() !== d.month - 1) return { ok: false, error: "That day doesn't exist in that month." };
  } else if (!d.nth || d.nth === 0 || d.weekday === null) {
    return { ok: false, error: "Please choose which weekday of the month." };
  }
  if (d.release_time && !TIME.test(d.release_time)) return { ok: false, error: "Please enter a valid time." };
  // Both tick boxes are optional (owner, Dec 16): the name still shows on the calendar.
  // Events are on one date, with an optional time and location (owner, Dec 16).
  if (d.event_type) {
    if (d.rule !== "date" || !d.year) return { ok: false, error: "Please choose the company event's date." };
    if ((d.start_time && !TIME.test(d.start_time)) || (d.end_time && !TIME.test(d.end_time)))
      return { ok: false, error: "Please enter valid times." };
    if (d.start_time && d.end_time && d.end_time < d.start_time)
      return { ok: false, error: "The end time must be after the start time." };
    if (d.location.trim().length > 200) return { ok: false, error: "Please keep the location under 200 characters." };
    // Type of event, service and (external) industry are required (owner, Dec 23).
    const gap = eventTagsGap({
      audience: d.audience ?? null,
      event_kind: d.event_kind ?? null,
      event_services: d.event_services ?? null,
      event_industry: d.event_industry ?? null,
      event_participation: d.event_participation ?? null,
    });
    if (gap) return { ok: false, error: gap };
  }
  if (!d.event_type && !d.category_id) return { ok: false, error: "Please choose a category." };
  const supabase = await createClient();
  const row = {
    title,
    // Events have no category and don't grey out the day (owner, Dec 16).
    category_id: d.event_type ? null : d.category_id,
    event_type: d.event_type,
    month: d.month,
    rule: d.rule,
    day: d.rule === "date" ? d.day : null,
    nth: d.rule === "nth_weekday" ? d.nth : null,
    weekday: d.rule === "nth_weekday" ? d.weekday : null,
    year: d.year,
    on_calendar: d.on_calendar,
    release_time: d.on_calendar ? d.release_time || null : null,
    blocked: d.event_type ? false : d.blocked,
    start_time: d.event_type ? d.start_time || null : null,
    end_time: d.event_type ? d.end_time || null : null,
    location: d.event_type ? d.location.trim() || null : null,
    tentative: d.event_type ? d.tentative : false,
    audience: d.event_type ? (d.audience ?? null) : null,
    event_kind: d.event_type ? d.event_kind?.trim() || null : null,
    event_services: d.event_type ? [...new Set((d.event_services ?? []).map((x) => x.trim()))] : null,
    event_industry: d.event_type && d.audience === "external" ? d.event_industry?.trim() || null : null,
    // Participation and its optional details: external events only; the
    // details only with Sponsor / Attendee ticked.
    ...(() => {
      const ext = !!d.event_type && d.audience === "external";
      const parts = ext ? [...new Set((d.event_participation ?? []).map((x) => x.trim()))] : [];
      return {
        event_participation: ext ? parts : null,
        event_sponsorship: ext && parts.includes("Sponsor") ? d.event_sponsorship?.trim() || null : null,
        event_attendee_count: ext && parts.includes("Attendee") ? (d.event_attendee_count ?? null) : null,
        event_attendees: ext && parts.includes("Attendee") ? d.event_attendees?.trim() || null : null,
        event_awards: ext && parts.includes(AWARDEE) ? d.event_awards?.trim() || null : null,
        event_speakers: ext && parts.includes("Speaker") ? d.event_speakers?.trim() || null : null,
      };
    })(),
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

// Settings: date categories (Holiday, Awareness day, Birthday, ...) -------------

export async function saveCategory(input: { id?: string; name: string; color: string }): Promise<Result> {
  await requireStaff();
  const name = input.name.trim();
  if (!name || name.length > 60) return { ok: false, error: "Please give the category a name (up to 60 characters)." };
  if (!OPTION_COLORS.includes(input.color)) return { ok: false, error: "Please pick a colour." };
  if (input.id && !z.uuid().safeParse(input.id).success) return { ok: false, error: "Category not found." };
  const supabase = await createClient();
  const { error } = input.id
    ? await supabase.from("social_date_categories").update({ name, color: input.color }).eq("id", input.id)
    : await supabase.from("social_date_categories").insert({ name, color: input.color, sort_order: Date.now() % 1e9 });
  if (error) {
    if (error.code === "23505") return { ok: false, error: `There's already a category called ${name}.` };
    return { ok: false, error: "We couldn't save the category. Please try again." };
  }
  refresh();
  return { ok: true };
}

export async function deleteCategory(id: string): Promise<Result> {
  await requireStaff();
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Category not found." };
  const supabase = await createClient();
  const { error } = await supabase.from("social_date_categories").delete().eq("id", id);
  if (error) {
    if (error.code === "23503")
      return { ok: false, error: "Some dates use this category. Move them to another first." };
    return { ok: false, error: "We couldn't delete the category. Please try again." };
  }
  refresh();
  return { ok: true };
}

// Key dates: types of internal company events (owner, Dec 23). A rename
// carries over to the internal events using it; deleting keeps their answer.
export async function saveInternalEventType(input: { id?: string; name: string }): Promise<Result> {
  await requireStaff();
  const name = input.name.trim();
  if (!name || name.length > 60) return { ok: false, error: "Please give the type a name (up to 60 characters)." };
  if (input.id && !z.uuid().safeParse(input.id).success) return { ok: false, error: "Type not found." };
  const supabase = await createClient();
  let old: string | null = null;
  if (input.id) {
    const { data } = await supabase.from("social_internal_event_types").select("name").eq("id", input.id).maybeSingle();
    old = data?.name ?? null;
  }
  const { error } = input.id
    ? await supabase.from("social_internal_event_types").update({ name }).eq("id", input.id)
    : await supabase.from("social_internal_event_types").insert({ name, sort_order: Date.now() % 1e9 });
  if (error) {
    if (error.code === "23505") return { ok: false, error: `There's already a type called ${name}.` };
    return { ok: false, error: "We couldn't save the type. Please try again." };
  }
  if (old && old !== name)
    await supabase
      .from("social_dates")
      .update({ event_kind: name })
      .eq("audience", "internal")
      .eq("event_kind", old)
      .not("event_type", "is", null);
  refresh();
  return { ok: true };
}

export async function deleteInternalEventType(id: string): Promise<Result> {
  await requireStaff();
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Type not found." };
  const supabase = await createClient();
  const { error } = await supabase.from("social_internal_event_types").delete().eq("id", id);
  if (error) return { ok: false, error: "We couldn't delete the type. Please try again." };
  refresh();
  return { ok: true };
}

// Settings: who gets which reminder emails (owner, Dec 16). Topics can grow.
export async function setSubscription(userId: string, topic: PlannerTopic, on: boolean): Promise<Result> {
  await requireStaff();
  if (!z.uuid().safeParse(userId).success || !PLANNER_TOPICS.some((t) => t.topic === topic))
    return { ok: false, error: "We couldn't save that." };
  const supabase = await createClient();
  const { error } = on
    ? await supabase.from("notification_subscriptions").upsert({ user_id: userId, topic })
    : await supabase.from("notification_subscriptions").delete().eq("user_id", userId).eq("topic", topic);
  if (error) {
    console.error("setSubscription failed", error);
    return { ok: false, error: "We couldn't save that. Please try again." };
  }
  refresh();
  return { ok: true };
}

// Delete a post-form field nobody has answered (owner, Dec 16). Fields with
// answers, tile fields and fields others follow can only be hidden.
export async function deleteField(id: string): Promise<Result> {
  await requireStaff();
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Field not found." };
  const supabase = await createClient();
  const { data: field } = await supabase.from("social_fields").select("key, label").eq("id", id).maybeSingle();
  if (!field) return { ok: false, error: "Field not found." };
  if (isTileField(field.key))
    return { ok: false, error: `${field.label} is shown on the calendar, so it can't be deleted.` };
  if (isSystemField(field.key))
    return { ok: false, error: `The planner depends on ${field.label}, so it can't be deleted.` };
  const [{ count: used }, { count: children }] = await Promise.all([
    supabase.from("social_posts").select("id", { count: "exact", head: true }).not(`fields->${field.key}`, "is", null),
    supabase.from("social_fields").select("id", { count: "exact", head: true }).eq("depends_on", field.key),
  ]);
  if (used)
    return {
      ok: false,
      error: `${used} ${used === 1 ? "entry has" : "entries have"} an answer for ${field.label}. Hide it instead so those answers stay.`,
    };
  if (children) return { ok: false, error: `Another field's options follow ${field.label}. Disconnect it first.` };
  const { error } = await supabase.from("social_fields").delete().eq("id", id);
  if (error) {
    console.error("deleteField failed", error);
    return { ok: false, error: "We couldn't delete the field. Please try again." };
  }
  refresh();
  return { ok: true };
}

// Delete several ideas at once (owner, Dec 16). Only ideas: posts on the
// calendar are deleted one by one from their form.
export async function deleteIdeas(ids: string[]): Promise<Result> {
  await requireStaff();
  if (!z.array(z.uuid()).min(1).max(500).safeParse(ids).success) return { ok: false, error: "Nothing to delete." };
  const supabase = await createClient();
  const { error } = await supabase.from("social_posts").delete().in("id", ids).eq("status", "idea");
  if (error) {
    console.error("deleteIdeas failed", error);
    return { ok: false, error: "We couldn't delete the ideas. Please try again." };
  }
  refresh();
  return { ok: true };
}

// Drag an event to another day (owner, Dec 17), after the calendar's confirm.
export async function moveEvent(id: string, date: string): Promise<Result> {
  await requireStaff();
  if (!z.uuid().safeParse(id).success || !DATE.test(date))
    return { ok: false, error: "We couldn't move the company event." };
  const supabase = await createClient();
  const { data: event } = await supabase.from("social_dates").select("event_type").eq("id", id).maybeSingle();
  if (!event?.event_type) return { ok: false, error: "Only events can be moved." };
  const { error } = await supabase
    .from("social_dates")
    .update({
      rule: "date",
      year: Number(date.slice(0, 4)),
      month: Number(date.slice(5, 7)),
      day: Number(date.slice(8, 10)),
    })
    .eq("id", id);
  if (error) {
    console.error("moveEvent failed", error);
    return { ok: false, error: "We couldn't move the company event. Please try again." };
  }
  refresh();
  return { ok: true };
}

// Search across every post, ideas included (owner, Dec 17): the calendar
// filters what's loaded; this finds matches in other months. The first word
// narrows the read (title, any field answer or the Request ID); every word must
// then match the same text the calendar searches.
export async function searchPosts(q: string): Promise<PlannerPost[]> {
  await requireStaff();
  const words = searchWords(q.slice(0, 100));
  if (!words.length) return [];
  // Characters with a meaning in the filter syntax are dropped from the read.
  // Words only found in the status or the date (e.g. "planned", "dec", "17")
  // don't narrow the read; the longest other word does (or none: read all).
  const loose =
    /^(idea|placeholder|planned|scheduled|published|cancelled|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|mon|tue|wed|thu|fri|sat|sun)/;
  const first = words
    .map((w) => w.replace(/[,()*%\\:."']/g, ""))
    .filter((w) => w.length > 1 && !loose.test(w) && !/^\d{1,2}(\/\d{1,2})?$/.test(w))
    .reduce((a, b) => (b.length > a.length ? b : a), "");
  const supabase = await createClient();
  const [fields, { data: requests }] = await Promise.all([
    activeFields(supabase),
    first
      ? supabase.from("requests").select("id").ilike("request_code", `%${first}%`).limit(50)
      : Promise.resolve({ data: [] as { id: string }[] }),
  ]);
  let query = supabase.from("social_posts").select(POST_COLUMNS).limit(300);
  if (first) {
    const ors = [`title.ilike.%${first}%`, ...fields.map((f) => `fields->>${f.key}.ilike.%${first}%`)];
    if (requests?.length) ors.push(`design_request_id.in.(${requests.map((r) => r.id).join(",")})`);
    query = query.or(ors.join(","));
  }
  const { data, error } = await query;
  if (error) {
    console.error("searchPosts failed", error);
    return [];
  }
  const found = (data ?? []).map(toPost).filter((p) => matchesSearch(p, words));
  // Upcoming first, then past (latest first), then ideas.
  const today = new Date().toISOString().slice(0, 10);
  const rank = (p: PlannerPost) => (!p.publish_date ? 2 : p.publish_date >= today ? 0 : 1);
  return found
    .sort((a, b) => {
      const r = rank(a) - rank(b);
      if (r) return r;
      if (!a.publish_date || !b.publish_date) return 0;
      return rank(a) === 0
        ? a.publish_date.localeCompare(b.publish_date)
        : b.publish_date.localeCompare(a.publish_date);
    })
    .slice(0, 30);
}
