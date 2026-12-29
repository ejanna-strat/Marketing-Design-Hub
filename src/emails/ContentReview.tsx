import { Link } from "@react-email/components";
import { EmailLayout, Paragraph } from "./Layout";

// Content Hub review emails (owner, Dec 29). One layout, a few moments:
// - review: For review – 1st Draft / Revisions Applied / Final Output, to the
//   requester, BU head and reviewers (the Main approver included).
// - reminder: the same people, once per round after 2 working days.
// - revisions: reviewers asked for revisions, to the content writers.
// - approved: the Main approver (or the Marketing Lead) approved, to the writers.
// - lead: a review waited the set number of working days, to the Marketing Leads.
// - lead_approved: the Marketing Lead approved on the Main approver's behalf, to the reviewers.

const HUB = "Content Hub";
const FOOTER_REVIEWER = "You're receiving this because you're a reviewer on a content request in";
const FOOTER_TEAM = "You're receiving this because you're on the Marketing team in";

export type ContentEmailBase = {
  code: string;
  title: string;
  status: string;
  url: string;
};

const details = (p: ContentEmailBase, more: { label: string; value: string }[] = []) => [
  { label: "Request", value: p.title },
  { label: "Request ID", value: p.code },
  { label: "Status", value: p.status },
  ...more,
];

export const contentReviewSubject = (p: { title: string; stage: "draft" | "applied" | "final" }) =>
  `${p.stage === "final" ? "Final output" : p.stage === "applied" ? "Revised draft" : "Draft"} ready for your review: ${p.title}`;

export function ContentReviewEmail(
  p: ContentEmailBase & {
    stage: "draft" | "applied" | "final";
    mainApprover: string | null;
    note: string | null;
    reminder?: boolean;
    // What to review (owner, Dec 29): the editable file links in draft
    // rounds, the final output links in the final round.
    links: { url: string; label: string }[];
  },
) {
  const what = p.stage === "final" ? "final output" : p.stage === "applied" ? "revised draft" : "first draft";
  return (
    <EmailLayout
      preview={`The ${what} of ${p.code} is ready for your review`}
      label={p.reminder ? "Review Reminder" : "Content For Review"}
      hub={HUB}
      details={[
        ...details(p, p.mainApprover ? [{ label: "Main approver", value: p.mainApprover }] : []),
        ...(p.links.length
          ? [
              {
                label: p.stage === "final" ? "Final output" : "Editable file",
                value: (
                  <>
                    {p.links.map((l, i) => (
                      <span key={l.url}>
                        {i > 0 && " · "}
                        <Link href={l.url}>{l.label}</Link>
                      </span>
                    ))}
                  </>
                ),
              },
            ]
          : []),
      ]}
      button={{ text: "Review the content", href: p.url }}
      footer={FOOTER_REVIEWER}
    >
      <Paragraph>
        {p.reminder
          ? `A friendly reminder: the ${what} of this content request is still waiting for your review.`
          : `The ${what} of this content request is ready for your review.`}
      </Paragraph>
      {p.note && <Paragraph>Note from the content writer: {p.note}</Paragraph>}
      <Paragraph>
        Open the request to approve it or ask for revisions. The Main approver&apos;s approval moves it to the next
        step.
      </Paragraph>
    </EmailLayout>
  );
}

export const contentRevisionsSubject = (title: string) => `Revisions requested: ${title}`;

export function ContentRevisionsEmail(p: ContentEmailBase & { by: string }) {
  return (
    <EmailLayout
      preview={`${p.by} asked for revisions on ${p.code}`}
      label="Revisions Requested"
      hub={HUB}
      details={details(p, [{ label: "Requested by", value: p.by }])}
      button={{ text: "View the revisions", href: p.url }}
      footer={FOOTER_TEAM}
    >
      <Paragraph>The content was reviewed and revisions were requested. Open the request to see them.</Paragraph>
      <Paragraph>Click Work in progress when you start, and Resolved when the revised version is ready.</Paragraph>
    </EmailLayout>
  );
}

export const contentApprovedSubject = (p: { title: string; stage: "draft" | "final" }) =>
  `${p.stage === "final" ? "Final output" : "Draft"} approved: ${p.title}`;

export function ContentApprovedEmail(
  p: ContentEmailBase & { stage: "draft" | "final"; by: string; onBehalf: boolean; note: string | null },
) {
  return (
    <EmailLayout
      preview={`${p.code}: the ${p.stage === "final" ? "final output" : "draft"} was approved`}
      label={p.stage === "final" ? "Final Output Approved" : "Draft Approved"}
      hub={HUB}
      details={details(p, [{ label: p.onBehalf ? "Approved by the Marketing Lead" : "Approved by", value: p.by }])}
      button={{ text: "Open the request", href: p.url }}
      footer={FOOTER_TEAM}
    >
      <Paragraph>
        {p.stage === "final"
          ? "The final output was approved. You can now mark the request as Completed."
          : "The draft was approved. You can now work on the final output (with layout) and send it for review."}
      </Paragraph>
      {p.onBehalf && p.note && <Paragraph>Reason for approving on the Main approver&apos;s behalf: {p.note}</Paragraph>}
    </EmailLayout>
  );
}

export const contentLeadSubject = (title: string) => `Waiting on review: ${title}`;

export function ContentLeadEmail(p: ContentEmailBase & { days: number; mainApprover: string | null }) {
  return (
    <EmailLayout
      preview={`${p.code} has waited ${p.days} working days for the Main approver`}
      label="Review Waiting"
      hub={HUB}
      details={details(p, p.mainApprover ? [{ label: "Main approver", value: p.mainApprover }] : [])}
      button={{ text: "Open the request", href: p.url }}
      footer={FOOTER_TEAM}
    >
      <Paragraph>
        This content has waited {p.days} working days with no answer from the Main approver. If it should go ahead, you
        can approve it on their behalf from the request page, with a short reason.
      </Paragraph>
    </EmailLayout>
  );
}

export const contentLeadApprovedSubject = (title: string) => `Approved by the Marketing Lead: ${title}`;

export function ContentLeadApprovedEmail(p: ContentEmailBase & { by: string; reason: string }) {
  return (
    <EmailLayout
      preview={`The Marketing Lead approved ${p.code} on the Main approver's behalf`}
      label="Approved by the Marketing Lead"
      hub={HUB}
      details={details(p, [{ label: "Approved by", value: p.by }])}
      button={{ text: "Open the request", href: p.url }}
      footer={FOOTER_REVIEWER}
    >
      <Paragraph>
        The review waited with no answer, so the Marketing Lead approved it on the Main approver&apos;s behalf and the
        content moves to the next step.
      </Paragraph>
      <Paragraph>Reason: {p.reason}</Paragraph>
    </EmailLayout>
  );
}
