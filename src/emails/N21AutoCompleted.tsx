import type { OutputLinkItem } from "@/lib/links";
import { EmailLayout, FOOTERS, OutputLinksValue, Paragraph } from "./Layout";

// N21 — to the requester when a review went unanswered after two reminders
// and the request was marked Completed automatically (Release 3, Dec 14).
export const n21Subject = (title: string) => `Design Request Completed: ${title}`;

export function N21AutoCompleted(p: {
  title: string;
  code: string;
  designerName: string;
  outputLinks: OutputLinkItem[];
  url: string;
  feedbackUrl: string;
}) {
  return (
    <EmailLayout
      preview={`${p.code} was marked Completed`}
      label="Design Request Completed"
      status="completed"
      details={[
        { label: "Request", value: p.title },
        { label: "Request ID", value: p.code },
        { label: "Designer", value: p.designerName },
        {
          label: p.outputLinks.length > 1 ? "Links to Final Output" : "Link to Final Output",
          value: <OutputLinksValue links={p.outputLinks} />,
        },
      ]}
      closing={<Paragraph>Thank you.</Paragraph>}
      button={{ text: "View Final Output", href: p.outputLinks[0]?.url ?? p.url }}
      secondaryButton={{ text: "Share Feedback", href: p.feedbackUrl }}
      footer={FOOTERS.requester}
    >
      <Paragraph>
        We didn&apos;t hear back about the latest version of your design, so your request has been marked Completed.
      </Paragraph>
      <Paragraph>
        If you still need changes, please coordinate with {p.designerName} or file a new design request.
      </Paragraph>
      <Paragraph>
        We would also appreciate a few minutes of your time to share feedback on your experience with the Marketing
        Brand Team.
      </Paragraph>
    </EmailLayout>
  );
}
