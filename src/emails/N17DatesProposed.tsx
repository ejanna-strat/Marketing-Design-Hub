import { Link } from "@react-email/components";
import { theme } from "@/config/theme";
import { datesContact } from "@/config/links";
import { EmailLayout, FOOTERS, Paragraph } from "./Layout";

// N17 — to the requester when a Lead Designer proposes new dates, then every
// working day at 8AM until they accept or cancel (owner, Dec 14).
export const n17Subject = (title: string, followUp = false) =>
  `${followUp ? "Reminder: " : ""}New Dates Proposed for Your Request: ${title}`;

export function N17DatesProposed(p: {
  title: string;
  code: string;
  firstDraftDue: string;
  dateNeeded: string;
  oldDates: string;
  note: string | null;
  followUp?: boolean;
  url: string;
}) {
  return (
    <EmailLayout
      preview={`New dates were proposed for ${p.code}`}
      label={p.followUp ? "Please Review the New Dates" : "New Dates Proposed"}
      status="new_request"
      details={[
        { label: "Request", value: p.title },
        { label: "Request ID", value: p.code },
        { label: "New First Draft Deadline", value: p.firstDraftDue },
        { label: "New Final Delivery Deadline", value: p.dateNeeded },
        { label: "Your dates", value: p.oldDates },
        ...(p.note ? [{ label: "Note", value: p.note }] : []),
      ]}
      button={{ text: "Review New Dates", href: p.url }}
      footer={FOOTERS.requester}
    >
      <Paragraph>
        {p.followUp
          ? "Your request is still waiting for your answer on the proposed dates."
          : "The Marketing Design team proposed new dates for your request."}{" "}
        Please accept the new dates or cancel the request. Work starts once you accept.
      </Paragraph>
      <Paragraph>
        For questions about the dates, please coordinate with {datesContact.name} (
        <Link href={`mailto:${datesContact.email}`} style={{ color: theme.brandInk, textDecoration: "underline" }}>
          {datesContact.email}
        </Link>
        ).
      </Paragraph>
    </EmailLayout>
  );
}
