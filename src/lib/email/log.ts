import "server-only";
import { emailName } from "@/lib/email/log-names";
import { createAdminClient } from "@/lib/supabase/admin";

export type EmailLogEntry = { id: string; name: string; sentAt: string; to: string[] };

// The automated emails sent for one request, newest first, with recipients
// shown by name where they have an account (owner, Dec 15). The email log has
// no read policies, so this reads it on the server; only the team's request
// page calls it.
export async function loadEmailLog(requestId: string): Promise<EmailLogEntry[]> {
  const db = createAdminClient();
  const { data, error } = await db
    .from("notifications_log")
    .select("id, notification_key, recipients, sent_at")
    .eq("request_id", requestId)
    .eq("status", "sent")
    .order("sent_at", { ascending: false });
  if (error) {
    console.error("[email log] could not load", error);
    return [];
  }
  const rows = (data ?? []).flatMap((r) => {
    const name = emailName(r.notification_key);
    return name ? [{ ...r, name }] : [];
  });

  const emails = [...new Set(rows.flatMap((r) => r.recipients ?? []))];
  const names = new Map<string, string>();
  if (emails.length) {
    const { data: people } = await db.from("profiles").select("email, full_name").in("email", emails);
    for (const p of people ?? []) if (p.email && p.full_name) names.set(p.email.toLowerCase(), p.full_name);
  }

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    sentAt: r.sent_at,
    to: (r.recipients ?? []).map((e) => names.get(e.toLowerCase()) ?? e),
  }));
}
