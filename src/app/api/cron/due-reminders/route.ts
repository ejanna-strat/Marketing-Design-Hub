import { NextResponse } from "next/server";
import { getAppUrl } from "@/lib/app-url";
import {
  sendDatesFollowUps,
  sendDueReminders,
  sendOnHoldReminders,
  sendPlannerReminders,
  sendReviewFollowUps,
  sendRushApprovalReminders,
  sendSocmedCopyReminders,
  sendUnassignedReminders,
} from "@/lib/email/notifications";

// Called by Vercel Cron (vercel.json) every weekday at 8AM Manila: the 3-day
// deadline reminder, the new-request (no designer) reminder and the 30-day
// On hold reminder (Nov 24), plus (Dec 14) the RUSH approval reminder to
// Marketing Leads and the proposed-dates follow-up to requesters, and
// (Release 3) the review follow-ups and automatic completion, and the Social
// Media Planner reminder (Dec 16) and SocMed copy reminder (Dec 17). Vercel
// sends "Authorization: Bearer <CRON_SECRET>", so nobody else can trigger it.
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const appUrl = await getAppUrl();
  const [due, unassigned, onHold, rush, dates, review, planner, socmed] = await Promise.all([
    sendDueReminders(appUrl),
    sendUnassignedReminders(appUrl),
    sendOnHoldReminders(appUrl),
    sendRushApprovalReminders(appUrl),
    sendDatesFollowUps(appUrl),
    sendReviewFollowUps(appUrl),
    sendPlannerReminders(appUrl),
    sendSocmedCopyReminders(appUrl),
  ]);
  return NextResponse.json({ ok: true, sent: due, unassigned, onHold, rush, dates, review, planner, socmed });
}
