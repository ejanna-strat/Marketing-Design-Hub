import "server-only";
import { outputLinks } from "@/lib/links";
import {
  type FieldValue,
  PLANNER_FIELD_COLUMNS,
  type PlannerField,
  type PlannerPost,
  type PostContent,
  type DateCategory,
  designerNames,
  type PostStatus,
  type SocialDate,
  toPlannerField,
} from "@/lib/planner";
import type { createClient } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof createClient>>;

// Posts with their linked design request (one per post, owner Dec 16).
export const POST_COLUMNS =
  "id, title, status, publish_date, publish_time, fields, position, content_finalized, published_links, platform_links, bu_approval_note, lead_approval_note, created_at, design_request_id, design_template, design_links, template_status, request:requests!social_posts_design_request_id_fkey(request_code, title, status, link_to_output, link_to_output_2, link_to_output_3, link_label_1, link_label_2, link_label_3, request_designers(response, designer:designers(display_name))), content:content_requests!social_posts_content_request_id_fkey(id, request_code, title, status, due_date, needed_by, final_link)";

type Row = {
  id: string;
  title: string;
  status: PostStatus;
  publish_date: string | null;
  publish_time: string | null;
  fields: unknown;
  position: number;
  content_finalized: boolean;
  published_links: string[];
  platform_links: unknown;
  bu_approval_note: string | null;
  lead_approval_note: string | null;
  created_at: string;
  design_request_id: string | null;
  design_template: boolean;
  design_links: string[];
  template_status: string | null;
  request: {
    request_code: string;
    title: string;
    status: string;
    link_to_output: string | null;
    link_to_output_2: string | null;
    link_to_output_3: string | null;
    link_label_1: string | null;
    link_label_2: string | null;
    link_label_3: string | null;
    request_designers: { response: string; designer: { display_name: string } | null }[];
  } | null;
  content: ContentRow | null;
};

export type ContentRow = {
  id: string;
  request_code: string | null;
  title: string | null;
  status: string;
  due_date: string | null;
  needed_by: string | null;
  final_link: string | null;
};
export const CONTENT_LINK_COLUMNS = "id, request_code, title, status, due_date, needed_by, final_link";

export const toPostContent = (c: ContentRow): PostContent => ({
  id: c.id,
  code: c.request_code ?? "",
  title: c.title ?? c.request_code ?? "",
  status: c.status,
  due: c.due_date ?? c.needed_by,
  final_link: c.final_link,
});

export function toPost(r: Row): PlannerPost {
  const { request, content, ...rest } = r;
  return {
    ...rest,
    fields: (r.fields ?? {}) as Record<string, FieldValue>,
    platform_links: (r.platform_links ?? {}) as Record<string, string>,
    template_status: r.template_status as PlannerPost["template_status"],
    design: request
      ? {
          code: request.request_code,
          title: request.title,
          status: request.status,
          designers: designerNames(request.request_designers),
          links: outputLinks(request).map((l) => ({ label: l.label, url: l.url })),
        }
      : null,
    content: content ? toPostContent(content) : null,
  };
}

export async function loadFields(supabase: Supabase, all = false): Promise<PlannerField[]> {
  let q = supabase.from("social_fields").select(PLANNER_FIELD_COLUMNS).order("sort_order");
  if (!all) q = q.eq("active", true);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data ?? []).map(toPlannerField);
}

export async function loadDates(supabase: Supabase): Promise<SocialDate[]> {
  const { data, error } = await supabase
    .from("social_dates")
    .select(
      "id, title, month, day, rule, nth, weekday, year, event_type, event_kind, event_services, event_industry, event_participation, event_sponsorship, event_attendee_count, event_attendees, event_awards, event_speakers, start_time, end_time, location, tentative, audience, on_calendar, release_time, blocked, note, category:social_date_categories(id, name, color)",
    )
    .order("month")
    .order("day");
  if (error) throw new Error(error.message);
  return (data ?? []).map((d) => ({
    ...d,
    rule: d.rule as SocialDate["rule"],
    event_type: d.event_type as SocialDate["event_type"],
    audience: d.audience as SocialDate["audience"],
    category: d.category ?? null,
  }));
}

// Types of internal company events (owner, Dec 23), in order.
export async function loadInternalEventTypes(supabase: Supabase): Promise<{ id: string; name: string }[]> {
  const { data, error } = await supabase
    .from("social_internal_event_types")
    .select("id, name")
    .order("sort_order")
    .order("name");
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function loadCategories(supabase: Supabase): Promise<DateCategory[]> {
  const { data, error } = await supabase
    .from("social_date_categories")
    .select("id, name, color")
    .order("sort_order")
    .order("name");
  if (error) throw new Error(error.message);
  return data ?? [];
}
