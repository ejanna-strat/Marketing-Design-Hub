import { EmailLayout, FOOTERS, Paragraph } from "./Layout";

// N18 — to the request's designers and the Lead Designers when the requester
// accepts the proposed dates, so work can start (owner, Dec 14).
export const n18Subject = (title: string) => `New Dates Accepted: ${title}`;

export function N18DatesAccepted(p: {
  title: string;
  code: string;
  requesterName: string;
  firstDraftDue: string;
  dateNeeded: string;
  url: string;
}) {
  return (
    <EmailLayout
      preview={`${p.requesterName} accepted the new dates for ${p.code}`}
      label="New Dates Accepted"
      details={[
        { label: "Request", value: p.title },
        { label: "Request ID", value: p.code },
        { label: "First Draft Deadline", value: p.firstDraftDue },
        { label: "Final Delivery Deadline", value: p.dateNeeded },
      ]}
      button={{ text: "View Request", href: p.url }}
      footer={FOOTERS.design}
    >
      <Paragraph>The requester accepted the proposed dates. Work on the request can start.</Paragraph>
    </EmailLayout>
  );
}
