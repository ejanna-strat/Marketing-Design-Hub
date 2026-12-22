import { Link } from "@react-email/components";
import { theme } from "@/config/theme";
import type { OutputLinkItem } from "@/lib/links";
import { LAST_ROUND_NOTE, REVIEW_STATUSES } from "@/lib/statuses";
import { EmailLayout, FOOTERS, OutputLinksValue, Paragraph } from "./Layout";

// N7 — to the requester at each review round (owner, Nov 26): the 1st draft
// (the old "For requester's review"), V2, V3 and, for Tiers 4–5, V4 (Dec 14).
export type ReviewStage = 1 | 2 | 3 | 4;

const COPY: Record<ReviewStage, { subject: string; label: string; output: string }> = {
  1: {
    subject: "Initial Design Output Ready",
    label: "Design Output for Review",
    output: "initial design output (1st draft)",
  },
  2: {
    subject: "Revised Design Output Ready (V2)",
    label: "Revised Output for Review",
    output: "revised design output (V2)",
  },
  3: {
    subject: "Revised Design Output Ready (V3)",
    label: "Revised Output for Review",
    output: "revised design output (V3)",
  },
  4: {
    subject: "Revised Design Output Ready (V4)",
    label: "Revised Output for Review",
    output: "revised design output (V4)",
  },
};

export const n7Subject = (title: string, stage: ReviewStage = 1) => `${COPY[stage].subject}: ${title}`;

// The button opens the (first) output itself (what the requester expects);
// the Request ID links to the request page (owner, Oct 21).
export function N7ForReview(p: {
  title: string;
  code: string;
  designerName: string;
  outputLinks: OutputLinkItem[];
  url: string;
  stage?: ReviewStage;
  // Release 3 (owner, Dec 14): revision rounds left after this one (from the
  // tier) and the designer's note when they resolved the last revisions.
  roundsLeft?: number;
  designerNote?: string | null;
}) {
  const stage = p.stage ?? 1;
  const copy = COPY[stage];
  return (
    <EmailLayout
      preview={`The ${copy.output} for ${p.title} is ready for review`}
      label={copy.label}
      status={REVIEW_STATUSES[stage - 1]}
      details={[
        { label: "Request", value: p.title },
        {
          label: "Request ID",
          value: (
            <Link href={p.url} style={{ color: theme.brandInk, textDecoration: "underline" }}>
              {p.code}
            </Link>
          ),
        },
        { label: "Designer", value: p.designerName },
        ...(p.designerNote ? [{ label: "Designer's note", value: p.designerNote }] : []),
        {
          label: p.outputLinks.length > 1 ? "Links to Output" : "Link to Output",
          value: <OutputLinksValue links={p.outputLinks} />,
        },
      ]}
      closing={<Paragraph>Thank you.</Paragraph>}
      button={{ text: "View Request Output", href: p.outputLinks[0]?.url ?? p.url }}
      secondaryButton={{ text: "Approve or Request Revisions", href: p.url }}
      footer={FOOTERS.requester}
    >
      <Paragraph>The {copy.output} for your request is ready for review.</Paragraph>
      <Paragraph>
        Please review it, then open your request to <strong>approve the final output</strong> or{" "}
        <strong>request revisions</strong>. You can also coordinate with {p.designerName}.
      </Paragraph>
      {p.roundsLeft === 0 ? (
        <>
          <Paragraph>This is the last review round, so it can only be approved.</Paragraph>
          <Paragraph>
            <strong>{LAST_ROUND_NOTE}</strong>
          </Paragraph>
        </>
      ) : p.roundsLeft !== undefined ? (
        <Paragraph>
          {p.roundsLeft} revision round{p.roundsLeft === 1 ? "" : "s"} left. Please put all your changes for this round
          in one revision request.
        </Paragraph>
      ) : null}
      <Paragraph>
        If we don&apos;t hear from you, we&apos;ll send a reminder after 2 working days and another 2 working days
        later. Two working days after that, the request is marked Completed.
      </Paragraph>
    </EmailLayout>
  );
}
