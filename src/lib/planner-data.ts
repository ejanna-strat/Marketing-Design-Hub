import "server-only";
import { outputLinks } from "@/lib/links";
import {
  type FieldValue,
  PLANNER_FIELD_COLUMNS,
  type PlannerField,
  type PlannerPost,
  type PostStatus,
  type SocialDate,
  toPlannerField,
} from "@/lib/planner";
import type { createClient } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof createClient>>;

// Posts with their linked design request (one per post, owner Dec 16).
export const POST_COLUMNS =
  "id, title, status, publish_date, publish_time, fields, position, content_finalized, published_links, created_at, request:requests!social_posts_design_request_id_fkey(request_code, title, status, link_to_output, link_to_output_2, link_to_output_3, link_label_1, link_label_2, link_label_3)";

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
  created_at: string;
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
  } | null;
};

export function toPost(r: Row): PlannerPost {
  const { request, ...rest } = r;
  return {
    ...rest,
    fields: (r.fields ?? {}) as Record<string, FieldValue>,
    design: request
      ? {
          code: request.request_code,
          title: request.title,
          status: request.status,
          links: outputLinks(request).map((l) => ({ label: l.label, url: l.url })),
        }
      : null,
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
    .select("id, title, kind, month, day, on_calendar, release_time, blocked, note")
    .order("month")
    .order("day");
  if (error) throw new Error(error.message);
  return (data ?? []).map((d) => ({ ...d, kind: d.kind as SocialDate["kind"] }));
}
