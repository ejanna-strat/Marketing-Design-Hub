import { EmailLayout, FOOTERS, Paragraph } from "./Layout";

// N15 — to Lead Designers (+ "Copy on Lead's email") when a Marketing Lead
// approves or declines a RUSH request (owner, Dec 14).
export const n15Subject = (title: string, approved: boolean) =>
  `RUSH Request ${approved ? "Approved" : "Declined"}: ${title}`;

export function N15RushDecision(p: {
  title: string;
  code: string;
  requesterName: string;
  team: string;
  approved: boolean;
  leadName: string;
  reason: string | null;
  url: string;
}) {
  return (
    <EmailLayout
      preview={`${p.leadName} ${p.approved ? "approved" : "declined"} the RUSH request ${p.code}`}
      label={p.approved ? "RUSH Request Approved" : "RUSH Request Declined"}
      status="new_request"
      details={[
        { label: "Request", value: p.title },
        { label: "Request ID", value: p.code },
        { label: "Requested by", value: `${p.requesterName} / ${p.team}` },
        { label: p.approved ? "Approved by" : "Declined by", value: p.leadName },
        ...(p.reason ? [{ label: "Reason", value: p.reason }] : []),
      ]}
      button={{ text: "View Request", href: p.url }}
      footer={FOOTERS.team}
    >
      <Paragraph>
        {p.approved
          ? "The RUSH request was approved. It's ready to accept and assign."
          : "The RUSH request was declined, so it's no longer RUSH. Please propose new dates on the request page; the requester accepts them or cancels."}
      </Paragraph>
    </EmailLayout>
  );
}
