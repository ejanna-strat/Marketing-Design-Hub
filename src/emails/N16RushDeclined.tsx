import { EmailLayout, FOOTERS, Paragraph } from "./Layout";

// N16 — to the requester when a Marketing Lead declines their RUSH request
// (owner, Dec 14).
export const n16Subject = (title: string) => `RUSH Request Not Approved: ${title}`;

export function N16RushDeclined(p: { title: string; code: string; reason: string; url: string }) {
  return (
    <EmailLayout
      preview={`Your RUSH request ${p.code} wasn't approved`}
      label="RUSH Request Not Approved"
      status="new_request"
      details={[
        { label: "Request", value: p.title },
        { label: "Request ID", value: p.code },
        { label: "Reason", value: p.reason },
      ]}
      button={{ text: "Track Request", href: p.url }}
      footer={FOOTERS.requester}
    >
      <Paragraph>
        Your request couldn&apos;t be approved as a RUSH request, so it continues as a regular request.
      </Paragraph>
      <Paragraph>
        A Lead Designer will propose new dates. You&apos;ll get an email to accept them or cancel the request.
      </Paragraph>
    </EmailLayout>
  );
}
