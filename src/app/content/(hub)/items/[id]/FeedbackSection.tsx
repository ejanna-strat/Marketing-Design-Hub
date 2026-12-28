"use client";

import { MessageSquareHeartIcon } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { StarRating, StarsDisplay } from "@/components/feedback/Stars";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CONTENT_FEEDBACK, type ContentFeedback } from "@/lib/content";
import { saveContentFeedback } from "@/app/content/actions";

const avg = (list: number[]) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null);

// Feedback on a library item (owner, Dec 28): anyone who can see a completed
// item rates Content and Design / Layout (or Not applicable), with comments.
// Process is asked only on content the person requested (with the request
// workflow). Marketing sees the averages and everyone's comments.
export function FeedbackSection({
  itemId,
  completed,
  mine,
  all,
  isStaff,
  askProcess = false,
}: {
  itemId: string;
  completed: boolean;
  mine: ContentFeedback | null;
  all: ContentFeedback[];
  isStaff: boolean;
  // The person filed the request behind this content: Process is asked too.
  askProcess?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const content = avg(all.map((f) => f.content_rating));
  const design = avg(all.flatMap((f) => (f.design_rating ? [f.design_rating] : [])));
  const process = avg(all.flatMap((f) => (f.process_rating ? [f.process_rating] : [])));
  const comments = all.filter((f) => f.comments);
  // Overall: the average of the averages given (owner, Dec 29).
  const given = [content, design, process].filter((x): x is number => x !== null);
  const overall = given.length ? given.reduce((a, b) => a + b, 0) / given.length : null;

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div className="space-y-1.5">
          <CardTitle>Feedback</CardTitle>
          <p className="text-sm text-muted-foreground">
            {completed
              ? mine
                ? "Thank you for your feedback. You can change it any time."
                : "How did this content work for you? Rate the content and its design."
              : "Feedback opens once the content is completed."}
          </p>
        </div>
        {completed && (
          <Button variant="outline" onClick={() => setOpen(true)}>
            <MessageSquareHeartIcon />
            {mine ? "Edit my feedback" : "Share feedback"}
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-3">
        {isStaff && all.length > 0 && (
          <div className="space-y-3 rounded-lg bg-muted/40 p-3 text-sm">
            <p className="font-medium">
              {all.length} {all.length === 1 ? "rating" : "ratings"}
            </p>
            <div className="grid gap-2 sm:grid-cols-4">
              {(
                [
                  ["Overall", overall],
                  ["Content", content],
                  ["Design / Layout", design],
                  ["Process", process],
                ] as const
              ).map(([label, value]) => (
                <div key={label}>
                  <p className="text-xs text-muted-foreground">{label}</p>
                  {value === null ? (
                    <p className="text-muted-foreground">—</p>
                  ) : (
                    <p className="flex items-center gap-1.5">
                      <StarsDisplay value={value} />
                      <span className="tabular-nums">{value.toFixed(1)}</span>
                    </p>
                  )}
                </div>
              ))}
            </div>
            {comments.length > 0 && (
              <ul className="space-y-1.5 border-t pt-2">
                {comments.map((f) => (
                  <li key={f.id} className="whitespace-pre-line text-muted-foreground">
                    &ldquo;{f.comments}&rdquo;
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {open && <FeedbackDialog itemId={itemId} mine={mine} askProcess={askProcess} onClose={() => setOpen(false)} />}
      </CardContent>
    </Card>
  );
}

function FeedbackDialog({
  itemId,
  mine,
  askProcess,
  onClose,
}: {
  itemId: string;
  mine: ContentFeedback | null;
  askProcess: boolean;
  onClose: () => void;
}) {
  const [process, setProcess] = useState(mine?.process_rating ?? 0);
  const [pending, startTransition] = useTransition();
  const [content, setContent] = useState(mine?.content_rating ?? 0);
  const [design, setDesign] = useState(mine?.design_rating ?? 0);
  const [noDesign, setNoDesign] = useState(mine ? mine.design_rating === null : false);
  const [comments, setComments] = useState(mine?.comments ?? "");
  const [tried, setTried] = useState(false);
  const C = CONTENT_FEEDBACK;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      {/* No focus on the first star when it opens: focus previews 1 star (owner, Dec 29). */}
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg" onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>Share feedback</DialogTitle>
          <DialogDescription>
            We&apos;d love to know how we did. Your feedback helps us improve the content and the outputs we deliver.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-5">
          <div className="space-y-1.5">
            <Label>{C.content.heading}</Label>
            <p className="text-sm text-muted-foreground">{C.content.question}</p>
            <StarRating
              name={C.content.heading}
              value={content}
              onChange={setContent}
              levels={C.content.levels}
              invalid={tried && !content}
            />
          </div>
          <div className="space-y-1.5">
            <Label>{C.design.heading}</Label>
            <p className="text-sm text-muted-foreground">{C.design.question}</p>
            {!noDesign && (
              <StarRating
                name={C.design.heading}
                value={design}
                onChange={setDesign}
                levels={C.design.levels}
                invalid={tried && !design}
              />
            )}
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={noDesign} onCheckedChange={(c) => setNoDesign(c === true)} />
              Not applicable (no design or layout)
            </label>
          </div>
          {askProcess ? (
            <div className="space-y-1.5">
              <Label>{C.process.heading}</Label>
              <p className="text-sm text-muted-foreground">{C.process.question}</p>
              <StarRating
                name={C.process.heading}
                value={process}
                onChange={setProcess}
                levels={C.process.levels}
                invalid={tried && !process}
              />
            </div>
          ) : (
            <div className="space-y-1.5 rounded-lg border border-dashed p-3">
              <Label className="text-muted-foreground">{C.process.heading}</Label>
              <p className="text-sm text-muted-foreground">
                Asked only on content you requested through the Content Hub, once you receive it.
              </p>
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="feedback-comments">{C.comments.heading}</Label>
            <p className="text-sm text-muted-foreground">{C.comments.question}</p>
            <Textarea
              id="feedback-comments"
              rows={4}
              maxLength={2000}
              value={comments}
              onChange={(e) => setComments(e.target.value)}
            />
          </div>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={pending}
            onClick={() => {
              setTried(true);
              if (!content || (!noDesign && !design) || (askProcess && !process)) {
                toast.error(
                  !content
                    ? "Please rate the content."
                    : askProcess && !process
                      ? "Please rate the process."
                      : "Please rate the design and layout, or tick Not applicable.",
                );
                return;
              }
              startTransition(async () => {
                const result = await saveContentFeedback({
                  item_id: itemId,
                  content,
                  design: noDesign ? null : design,
                  process: askProcess ? process : null,
                  comments,
                });
                if (!result.ok) {
                  toast.error(result.error);
                  return;
                }
                toast.success("Thank you for your feedback!");
                onClose();
              });
            }}
          >
            Submit feedback
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
