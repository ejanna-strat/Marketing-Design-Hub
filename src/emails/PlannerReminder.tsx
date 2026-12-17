import { theme } from "@/config/theme";
import { EmailLayout, Paragraph } from "./Layout";

// Marketing Planner reminder (owner, Dec 16; table Dec 17): every weekday at
// 8AM to the people ticked in Planner settings → Email reminders. Lists posts
// going out in the next 3 days that still need something: not yet scheduled,
// still a placeholder, or no artwork ready yet. Repeats until each is sorted,
// moved later, cancelled or deleted.
export const plannerReminderSubject = (count: number) =>
  `Marketing Planner: ${count} post${count === 1 ? "" : "s"} need${count === 1 ? "s" : ""} attention`;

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
      preview="Posts in the next 3 days that still need attention"
      label="Planner Reminder"
      hub="Marketing Planner"
      hubIcon="planner.png?v=1"
      details={[]}
      button={{ text: "Open the Planner", href: p.url }}
      footer="You're receiving this because you're ticked for planner reminders in"
    >
      <Paragraph>These posts go out in the next 3 days and still need your attention.</Paragraph>
      {/* Three columns (owner, Dec 17): release date and time, post, what it still needs. */}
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
            <th style={head}>Post</th>
            <th style={head}>Still needs</th>
          </tr>
        </thead>
        <tbody>
          {p.items.map((x, i) => (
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
    </EmailLayout>
  );
}
