import "server-only";
import {
  ContentApprovedEmail,
  contentApprovedSubject,
  ContentLeadApprovedEmail,
  contentLeadApprovedSubject,
  ContentLeadEmail,
  contentLeadSubject,
  ContentReviewEmail,
  contentReviewSubject,
  ContentRevisionsEmail,
  contentRevisionsSubject,
} from "@/emails/ContentReview";
import { todayInManila } from "@/lib/dates";
import { CONTENT_STATUS_LABELS, linkName, REVIEW_CONTENT_STATUSES, type Reviewer, toLinks } from "@/lib/content";
import { NO_OFF_DAYS, type OffDays, workingDaysBetween } from "@/lib/holidays";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail } from "./send";

// Content Hub review emails (owner, Dec 29). notifications_log.request_id
// points at Creative Hub requests, so these log with no request and a key
// that names the content request and round (once-only per key).

const COLUMNS =
  "id, request_code, title, status, requester_email, needs_bu_approval, bu_head_email, reviewers, main_approver_name, main_approver_email, review_round, review_since, lead_notified_at, editable_links, final_links";

// request_code is filled by a trigger, so it's never empty once saved.
const tidy = <T extends { request_code: string | null; title: string | null }>(r: T) => {
  const code = r.request_code ?? "";
  return { ...r, request_code: code, title: r.title ?? code };
};

async function load(id: string) {
  const { data, error } = await createAdminClient().from("content_requests").select(COLUMNS).eq("id", id).single();
  if (error) throw new Error(`Content request ${id} not found: ${error.message}`);
  return tidy(data);
}
type Row = Awaited<ReturnType<typeof load>>;

// The requester, the BU head (when needed), the listed reviewers and the Main approver.
const reviewerEmails = (r: Row) => [
  r.requester_email,
  ...(r.needs_bu_approval && r.bu_head_email ? [r.bu_head_email] : []),
  ...((r.reviewers ?? []) as Reviewer[]).map((x) => x.email),
  ...(r.main_approver_email ? [r.main_approver_email] : []),
];

async function writerEmails() {
  const { data, error } = await createAdminClient()
    .from("team_members")
    .select("email")
    .contains("roles", ["content_writer"]);
  if (error) throw new Error(`Could not load the content writers: ${error.message}`);
  return (data ?? []).map((m) => m.email);
}
async function leadEmails() {
  const { data, error } = await createAdminClient()
    .from("team_members")
    .select("email")
    .contains("roles", ["marketing_lead"]);
  if (error) throw new Error(`Could not load the Marketing Leads: ${error.message}`);
  return (data ?? []).map((m) => m.email);
}

const base = (r: Row, appUrl: string, staffPage = false) => ({
  code: r.request_code,
  title: r.title,
  status: CONTENT_STATUS_LABELS[r.status] ?? r.status,
  url: `${appUrl}${staffPage ? "/content/pipeline/" : "/content/requests/"}${r.request_code}`,
});
const mainName = (r: Row) =>
  r.main_approver_email ? `${r.main_approver_name ?? ""} (${r.main_approver_email})`.trim() : null;
// The links to review: the final output in the final round, else the editable file.
const reviewLinks = (r: Row) => {
  const links = toLinks(r.status === "for_review_final" ? r.final_links : r.editable_links);
  return links.map((l, i) => ({ url: l.url, label: linkName(links, i) }));
};
const stageOf = (status: string) =>
  status === "for_review_final" ? "final" : status === "for_review_applied" ? "applied" : "draft";

// A new review round: the requester, BU head, reviewers and Main approver.
export async function notifyContentReview(id: string, appUrl: string, note: string | null = null) {
  try {
    const r = await load(id);
    if (!REVIEW_CONTENT_STATUSES.includes(r.status)) return;
    const stage = stageOf(r.status);
    await sendEmail({
      key: `CONTENT_REVIEW:${r.id}:${r.review_round}`,
      requestId: null,
      to: reviewerEmails(r),
      subject: contentReviewSubject({ title: r.title, stage }),
      email: ContentReviewEmail({ ...base(r, appUrl), stage, mainApprover: mainName(r), note, links: reviewLinks(r) }),
    });
  } catch (e) {
    console.error("[email content review] failed", e);
  }
}

