import { format, parseISO } from "date-fns";
import Link from "next/link";
import { StarsDisplay } from "@/components/feedback/Stars";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const avg = (list: number[]) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null);

// Content Hub feedback (owner, Dec 28): averages for Content, Design / Layout
// and Process, and every rating with its comments, newest first.
export default async function ContentFeedbackPage() {
  await requireStaff();
  const supabase = await createClient();
  const { data } = await supabase
    .from("content_feedback")
    .select(
      "id, content_rating, design_rating, process_rating, comments, created_at, user:profiles(full_name), item:content_items(id, title)",
    )
    .order("created_at", { ascending: false })
    .limit(2000);
  const rows = data ?? [];
  const tiles = [
    { label: "Content", value: avg(rows.map((r) => r.content_rating)) },
    { label: "Design / Layout", value: avg(rows.flatMap((r) => (r.design_rating ? [r.design_rating] : []))) },
    { label: "Process", value: avg(rows.flatMap((r) => (r.process_rating ? [r.process_rating] : []))) },
  ];
  const stars = (v: number | null) =>
    v === null ? <span className="text-muted-foreground">—</span> : <StarsDisplay value={v} />;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">Feedback</h1>
        <p className="text-sm text-muted-foreground">
          {rows.length} {rows.length === 1 ? "rating" : "ratings"} on library content. Process is rated only on content
          someone requested.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {tiles.map((t) => (
          <div key={t.label} className="rounded-xl border bg-background p-4">
            <p className="text-sm text-muted-foreground">{t.label}</p>
            {t.value === null ? (
              <p className="text-2xl font-semibold text-muted-foreground">—</p>
            ) : (
              <p className="flex items-center gap-2 text-2xl font-semibold tabular-nums">
                {t.value.toFixed(1)} <StarsDisplay value={t.value} size="md" />
              </p>
            )}
          </div>
        ))}
      </div>
      <div className="overflow-x-auto rounded-xl border bg-background">
        <table className="zebra w-full min-w-[860px] text-sm">
          <thead>
            <tr className="border-b bg-muted/40 text-left text-muted-foreground">
              <th className="px-3 py-2 font-medium">Content</th>
              <th className="px-3 py-2 font-medium">From</th>
              <th className="px-3 py-2 font-medium">Content</th>
              <th className="px-3 py-2 font-medium">Design / Layout</th>
              <th className="px-3 py-2 font-medium">Process</th>
              <th className="px-3 py-2 font-medium">Comments</th>
              <th className="px-3 py-2 font-medium">Date</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="px-3 py-10 text-center text-muted-foreground">
                  No feedback yet.
                </td>
              </tr>
            )}
            {rows.map((r) => (
              <tr key={r.id} className="border-b align-top last:border-0">
                <td className="max-w-64 px-3 py-2">
                  {r.item ? (
                    <Link href={`/content/items/${r.item.id}`} className="font-medium hover:text-brand hover:underline">
                      {r.item.title}
                    </Link>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="px-3 py-2">{r.user?.full_name ?? "—"}</td>
                <td className="px-3 py-2">{stars(r.content_rating)}</td>
                <td className="px-3 py-2">
                  {r.design_rating ? (
                    stars(r.design_rating)
                  ) : (
                    <span className="text-muted-foreground">Not applicable</span>
                  )}
                </td>
                <td className="px-3 py-2">{stars(r.process_rating)}</td>
                <td className="max-w-80 px-3 py-2 whitespace-pre-line text-muted-foreground">{r.comments ?? "—"}</td>
                <td className="px-3 py-2 whitespace-nowrap">{format(parseISO(r.created_at), "MMM d, yyyy")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
