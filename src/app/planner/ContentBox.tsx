"use client";

import { format, parseISO } from "date-fns";
import { ExternalLinkIcon, LinkIcon, XIcon } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CONTENT_STATUS_LABELS, CONTENT_STATUS_STYLES } from "@/lib/content";
import type { PostContent } from "@/lib/planner";
import { cn } from "@/lib/utils";
import { lookupContentRequest, setPostContent } from "./actions";

// The entry's Content box (owner, Dec 29), beside Design: link a Content Hub
// request by its ID and see its status, due date and final output. On a saved
// entry linking and unlinking save straight away; on a new entry the link is
// saved with the entry (onChange).
export function ContentBox({
  postId,
  content,
  onChange,
}: {
  postId: string | null;
  content: PostContent | null;
  onChange: (content: PostContent | null) => void;
}) {
  const [code, setCode] = useState("");
  const [pending, startTransition] = useTransition();
  const row = (label: string, body: React.ReactNode) => (
    <div className="grid min-w-0 gap-1 sm:grid-cols-[10rem_1fr] sm:gap-3">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-sm break-words">{body}</dd>
    </div>
  );

  const link = (value: string | null) =>
    startTransition(async () => {
      if (!postId) {
        if (value === null) return onChange(null);
        const found = await lookupContentRequest(value);
        if (!found.ok) return void toast.error(found.error);
        onChange(found.content);
        setCode("");
        return;
      }
      const result = await setPostContent(postId, value);
      if (!result.ok) return void toast.error(result.error);
      onChange(result.content);
      setCode("");
      toast.success(value === null ? "Content unlinked" : "Content linked");
    });

  return (
    <div className="space-y-3 rounded-lg border p-4">
      <p className="font-medium">Content</p>
      <dl className="space-y-3">
        {content ? (
          <>
            {row(
              "Content request",
              <span className="flex flex-wrap items-center gap-2">
                <Link
                  href={`/content/pipeline/${content.code}`}
                  className="font-mono font-medium text-brand hover:underline"
                  target="_blank"
                >
                  {content.code}
                </Link>
                <span
                  className={cn("rounded-md px-2 py-0.5 text-xs font-medium", CONTENT_STATUS_STYLES[content.status])}
                >
                  {CONTENT_STATUS_LABELS[content.status] ?? content.status}
                </span>
                {/* The title on its own line, like the Design box (owner, Dec 29). */}
                <span className="basis-full text-muted-foreground">{content.title}</span>
              </span>,
            )}
            {row("Date Needed", content.due ? format(parseISO(content.due), "MMM d, yyyy") : "—")}
            {row(
              "Final output",
              content.final_link ? (
                <a
                  href={content.final_link}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-brand hover:underline"
                >
                  Open link
                  <ExternalLinkIcon className="size-3 shrink-0" />
                </a>
              ) : (
                "Not yet available"
              ),
            )}
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="ghost" size="sm" disabled={pending} onClick={() => link(null)}>
                <XIcon />
                Unlink content
              </Button>
              {!postId && <span className="text-xs text-muted-foreground">Saved with the entry.</span>}
            </div>
          </>
        ) : (
          row(
            "Content",
            <div className="space-y-2">
              <span className="text-muted-foreground">No content linked</span>
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && code.trim()) {
                      e.preventDefault();
                      link(code);
                    }
                  }}
                  placeholder="MCR-26-0001"
                  className="h-8 w-40 font-mono"
                  aria-label="Content ID to link"
                />
                <Button variant="outline" size="sm" disabled={!code.trim() || pending} onClick={() => link(code)}>
                  <LinkIcon />
                  Link content
                </Button>
              </div>
            </div>,
          )
        )}
      </dl>
    </div>
  );
}
