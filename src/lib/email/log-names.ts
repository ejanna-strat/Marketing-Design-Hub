// Readable names for the automated emails in notifications_log, for the
// request page's Activity Log (owner, Dec 15: every automated email shows
// there, reminders included). Notification codes never appear in the app.

const NAMES: Record<string, string> = {
  N1_NEW_REQUEST: "New Design Request",
  N1_REMINDER: "New Request Reminder",
  N2_RETURNED: "Design Request Returned",
  N3_ASSIGNED: "New Design Request Assigned",
  N4_ACCEPTED: "Design Request Accepted",
  N6_REASSIGNED: "Design Request Reassigned",
  N7_FOR_REVIEW: "Design Output for Review (1st draft)",
  N7_FOR_REVIEW_V2: "Design Output for Review (V2)",
  N7_FOR_REVIEW_V3: "Design Output for Review (V3)",
  N7_FOR_REVIEW_V4: "Design Output for Review (V4)",
  N8_FINAL_OUTPUT: "Final Design Output Ready",
  N10_DUE_SOON: "Due in 3 Working Days Reminder",
  N11_CANCELLED: "Design Request Cancelled",
  N12_FEEDBACK: "New Feedback Received",
  N13_ON_HOLD: "On Hold for 30+ Days",
  N14_RUSH_APPROVAL: "RUSH Request Needs Approval",
  N14_RUSH_REMINDER: "RUSH Approval Reminder",
  N15_RUSH_DECISION: "RUSH Decision",
  N16_RUSH_DECLINED: "RUSH Request Not Approved",
  N17_DATES_PROPOSED: "New Dates Proposed",
  N17_DATES_FOLLOW_UP: "New Dates Reminder",
  N18_DATES_ACCEPTED: "New Dates Accepted",
  N19_REVISIONS: "Revisions Requested",
  N20_REVIEW_1: "Review Reminder",
  N20_REVIEW_2: "Final Review Reminder",
  N21_AUTO_COMPLETED: "Completed Automatically",
};

// Keys look like "N3_ASSIGNED:<designer id>" or "N1_REMINDER:<date>": the
// part before ":" names the email. Test sends are left out (null).
export function emailName(key: string): string | null {
  const base = key.split(":")[0];
  if (base.endsWith("_TEST_SEND")) return null;
  return NAMES[base] ?? "Automated email";
}
