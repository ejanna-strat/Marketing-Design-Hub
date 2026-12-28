import { format, parseISO } from "date-fns";
import { PencilIcon } from "lucide-react";
import Link from "next/link";
import { LinkifiedText } from "@/components/LinkifiedText";
import { ActivityCard, Field, TimelineEntry } from "@/components/request-page";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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

export function Section({
  title,
  action,
  children,
}: {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <CardTitle>{title}</CardTitle>
        {action}
      </CardHeader>
      <CardContent>
        <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2">{children}</dl>
      </CardContent>
    </Card>
  );
}

// A field in a section: Creative Hub's small label over the value. Long
// answers take the full width.
export function Row({ label, children, wide }: { label: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <Field
      label={label}
      wide={wide}
      value={
        children === null || children === undefined || children === "" ? null : (
          <span className="whitespace-pre-line break-words">{children}</span>
        )
      }
    />
  );
}

// General information, Request specification, ABM and Approval (owner, Dec
// 29: sections like Creative Hub's request details).
export function RequestSections({ view, editHref }: { view: RequestView; editHref?: string }) {
  const r = view.req;
  return (
    <>
      <Section
        title="General information"
        action={
          editHref && (
            <Button asChild variant="outline" size="sm">
              <Link href={editHref}>
                <PencilIcon />
                Edit
              </Link>
            </Button>
          )
        }
      >
        {/* Marketing initiated content has no requester (owner, Dec 29). */}
        <Row label={r.marketing_initiated ? "Filed by (Marketing initiated)" : "Requested by"}>
          {`${r.requester_name} (${r.requester_email})`}
        </Row>
        <Row label="Business Unit">{view.team}</Row>
        <Row label="Requested on">{day(r.created_at)}</Row>
        <Row label="Needed by">{day(r.needed_by)}</Row>
        <Row label="Request Title" wide>
          {r.title}
        </Row>
        {r.campaign && <Row label="Campaign">{[r.campaign, r.sub_campaign].filter(Boolean).join(" › ")}</Row>}
        {r.campaign_notes && <Row label="Campaign remarks">{r.campaign_notes}</Row>}
        {r.is_deal !== null && (
          <Row label="Associated with a deal" wide>
            {r.is_deal ? `Yes: ${r.deal_name} (₱${(r.deal_size ?? 0).toLocaleString("en-PH")})` : "No"}
          </Row>
        )}
      </Section>
      <Section title="Request specification">
        <Row label="Asset type">{r.asset_type ?? r.request_type}</Row>
        <Row label="Format of the draft">{r.draft_format}</Row>
        <Row label="Purpose and objective" wide>
          {r.objectives}
        </Row>
        <Row label="Target audience" wide>
          {r.audience}
        </Row>
        {r.industry && <Row label="Industry">{na(r.industry)}</Row>}
        {r.services.length > 0 && <Row label="Service">{r.services.map((x) => na(x)).join(", ")}</Row>}
        <Row label="Channel/s" wide>
          {r.channels.join(", ")}
        </Row>
        <Row label="Word or character count">{r.word_count}</Row>
        <Row label="Link to draft">
          <LinkifiedText text={r.draft_link} />
        </Row>
        <Row label="Link to template">
          <LinkifiedText text={r.template_link} />
        </Row>
        <Row label="Content peg or references" wide>
          <LinkifiedText text={r.content_references} />
        </Row>
        <Row label="Mandatories, dos and don'ts" wide>
          {r.mandatories}
        </Row>
        <Row label="Additional notes" wide>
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
                <Row key={q.id} label={q.label} wide={q.field_type === "long_text"}>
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
          <Row label="Other reviewers" wide>
            {r.reviewers.map((x) => `${x.name} (${x.email})`).join("\n")}
          </Row>
        )}
      </Section>
    </>
  );
}

// The Activity Log with Creative Hub's timeline (shared pieces).
export function ActivityLog({ log }: { log: LogEntry[] }) {
  const status = (v: string | null) => (v ? (CONTENT_STATUS_LABELS[v] ?? v) : "—");
  return (
    <ActivityCard empty={log.length === 0}>
      {log.map((l) => {
        const actor = l.actor ?? "System";
        const label = (LOG_LABELS[l.action] ?? l.action).replace(/^./, (c) => c.toLowerCase());
        if (l.action === "status") {
          const [to, ...rest] = (l.to_value ?? "").split(": ");
          return (
            <TimelineEntry
              key={l.id}
              actor={actor}
              at={l.created_at}
              from={status(l.from_value)}
              to={status(to ?? null)}
              note={rest.length ? rest.join(": ") : undefined}
            >
              changed the <span className="font-medium">Status</span>
            </TimelineEntry>
          );
        }
        if (["due_date", "needed_by"].includes(l.action))
          return (
            <TimelineEntry key={l.id} actor={actor} at={l.created_at} from={day(l.from_value)} to={day(l.to_value)}>
              {label}
            </TimelineEntry>
          );
        if (l.action === "proposed_due") {
          const [d, ...note] = (l.to_value ?? "").split(": ");
          return (
            <TimelineEntry key={l.id} actor={actor} at={l.created_at} note={note.length ? note.join(": ") : undefined}>
              {label}: <span className="font-medium">{day(d ?? null)}</span>
            </TimelineEntry>
          );
        }
        if (["editable_link", "final_link", "website_link", "youtube_link"].includes(l.action))
          return (
            <TimelineEntry key={l.id} actor={actor} at={l.created_at} from={l.from_value ?? "—"} to={l.to_value ?? "—"}>
              {label}
            </TimelineEntry>
          );
        return (
          <TimelineEntry key={l.id} actor={actor} at={l.created_at}>
            {label}
            {l.to_value && l.action !== "filed" && (
              <>
                :{" "}
                <span className="font-medium">
                  {l.action === "published" ? (l.to_value === "yes" ? "Yes" : "No") : l.to_value}
                </span>
              </>
            )}
          </TimelineEntry>
        );
      })}
    </ActivityCard>
  );
}
