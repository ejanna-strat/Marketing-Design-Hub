import { MailIcon } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDateTime } from "@/lib/dates";

// The request page's two columns: the details on the left, the Activity Log
// pinned on the right (Creative Hub; shared by every hub, owner Dec 29).
export function RequestColumns({ children, side }: { children: React.ReactNode; side: React.ReactNode }) {
  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="min-w-0 space-y-6">{children}</div>
      {side}
    </div>
  );
}

// The Activity Log card: one timeline, newest first.
export function ActivityCard({ empty, children }: { empty: boolean; children: React.ReactNode }) {
  return (
    <Card className="xl:sticky xl:top-[calc(5rem+var(--strip-h))]">
      <CardHeader>
        <CardTitle>Activity Log</CardTitle>
      </CardHeader>
      <CardContent>
        {empty ? (
          <p className="text-sm text-muted-foreground">No activity yet.</p>
        ) : (
          <ol className="relative space-y-5 border-l pl-5">{children}</ol>
        )}
      </CardContent>
    </Card>
  );
}

// One action: who did it (bold), what, then optional old → new values or a
// note, and the time. Blue dot.
export function TimelineEntry({
  actor,
  children,
  from,
  to,
  note,
  at,
}: {
  actor: string;
  children: React.ReactNode;
  from?: React.ReactNode;
  to?: React.ReactNode;
  note?: React.ReactNode;
  at: string;
}) {
  return (
    <li className="relative text-sm">
      <span className="absolute top-1.5 -left-[25px] size-2.5 rounded-full border-2 border-background bg-brand" />
      <p>
        <span className="font-medium">{actor}</span> {children}
      </p>
      {to !== undefined && (
        <p className="mt-1 break-words text-muted-foreground">
          <span className="line-through decoration-muted-foreground/50">{from ?? "—"}</span>
          {" → "}
          <span className="text-foreground">{to ?? "—"}</span>
        </p>
      )}
      {note && <p className="mt-1 text-muted-foreground">{note}</p>}
      <time className="mt-1 block text-xs text-muted-foreground" dateTime={at}>
        {formatDateTime(at)}
      </time>
    </li>
  );
}

// An automated email in the same timeline, with a grey envelope (owner, Dec 15).
export function TimelineEmail({ name, to, at }: { name: string; to: string[]; at: string }) {
  const shown = to.slice(0, 3);
  const more = to.length - shown.length;
  return (
    <li className="relative text-sm">
      <span className="absolute top-0.5 -left-[29px] flex size-4.5 items-center justify-center rounded-full border-2 border-background bg-muted text-muted-foreground">
        <MailIcon className="size-2.5" />
      </span>
      <p>
        <span className="text-muted-foreground">Email sent:</span> <span className="font-medium">{name}</span>
      </p>
      {to.length > 0 && (
        <p className="mt-1 break-words text-muted-foreground" title={more > 0 ? to.join(", ") : undefined}>
          To {shown.join(", ")}
          {more > 0 && ` and ${more} more`}
        </p>
      )}
      <time className="mt-1 block text-xs text-muted-foreground" dateTime={at}>
        {formatDateTime(at)}
      </time>
    </li>
  );
}
