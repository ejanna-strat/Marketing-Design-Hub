import { format, parseISO } from "date-fns";
import { LinkifiedText } from "@/components/LinkifiedText";
import {
  CONTENT_STATUS_LABELS,
  type ContentFeedback,
  type ContentQuestion,
  type ContentRequest,
  LOG_LABELS,
  REQUEST_COLUMNS,
  type Reviewer,
} from "@/lib/content";
import { loadAbmQuestions } from "@/lib/content-data";
import { outputLinks } from "@/lib/links";
import type { createClient } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export type LogEntry = {
  id: string;
  action: string;
  from_value: string | null;
  to_value: string | null;
  created_at: string;
  actor: string | null;
};

// The linked Creative Hub design request (owner, Dec 29): its designers and output links too.
export type DesignInfo = {
  request_code: string;
  status: string;
  title: string;
  designers: string[];
  links: { url: string; label: string }[];
};

export type RequestView = {
  req: ContentRequest;
  team: string | null;
  design: DesignInfo | null;
  log: LogEntry[];
  feedback: ContentFeedback[];
  // ABM question labels, hidden ones included, for the answers saved.
  abmQuestions: ContentQuestion[];
};

// Everything a content request page shows (owner, Dec 29).
export async function loadRequestView(supabase: Supabase, code: string): Promise<RequestView | null> {
  const { data } = await supabase
    .from("content_requests")
    .select(REQUEST_COLUMNS)
    .eq("request_code", code)
    .maybeSingle();
  if (!data) return null;
  const req = { ...data, reviewers: (data.reviewers ?? []) as Reviewer[] } as unknown as ContentRequest;
  const [{ data: team }, { data: design }, { data: log }, { data: feedback }, abmQuestions] = await Promise.all([
    req.team_id
      ? supabase.from("teams").select("name").eq("id", req.team_id).maybeSingle()
      : Promise.resolve({ data: null }),
    req.design_request_id
      ? supabase
          .from("requests")
          .select(
            "request_code, status, title, link_to_output, link_to_output_2, link_to_output_3, link_label_1, link_label_2, link_label_3, request_designers(response, designer:designers(display_name))",
          )
          .eq("id", req.design_request_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    supabase
      .from("content_request_log")
      .select("id, action, from_value, to_value, created_at, actor:profiles(full_name)")
      .eq("request_id", req.id)
      .order("created_at", { ascending: false }),
    req.library_item_id
      ? supabase
          .from("content_feedback")
          .select("id, user_id, content_rating, design_rating, process_rating, comments, created_at")
          .eq("item_id", req.library_item_id)
      : Promise.resolve({ data: [] }),
    req.is_abm ? loadAbmQuestions(supabase, true) : Promise.resolve([] as ContentQuestion[]),
  ]);
  return {
    req,
    team: team?.name ?? null,
    design: design
      ? {
          request_code: design.request_code,
          status: design.status,
          title: design.title,
          designers: (design.request_designers ?? []).flatMap((d) =>
            d.designer?.display_name
              ? [`${d.designer.display_name}${d.response === "accepted" ? "" : " (not accepted yet)"}`]
              : [],
          ),
          links: outputLinks(design).map((l) => ({ url: l.url, label: l.label })),
        }
      : null,
    log: (log ?? []).map((l) => ({ ...l, actor: l.actor?.full_name ?? null })),
    feedback: (feedback ?? []) as ContentFeedback[],
    abmQuestions,
  };
}

const na = (v: string | null) => (v === "N/A" ? "Not applicable" : v);
const day = (v: string | null) => (v ? format(parseISO(v), "MMM d, yyyy") : "—");

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border bg-background">
      <h2 className="border-b px-4 py-3 text-base font-semibold">{title}</h2>
      <dl className="divide-y px-4">{children}</dl>
    </section>
  );
}

export function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 py-2.5 sm:grid-cols-[13rem_1fr] sm:gap-3">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-sm break-words whitespace-pre-line">{children ?? "—"}</dd>
    </div>
  );
}

