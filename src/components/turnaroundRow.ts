import type { MetricTile } from "@/components/MetricRows";
import { type DeadlineStats, daysText, onTimeRate } from "@/lib/turnaround";

// The Turnaround row of the Request flow card (owner, Nov 26), on the
// Dashboard and Analytics: waiting time before the dates were settled (owner,
// Dec 15), working days from then to the 1st draft and to completed,
// the average review rounds of completed requests (owner, Dec 1: replaced
// "1st draft on time") and how many met the Final Delivery Deadline.
export function turnaroundRow(
  s: DeadlineStats,
  avgFinal: number | null,
  rounds: { avg: number | null; of: number },
  href?: string,
) {
  const tiles: MetricTile[] = [
    {
      label: "Waiting time",
      value: daysText(s.avgWaiting),
      note: s.waited
        ? `Working days, filed to dates settled, returned or cancelled (${s.waited} requests)`
        : "No requests settled, returned or cancelled yet",
      tone: "amber",
      href,
    },
    {
      label: "Turnaround to 1st draft",
      value: daysText(s.avgFirstDraft),
      note: `Working days, dates settled to 1st draft (${s.firstDrafts} sent)`,
      tone: "violet",
      href,
    },
    {
      label: "Turnaround to completed",
      value: daysText(avgFinal),
      note: "Working days, dates settled to completed",
      tone: "violet",
      href,
    },
    {
      label: "Average review rounds",
      value: rounds.avg === null ? "—" : rounds.avg.toFixed(1),
      note: rounds.of
        ? `Per completed request, 1st draft = 1 (${rounds.of} reviewed)`
        : "No completed requests with a review yet",
      tone: "green",
      href,
    },
    {
      label: "Final Delivery Deadline met",
      value: onTimeRate(s.finalOnTime, s.finalOnTimeOf),
      note: s.finalOnTimeOf ? `${s.finalOnTime} of ${s.finalOnTimeOf} completed on time` : "Nothing completed yet",
      tone: "green",
      href,
    },
  ];
  return {
    label: "Turnaround",
    basis: "working days (Mon–Fri, minus greyed-out holidays) · on time = by the Final Delivery Deadline",
    tiles,
  };
}
