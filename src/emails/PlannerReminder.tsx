import { theme } from "@/config/theme";
import { EmailLayout, Paragraph } from "./Layout";

// Marketing Planner reminder (owner, Dec 16; table Dec 17): every weekday at
// 8AM to the people ticked in Planner settings → Notifications. Lists posts
// going out in the next 3 days that still need something: not yet scheduled,
// still a placeholder, or no artwork ready yet. Repeats until each is sorted,
// moved later, cancelled or deleted.
export const plannerReminderSubject = (count: number) =>
  `Marketing Planner: ${count} ${count === 1 ? "entry needs" : "entries need"} attention`;

export type ReminderItem = { when: string; title: string; campaign: string | null; needs: string[] };

const cell: React.CSSProperties = { padding: "8px 10px", fontSize: 13, verticalAlign: "top", textAlign: "left" };
const head: React.CSSProperties = {
  ...cell,
  padding: "6px 10px",
  fontSize: 11,
  fontWeight: 700,
  letterSpacing: "0.04em",
  textTransform: "uppercase",
  color: "#55627a",
};

export function PlannerReminder(p: { items: ReminderItem[]; url: string }) {
  return (
    <EmailLayout
      preview="Entries in the next 3 working days that still need attention"
      label="Planner Reminder"
      hub="Marketing Planner"
      hubIcon="planner.png?v=1"
      details={[]}
      button={{ text: "Open the Planner", href: p.url }}
      footer="You're receiving this because you're ticked for planner reminders in"
    >
      <Paragraph>
        These entries go out in the next 3 working days (weekends and greyed-out holidays not counted) and still need
        your attention.
      </Paragraph>
      <ReminderTable items={p.items} needsHeading="Still needs" />
    </EmailLayout>
  );
}

// SocMed copy reminder (owner, Dec 17): every weekday at 8AM to the people
// ticked for it, listing posts 7 working days away or sooner whose SocMed
// Copy Status is still Not started. Repeats until the copy is started.
export const socmedCopySubject = (count: number) =>
  `Marketing Planner: SocMed copy not started for ${count} ${count === 1 ? "entry" : "entries"}`;

export function SocmedCopyReminder(p: { items: ReminderItem[]; url: string; days: number }) {
  return (
    <EmailLayout
      preview={`SocMed copy still not started for entries in the next ${p.days} working days`}
      label="SocMed Copy Reminder"
      hub="Marketing Planner"
      hubIcon="planner.png?v=1"
      details={[]}
      button={{ text: "Open the Planner", href: p.url }}
      footer="You're receiving this because you're ticked for SocMed copy reminders in"
    >
      <Paragraph>
        These entries go out within {p.days} working days and their SocMed copy hasn&apos;t been started yet. Once you
        start, set SocMed Copy Status to In progress so this reminder stops.
      </Paragraph>
      <ReminderTable items={p.items} needsHeading="Time left" />
    </EmailLayout>
  );
}

// Three columns (owner, Dec 17): release date and time, post, the last column.
function ReminderTable({ items, needsHeading }: { items: ReminderItem[]; needsHeading: string }) {
  return (
    <>
      <table
        cellPadding={0}
        cellSpacing={0}
        role="presentation"
        style={{
          width: "100%",
          backgroundColor: theme.brandSoft,
          borderRadius: 8,
          borderCollapse: "separate",
          padding: "6px",
          margin: "4px 0 8px",
        }}
      >
        <thead>
          <tr>
            <th style={head}>Release</th>
            <th style={head}>Entry</th>
            <th style={head}>{needsHeading}</th>
          </tr>
        </thead>
        <tbody>
          {items.map((x, i) => (
            <tr key={i}>
              <td style={{ ...cell, color: "#55627a", whiteSpace: "nowrap", borderTop: "1px solid #d7e3f4" }}>
                {x.when.split(" · ").map((part, j) => (
                  <div key={j}>{part}</div>
                ))}
              </td>
              <td style={{ ...cell, borderTop: "1px solid #d7e3f4" }}>
                <div style={{ color: "#152033", fontWeight: 600 }}>{x.title}</div>
                {x.campaign && <div style={{ color: "#55627a", fontSize: 12, marginTop: 2 }}>{x.campaign}</div>}
              </td>
              <td style={{ ...cell, borderTop: "1px solid #d7e3f4" }}>
                {x.needs.map((n) => (
                  <div key={n} style={{ color: "#b45309", fontWeight: 600, whiteSpace: "nowrap" }}>
                    • {n}
                  </div>
                ))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