// General information, Request specification and Approval (owner, Dec 29:
// sections instead of one long list).
export function RequestSections({ view }: { view: RequestView }) {
  const r = view.req;
  return (
    <>
      <Section title="General information">
        <Row label="Requested by">{`${r.requester_name} (${r.requester_email})`}</Row>
        <Row label="Business Unit">{view.team ?? "—"}</Row>
        <Row label="Requested on">{day(r.created_at)}</Row>
        <Row label="Needed by">{day(r.needed_by)}</Row>
        <Row label="Request Title">{r.title ?? "—"}</Row>
        {r.campaign && <Row label="Campaign">{[r.campaign, r.sub_campaign].filter(Boolean).join(" › ")}</Row>}
        {r.campaign_notes && <Row label="Campaign remarks">{r.campaign_notes}</Row>}
        {r.is_deal !== null && (
          <Row label="Associated with a deal">
            {r.is_deal ? `Yes: ${r.deal_name} (₱${(r.deal_size ?? 0).toLocaleString("en-PH")})` : "No"}
          </Row>
        )}
      </Section>
      <Section title="Request specification">
        <Row label="Asset type">{r.asset_type ?? r.request_type ?? "—"}</Row>
        <Row label="Purpose and objective">{r.objectives}</Row>
        <Row label="Target audience">{r.audience}</Row>
        {r.industry && <Row label="Industry">{na(r.industry)}</Row>}
        {r.services.length > 0 && <Row label="Service">{r.services.map((x) => na(x)).join(", ")}</Row>}
        <Row label="Channel/s">{r.channels.join(", ")}</Row>
        <Row label="Format of the draft">{r.draft_format}</Row>
        <Row label="Word or character count">{r.word_count}</Row>
        <Row label="Link to draft">
          <LinkifiedText text={r.draft_link} />
        </Row>
        <Row label="Link to template">
          <LinkifiedText text={r.template_link} />
        </Row>
        <Row label="Content peg or references">
          <LinkifiedText text={r.content_references} />
        </Row>
        <Row label="Mandatories, dos and don'ts">{r.mandatories}</Row>
        <Row label="Additional notes">
          <LinkifiedText text={r.notes} />
        </Row>
      </Section>
      {r.is_abm && (
        <Section title="Account-Based Marketing">
          {view.abmQuestions
            .filter((q) => r.abm_answers[q.id] !== undefined)
            .map((q) => {
              const a = r.abm_answers[q.id];
              return (
                <Row key={q.id} label={q.label}>
                  {Array.isArray(a) ? a.join(", ") : q.field_type === "date" && a ? day(a) : a}
                </Row>
              );
            })}
        </Section>
      )}
      <Section title="Approval">
        <Row label="Marketing Lead">Always reviews the content</Row>
        <Row label="BU approval">{r.needs_bu_approval ? `${r.bu_head_name} (${r.bu_head_email})` : "Not needed"}</Row>
        {r.reviewers.length > 0 && (
          <Row label="Other reviewers">{r.reviewers.map((x) => `${x.name} (${x.email})`).join("\n")}</Row>
        )}
      </Section>
    </>
  );
}

// The activity log, newest first.
export function ActivityLog({ log }: { log: LogEntry[] }) {
  const value = (l: LogEntry) => {
    if (l.action === "status") {
      const [to, ...rest] = (l.to_value ?? "").split(": ");
      const from = l.from_value ? (CONTENT_STATUS_LABELS[l.from_value] ?? l.from_value) : null;
      return `${from ? `${from} → ` : ""}${CONTENT_STATUS_LABELS[to ?? ""] ?? to}${rest.length ? `: ${rest.join(": ")}` : ""}`;
    }
    if (["due_date", "needed_by"].includes(l.action))
      return `${l.from_value ? `${day(l.from_value)} → ` : ""}${day(l.to_value)}`;
    if (l.action === "proposed_due") {
      const [d, ...note] = (l.to_value ?? "").split(": ");
      return `${day(d ?? null)}${note.length ? ` (${note.join(": ")})` : ""}`;
    }
    return l.to_value ?? "";
  };
  return (
    <section className="rounded-xl border bg-background xl:max-h-[calc(100vh-7rem)] xl:overflow-y-auto">
      <h2 className="sticky top-0 border-b bg-background px-4 py-3 text-base font-semibold">Activity log</h2>
      {log.length === 0 ? (
        <p className="px-4 py-4 text-sm text-muted-foreground">Nothing yet.</p>
      ) : (
        <ol className="divide-y px-4">
          {log.map((l) => (
            <li key={l.id} className="flex flex-wrap gap-x-3 py-2.5 text-sm">
              <span className="w-full text-xs text-muted-foreground">
                {format(parseISO(l.created_at), "MMM d, yyyy h:mm a")}
              </span>
              <span className="min-w-0 flex-1">
                <span className="font-medium">{l.actor ?? "System"}</span> · {LOG_LABELS[l.action] ?? l.action}
                {value(l) && <span className="block break-words text-muted-foreground">{value(l)}</span>}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
