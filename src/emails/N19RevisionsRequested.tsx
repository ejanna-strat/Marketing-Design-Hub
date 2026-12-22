import { EmailLayout, FOOTERS, Paragraph } from "./Layout";

// N19 — to the request's designers when revisions are requested (Release 3,
// Dec 14): the requester's revision request, or one added on their behalf.
export const n19Subject = (title: string) => `Revisions Requested: ${title}`;

export function N19RevisionsRequested(p: {
  title: string;
  code: string;
  requesterName: string;
  round: string;
  revisions: string;
  url: string;
}) {
  return (
    <EmailLayout
      preview={`Revisions were requested for ${p.code}`}
      label="Revisions Requested"
      status="for_revision"
      details={[
        { label: "Request", value: p.title },
        { label: "Request ID", value: p.code },
        { label: "Requested by", value: p.requesterName },
        { label: "Revisions on", value: p.round },
        { label: "Revisions", value: <span style={{ whiteSpace: "pre-wrap" }}>{p.revisions}</span> },
      ]}
      button={{ text: "View Request", href: p.url }}
      footer={FOOTERS.design}
    >
      <Paragraph>Revisions were requested for a design request you&apos;re working on.</Paragraph>
      <Paragraph>
        Click <strong>Work in progress</strong> on the request page when you start, so the requester knows. When
        you&apos;re done, click <strong>Resolved</strong> to send the next version for review.
      </Paragraph>
    </EmailLayout>
  );
}
