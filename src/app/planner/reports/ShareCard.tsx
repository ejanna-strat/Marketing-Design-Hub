import { ShareDonut } from "@/components/charts/ShareDonut";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export type Slice = { label: string; value: number; color: string; muted?: boolean };

const pct = (v: number, total: number) => (total ? `${Math.round((v / total) * 100)}%` : "—");

// One "share" question as a pie (owner, Dec 18): a plain-language takeaway on
// top, the donut, and the legend as a table with count and share. Muted slices
// (Not applicable, Not answered) are listed last and left out of the takeaway.
// multi: entries may pick several answers (Service), so each answer counts once
// per entry and the shares can add up to more than 100%.
export function ShareCard({
  title,
  description,
  slices,
  total,
  multi = false,
}: {
  title: string;
  description: string;
  slices: Slice[];
  total: number;
  multi?: boolean;
}) {
  const top = slices.find((s) => !s.muted);
  const unanswered = slices.find((s) => s.label === NOT_ANSWERED)?.value ?? 0;
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {total === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">No entries in this period.</p>
        ) : (
          <>
            {top && (
              <p className="rounded-lg bg-brand-soft px-3 py-2 text-sm">
                {multi ? "Most picked" : "Most entries"}: <strong>{top.label}</strong> ({multi ? "on " : ""}
                {top.value} of {total} entries, {pct(top.value, total)})
              </p>
            )}
            <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-start">
              <ShareDonut data={slices} unit="entries" total={total} />
              <table className="zebra w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="px-2 py-2 font-medium">Answer</th>
                    <th className="px-2 py-2 text-right font-medium">Entries</th>
                    <th className="px-2 py-2 text-right font-medium">Share</th>
                  </tr>
                </thead>
                <tbody>
                  {slices.map((s) => (
                    <tr key={s.label} className={s.muted ? "text-muted-foreground" : undefined}>
                      <td className="px-2 py-1.5">
                        <span className="flex items-center gap-2">
                          <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: s.color }} />
                          {s.label}
                        </span>
                      </td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{s.value}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{pct(s.value, total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {multi && (
              <p className="text-xs text-muted-foreground">
                An entry with more than one answer counts once for each, so the shares can add up to more than 100%.
              </p>
            )}
            {unanswered > 0 && (
              <p className="text-xs text-muted-foreground">
                {unanswered} {unanswered === 1 ? "entry has" : "entries have"} no answer yet. Fill them in for a truer
                picture.
              </p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

export const NOT_ANSWERED = "Not answered";
