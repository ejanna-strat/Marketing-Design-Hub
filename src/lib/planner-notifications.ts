// Every email the Marketing Planner sends (owner, Dec 17), listed in Planner
// Settings → Notifications with who gets each one. All are sent by the daily
// 8AM job, which runs Monday to Friday only (vercel.json), so nothing goes out
// on weekends. Add a topic here and in the notification_subscriptions check.
export const PLANNER_TOPICS = [
  {
    topic: "planner_reminders",
    name: "Entries that still need something",
    what: "Entries going out in the next 3 working days (weekends and greyed-out holidays not counted) that are still a placeholder, not yet scheduled, waiting on an approval, or without finished artwork.",
    often:
      "Every weekday at 8AM, one email listing all of them. It repeats daily until each entry is sorted, moved, cancelled or deleted. No email when nothing needs attention.",
  },
  {
    topic: "planner_socmed_copy",
    name: "SocMed copy not started",
    what: "Entries 7 working days away or sooner (weekends and greyed-out holidays not counted) whose SocMed Copy Status is still Not started.",
    often:
      "Every weekday at 8AM, one email listing all of them. It repeats daily until the copy moves past Not started, or the entry is moved, cancelled or deleted. No email when every copy has started.",
  },
] as const;

export type PlannerTopic = (typeof PLANNER_TOPICS)[number]["topic"];

// How far ahead the SocMed copy reminder looks, in working days (Mon–Fri,
// leaving out greyed-out holidays).
export const SOCMED_REMINDER_DAYS = 7;
