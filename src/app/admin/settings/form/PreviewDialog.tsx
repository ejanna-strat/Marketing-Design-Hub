"use client";

import { useState } from "react";
import { DynamicQuestion } from "@/components/form/DynamicQuestion";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { type AnswerValue, type QuestionSection, SECTION_TITLES } from "@/lib/requests/schema";
import type { EditorQuestion, EditorType } from "./FormEditor";

// The questions as requesters see them, in form order: Request Overview, the
// type's own questions (Request Specifications), then the other general
// sections. Answers typed here aren't saved.
export function PreviewDialog({
  questions,
  type,
  onClose,
}: {
  questions: EditorQuestion[];
  type: EditorType | null;
  onClose: () => void;
}) {
  const [answers, setAnswers] = useState<Record<string, AnswerValue>>({});
  const general = (s: QuestionSection) => questions.filter((q) => q.requestTypeId === "" && q.section === s);
  const groups: { title: string; items: EditorQuestion[] }[] = [
    { title: SECTION_TITLES.overview, items: general("overview") },
    ...(type
      ? [
          {
            title: `Request Specifications · ${type.name}`,
            items: questions.filter((q) => q.requestTypeId === type.id),
          },
        ]
      : []),
    { title: SECTION_TITLES.audience, items: general("audience") },
    { title: SECTION_TITLES.common, items: general("common") },
    { title: SECTION_TITLES.timeline, items: general("timeline") },
  ];

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Preview{type ? `: ${type.name}` : ""}</DialogTitle>
          <DialogDescription>
            The editable questions as requesters see them, as saved now (hidden questions are left out).{" "}
            {type ? "" : "Pick a type of request on the left to see its questions too. "}
            The fixed fields (name, business unit, title, deadlines, approver) aren&apos;t shown. Nothing you type here
            is saved.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-6">
          {groups
            .filter((g) => g.items.length > 0)
            .map((g) => (
              <section key={g.title} className="space-y-4 rounded-xl border p-4">
                <h3 className="font-semibold">{g.title}</h3>
                {g.items.map((q) => (
                  <DynamicQuestion
                    key={q.id}
                    question={q}
                    value={answers[q.id]}
                    onChange={(v) => setAnswers((a) => ({ ...a, [q.id]: v }))}
                  />
                ))}
              </section>
            ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
