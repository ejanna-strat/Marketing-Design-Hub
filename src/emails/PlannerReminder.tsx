import { EmailLayout, Paragraph } from "./Layout";

// Social Media Planner reminder (owner, Dec 16): every weekday at 8AM to the
// people ticked in Planner settings → Email reminders. Lists posts going out
// in the next 3 days that are still Planned (not yet scheduled) or still
// Placeholders; repeats until each is scheduled, published, moved later or
// deleted.
export const plannerReminderSubject = (count: number) =>
  `Social Media Planner: ${count} post${count === 1 ? "" : "s"} need${count === 1 ? "s" : ""} attention`;

export type ReminderItem = { when: string; title: string; campaign: string | null };

export function PlannerReminder(p: { notScheduled: ReminderItem[]; placeholders: ReminderItem[]; url: string }) {
  const rows = (list: ReminderItem[], note: string) =>
    list.map((x) => ({
      label: x.when,
      value: `${x.title}${x.campaign ? ` · ${x.campaign}` : ""} (${note})`,
    }));
  return (
    <EmailLayout
      preview="Posts in the next 3 days that still need scheduling"
      label="Social Media Reminder"
      hub="Social Media Planner"
      details={[...rows(p.notScheduled, "not yet scheduled"), ...rows(p.placeholders, "still a placeholder")]}
      button={{ text: "Open the Planner", href: p.url }}
      footer="You're receiving this because you're ticked for planner reminders in"
    >
      <Paragraph>These posts go out in the next 3 days and still need your attention.</Paragraph>
      {p.notScheduled.length > 0 && (
        <Paragraph>
          <strong>Not yet scheduled:</strong> please queue them in the scheduling tool, then tick Scheduled on the
          planner.
        </Paragraph>
      )}
      {p.placeholders.length > 0 && (
        <Paragraph>
          <strong>Still placeholders:</strong> please confirm the date and time, move them to a later date, or delete
          them.
        </Paragraph>
      )}
    </EmailLayout>
  );
}