// Reviewers asked for revisions: the content writers (each new note).
export async function notifyContentRevisions(id: string, by: string, body: string, appUrl: string) {
  try {
    const r = await load(id);
    await sendEmail({
      key: `CONTENT_REVISIONS:${r.id}:${Date.now()}`,
      requestId: null,
      to: await writerEmails(),
      subject: contentRevisionsSubject(r.title),
      email: ContentRevisionsEmail({ ...base(r, appUrl, true), by }),
      onceOnly: false,
    });
  } catch (e) {
    console.error("[email content revisions] failed", e);
  }
}

// The Main approver (or the Marketing Lead) approved: the content writers;
// the reviewers too when the Lead approved on the Main approver's behalf.
export async function notifyContentApproved(
  id: string,
  by: string,
  appUrl: string,
  lead: { reason: string } | null = null,
) {
  try {
    const r = await load(id);
    const stage = r.status === "final_approved" ? "final" : "draft";
    await sendEmail({
      key: `CONTENT_APPROVED:${r.id}:${r.review_round}`,
      requestId: null,
      to: await writerEmails(),
      subject: contentApprovedSubject({ title: r.title, stage }),
      email: ContentApprovedEmail({
        ...base(r, appUrl, true),
        stage,
        by,
        onBehalf: !!lead,
        note: lead?.reason ?? null,
      }),
    });
    if (lead)
      await sendEmail({
        key: `CONTENT_LEAD_APPROVED:${r.id}:${r.review_round}`,
        requestId: null,
        to: reviewerEmails(r),
        subject: contentLeadApprovedSubject(r.title),
        email: ContentLeadApprovedEmail({ ...base(r, appUrl), by, reason: lead.reason }),
      });
  } catch (e) {
    console.error("[email content approved] failed", e);
  }
}

// Daily (weekdays 8AM): a reminder to the reviewers after 2 working days in a
// round, and the Marketing Leads once the round has waited the set number of
// working days (Hub settings → General).
export async function sendContentReviewReminders(appUrl: string, off: OffDays = NO_OFF_DAYS) {
  const db = createAdminClient();
  const [{ data, error }, { data: settings }] = await Promise.all([
    db.from("content_requests").select(COLUMNS).in("status", REVIEW_CONTENT_STATUSES),
    db.from("content_settings").select("lead_bypass_days").maybeSingle(),
  ]);
  if (error) throw new Error(error.message);
  const leadDays = settings?.lead_bypass_days ?? 3;
  const today = todayInManila();
  const results: Record<string, string> = {};
  let leads: string[] | null = null;
  for (const r of (data ?? []).map(tidy)) {
    if (!r.review_since) continue;
    const since = new Date(r.review_since).toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
    const waited = workingDaysBetween(since, today, off);
    if (waited >= 2) {
      const stage = stageOf(r.status);
      results[`${r.request_code} reviewers`] = await sendEmail({
        key: `CONTENT_REVIEW_REMINDER:${r.id}:${r.review_round}`,
        requestId: null,
        to: reviewerEmails(r),
        subject: `Reminder: ${contentReviewSubject({ title: r.title, stage })}`,
        email: ContentReviewEmail({
          ...base(r, appUrl),
          stage,
          mainApprover: mainName(r),
          note: null,
          reminder: true,
          links: reviewLinks(r),
        }),
      });
    }
    if (waited >= leadDays && !r.lead_notified_at) {
      leads ??= await leadEmails();
      const sent = await sendEmail({
        key: `CONTENT_LEAD:${r.id}:${r.review_round}`,
        requestId: null,
        to: leads,
        subject: contentLeadSubject(r.title),
        email: ContentLeadEmail({ ...base(r, appUrl, true), days: waited, mainApprover: mainName(r) }),
      });
      results[`${r.request_code} lead`] = sent;
      if (sent !== "failed")
        await db.from("content_requests").update({ lead_notified_at: new Date().toISOString() }).eq("id", r.id);
    }
  }
  return results;
}
