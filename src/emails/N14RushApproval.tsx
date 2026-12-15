import { EmailLayout, FOOTERS, Paragraph } from "./Layout";

// N14 — to Marketing Leads when a RUSH request needs their approval, and as a
// daily 8AM reminder while it waits (owner, Dec 14). Requests from the
// Marketing Business Unit don't need approval.
export const n14Subject = (title: string, reminder = false) =>
  `${reminder ? "Reminder: " : ""}RUSH Request Needs Your Approval: ${title}`;

export function N14RushApproval(p: {
  title: string;
  code: string;
  requesterName: string;
  team: string;
  tier: string;
  firstDraftDue: string | null;
  dateNeeded: string;
  buHead: string | null;
  reminder?: boolean;
  waitingDays?: number;
  url: string;
}) {
  return (
    <EmailLayout
      preview={`${p.code} is a RUSH request waiting for your approval`}
      label={p.reminder ? "RUSH Approval Reminder" : "RUSH Approval Needed"}
      status="new_request"
      details={[
        { label: "Request", value: p.title },
        { label: "Request ID", value: p.code },
        { label: "Requested by", value: `${p.requesterName} / ${p.team}` },
        { label: "Estimated tier", value: p.tier },
        ...(p.firstDraftDue ? [{ label: "First Draft Deadline", value: p.firstDraftDue }] : []),
        { label: "Final Delivery Deadline", value: p.dateNeeded },
        ...(p.buHead ? [{ label: "BU Head", value: p.buHead }] : []),
      ]}
      button={{ text: "Review RUSH Request", href: p.url }}
      footer={FOOTERS.team}
    >
      <Paragraph>
        {p.reminder
          ? `This RUSH request is still waiting for your approval${p.waitingDays ? ` (${p.waitingDays} ${p.waitingDays === 1 ? "day" : "days"})` : ""}.`
          : "A new RUSH request needs your approval."}{" "}
        Its deadlines are sooner than the usual turnaround for its tier, so another active request may need to pause.
      </Paragraph>
      <Paragraph>
        Designers can be assigned once you approve it. If you decline, please give a reason; the requester sees it and a
        Lead Designer proposes new dates.
      </Paragraph>
    </EmailLayout>
  );
}
