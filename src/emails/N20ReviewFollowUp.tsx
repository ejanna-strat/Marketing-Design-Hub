import type { OutputLinkItem } from "@/lib/links";
import { REVIEW_STATUSES } from "@/lib/statuses";
import { EmailLayout, FOOTERS, OutputLinksValue, Paragraph } from "./Layout";

// N20 — to the requester when a review round has waited 2 working days
// (first) and 2 more (second, the last before the request is completed
// automatically). Release 3, Dec 14.
export const n20Subject = (title: string, second: boolean) =>
  `${second ? "Final Reminder" : "Reminder"}: Your Design Output Is Waiting for Review: ${title}`;

export function N20ReviewFollowUp(p: {
  title: string;
  code: string;
  round: string;
  stage: number;
  designerName: string;
  outputLinks: OutputLinkItem[];
  second: boolean;
  url: string;
}) {
  return (
    <EmailLayout
      preview={`${p.code} is waiting for your review`}
      label={p.second ? "Final Review Reminder" : "Review Reminder"}
      status={REVIEW_STATUSES[Math.min(Math.max(p.stage, 1), 4) - 1]}
      details={[
        { label: "Request", value: p.title },
        { label: "Request ID", value: p.code },
        { label: "For review", value: p.round },
        { label: "Designer", value: p.designerName },
        {
          label: p.outputLinks.length > 1 ? "Links to Output" : "Link to Output",
          value: <OutputLinksValue links={p.outputLinks} />,
        },
      ]}
      button={{ text: "Approve or Request Revisions", href: p.url }}
      footer={FOOTERS.requester}
    >
      <Paragraph>Your design output is still waiting for your review.</Paragraph>
      <Paragraph>
        Please open your request to <strong>approve the final output</strong> or <strong>request revisions</strong>.
      </Paragraph>
      <Paragraph>
        {p.second
          ? "If we don't hear from you within 2 working days, the request will be marked Completed."
          : "If we don't hear from you, we'll send one more reminder in 2 working days. After that, the request will be marked Completed."}
      </Paragraph>
    </EmailLayout>
  );
}
