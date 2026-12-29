import { toWording, type Wording } from "@/lib/content-fields";
import type { createClient } from "@/lib/supabase/server";
import {
  type AbmRecord,
  type ContentItem,
  type ContentStage,
  type FormListKey,
  type ContentQuestion,
  ITEM_COLUMNS,
  type Stakeholder,
} from "@/lib/content";

type Supabase = Awaited<ReturnType<typeof createClient>>;

const toItem = (r: Record<string, unknown>) => r as unknown as ContentItem;

// The editable file link is for Marketing only (owner, Dec 29): left out of
// what's sent to anyone else's browser, and not shown to them.
export const forViewer = (item: ContentItem, isStaff: boolean): ContentItem =>
  isStaff ? item : { ...item, editable_link: null };

// stage "archived" (owner, Dec 29): every archived item; the other stages leave them out.
export async function loadItems(supabase: Supabase, stage: ContentStage | "archived"): Promise<ContentItem[]> {
  let q = supabase.from("content_items").select(ITEM_COLUMNS);
  q = stage === "archived" ? q.not("archived_at", "is", null) : q.eq("stage", stage).is("archived_at", null);
  const { data, error } = await q
    .order("published_on", { ascending: false, nullsFirst: false })
    .order("title")
    .limit(5000);
  if (error) throw new Error(error.message);
  return (data ?? []).map(toItem);
}

export async function loadItem(supabase: Supabase, id: string): Promise<ContentItem | null> {
  const { data } = await supabase.from("content_items").select(ITEM_COLUMNS).eq("id", id).maybeSingle();
  return data ? toItem(data) : null;
}

export async function loadAbm(supabase: Supabase, itemId: string): Promise<AbmRecord[]> {
  const { data, error } = await supabase
    .from("content_abm_records")
    .select("id, item_id, account, stakeholders, channels, used_on, sent_by, notes, created_by, created_at")
    .eq("item_id", itemId)
    .order("used_on", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => ({
    ...r,
    stakeholders: (Array.isArray(r.stakeholders) ? r.stakeholders : []) as Stakeholder[],
    channels: r.channels as AbmRecord["channels"],
  }));
}

export type ContentLists = {
  services: string[];
  industries: string[];
  assetTypes: string[];
  // Suggestions: the planner's Campaign list plus values already used.
  campaigns: string[];
  clients: string[];
  partners: string[];
  formats: string[];
  events: string[];
  awards: string[];
  accounts: string[];
};

// Service and Industry are the planner's lists (owner, Dec 28: one list each).
export async function loadLists(supabase: Supabase): Promise<ContentLists> {
  const [{ data: fields }, { data: types }, { data: used }, { data: accounts }] = await Promise.all([
    supabase.from("social_fields").select("key, options").in("key", ["service", "industry", "campaign"]),
    supabase.from("content_asset_types").select("name").eq("active", true).order("sort_order").order("name"),
    supabase.from("content_items").select("campaign, client, partner, format, event_name, award_name").limit(5000),
    // The Account list (owner, Dec 29): edited in Hub settings → Account-Based Marketing.
    supabase
      .from("content_form_options")
      .select("value")
      .eq("list_key", "abm_account")
      .eq("active", true)
      .order("sort_order")
      .order("value"),
  ]);
  const opts = (key: string) => {
    const v = fields?.find((f) => f.key === key)?.options;
    return Array.isArray(v) ? (v as string[]) : [];
  };
  const distinct = (values: (string | null | undefined)[], start: string[] = []) =>
    [...new Set([...start, ...values.filter((v): v is string => !!v && !!v.trim())])].sort((a, b) =>
      a.localeCompare(b),
    );
  const rows = used ?? [];
  return {
    services: opts("service"),
    industries: opts("industry"),
    assetTypes: (types ?? []).map((t) => t.name),
    campaigns: distinct(
      rows.map((r) => r.campaign),
      opts("campaign"),
    ),
    clients: distinct(rows.map((r) => r.client)),
    partners: distinct(rows.map((r) => r.partner)),
    formats: distinct(rows.map((r) => r.format)),
    events: distinct(rows.map((r) => r.event_name)),
    awards: distinct(rows.map((r) => r.award_name)),
    accounts: (accounts ?? []).map((a) => a.value),
  };
}

export type ContentSettings = {
  revision_limit: number | null;
  show_hidden_to_all: boolean;
  show_abm_section: boolean;
  // Working days a review waits before the Marketing Lead can approve (owner, Dec 29).
  lead_bypass_days: number;
};

export async function loadSettings(supabase: Supabase): Promise<ContentSettings> {
  const { data } = await supabase
    .from("content_settings")
    .select("revision_limit, show_hidden_to_all, show_abm_section, lead_bypass_days")
    .eq("id", 1)
    .maybeSingle();
  return {
    revision_limit: data?.revision_limit ?? null,
    show_hidden_to_all: data?.show_hidden_to_all ?? false,
    show_abm_section: data?.show_abm_section ?? true,
    lead_bypass_days: data?.lead_bypass_days ?? 3,
  };
}

// The request form's choice lists (Hub settings → Request form).
export type FormOption = { id: string; list_key: FormListKey; value: string; active: boolean };
export async function loadFormOptions(supabase: Supabase, all = false): Promise<FormOption[]> {
  let q = supabase
    .from("content_form_options")
    .select("id, list_key, value, active")
    .order("sort_order")
    .order("value");
  if (!all) q = q.eq("active", true);
  const { data } = await q;
  return (data ?? []) as FormOption[];
}
export const optionValues = (options: FormOption[], key: FormListKey) =>
  options.filter((o) => o.list_key === key && o.active).map((o) => o.value);

// The ABM questions, in order (owner, Dec 29). `all` includes hidden ones.
export async function loadAbmQuestions(supabase: Supabase, all = false): Promise<ContentQuestion[]> {
  let q = supabase
    .from("content_form_questions")
    .select("id, label, help_text, field_type, options, allow_other, required, active")
    .eq("section", "abm")
    .order("sort_order")
    .order("created_at");
  if (!all) q = q.eq("active", true);
  const { data } = await q;
  return (data ?? []).map((x) => ({
    ...x,
    field_type: x.field_type as ContentQuestion["field_type"],
    options: Array.isArray(x.options) ? (x.options as string[]) : [],
  }));
}

// The request form's wording (owner, Dec 29): defaults plus Hub settings' changes.
export async function loadWording(supabase: Supabase): Promise<Wording> {
  const { data } = await supabase.from("content_fixed_fields").select("key, label, help_text");
  return toWording(data ?? []);
}
