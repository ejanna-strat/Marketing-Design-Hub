"use client";

import { format, parseISO } from "date-fns";
import { PlusIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { PostDialog } from "@/app/planner/PostDialog";
import { PlatformIcons } from "@/components/planner/PlatformIcon";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  dateMatches,
  type PlannerField,
  type PostContent,
  type SocialDate,
  STATUS_LABELS,
  type PostStatus,
} from "@/lib/planner";

export type PromoEntry = {
  id: string;
  title: string;
  status: PostStatus;
  publish_date: string | null;
  publish_time: string | null;
  platforms: string[];
};

// Social Promotion (owner, Dec 29): the planner entries that promote this
// content. "+ Entry" opens the planner's entry form and links the new entry.
export function SocialPromotion({
  content,
  entries,
  fields,
  dates,
  closed,
}: {
  // The request as the entry links to it; the entry can't be dated before
  // content.due (owner, Dec 29), so the form starts on that day.
  content: PostContent;
  entries: PromoEntry[];
  fields: PlannerField[];
  dates: SocialDate[];
  closed: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const blockedOn = (d: string) => dates.filter((x) => x.blocked && dateMatches(x, d)).map((x) => x.title);
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-3">
        <CardTitle>Social Promotion</CardTitle>
        {!closed && (
          <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
            <PlusIcon />
            Entry
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {entries.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No planner entries yet. Add one to plan how this content gets promoted.
          </p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {entries.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center gap-3 px-3 py-2.5 text-sm">
                <span className="w-28 shrink-0 text-muted-foreground">
                  {e.publish_date ? format(parseISO(e.publish_date), "MMM d, yyyy") : "No date yet"}
                </span>
                <Link
                  href={e.publish_date ? `/planner?view=week&date=${e.publish_date}` : "/planner"}
                  className="min-w-0 flex-1 font-medium hover:text-brand hover:underline"
                >
                  {e.title}
                </Link>
                <PlatformIcons names={e.platforms} size={14} />
                <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium">{STATUS_LABELS[e.status]}</span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
      {open && (
        <PostDialog
          post={null}
          date={content.due}
          time={null}
          title={content.title}
          fields={fields}
          suggestions={{}}
          blockedOn={blockedOn}
          content={content}
          onClose={() => {
            setOpen(false);
            router.refresh();
          }}
        />
      )}
    </Card>
  );
}
